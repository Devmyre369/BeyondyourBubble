
from django.db import transaction
from django.utils import timezone

from rest_framework.exceptions import PermissionDenied, ValidationError

from events.models import Event, EventRegistration, EventRevision, EventModerationReview
from events.permissions import (
    can_create_individual_event,
    can_manage_event,
    can_submit_hub_event,
)
from hubs.models import Hub, HubMembership
from accounts.models import Notification
from accounts.services.notification_service import (
    create_notification,
    notify_hub_managers,
    notify_staff,
)
from vibespace.models import Moment


@transaction.atomic
def create_community_event_submission(*, user, validated_data, image_data, submission_token):
    existing = Event.objects.filter(submission_token=submission_token).first()
    if existing:
        if existing.created_by_id != user.pk:
            raise PermissionDenied("This submission token belongs to another account.")
        moment = existing.moments.filter(
            event_relationship_kind=Moment.EventRelationshipKind.ANNOUNCEMENT
        ).first()
        return existing, moment, False

    event_fields = {
        key: value for key, value in validated_data.items()
        if key not in {"caption"}
    }
    event = Event.objects.create(
        **event_fields,
        organising_hub=None,
        organising_user=None,
        organiser_kind=Event.OrganiserKind.EXTERNAL,
        submission_source=Event.SubmissionSource.COMMUNITY_MOMENT,
        created_by=user,
        community_manager=user,
        submission_token=submission_token,
        status=Event.Status.DRAFT,
        publication_state=Event.PublicationState.SUBMITTED,
        moderation_status=Event.ModerationStatus.PENDING,
        verification_status=Event.VerificationStatus.PENDING,
    )
    moment = Moment.objects.create(
        author=user,
        event=event,
        event_relationship_kind=Moment.EventRelationshipKind.ANNOUNCEMENT,
        image_url=image_data["image_url"],
        cloudinary_public_id=image_data["cloudinary_public_id"],
        caption=validated_data.get("caption", ""),
    )
    notify_staff(actor=user, event=event, hub=None, verb=Notification.Verb.EVENT_SUBMITTED)
    return event, moment, True


@transaction.atomic
def create_event(*, hub, user, validated_data):
    """
    Create an event on behalf of an active Hub.

    Every newly submitted event:
    - Belongs to an organising Hub.
    - Records the submitting user.
    - Starts as a draft.
    - Requires BYB moderation approval.
    """

    if hub is not None:
        if not isinstance(hub, Hub):
            raise PermissionDenied("A valid organising Club is required.")
        if not can_submit_hub_event(user=user, hub=hub):
            raise PermissionDenied(
                "Only approved Club owners, administrators, and editors "
                "of an active Club can submit events."
            )
        organiser_fields = {"organising_hub": hub, "organising_user": None}
    else:
        if not can_create_individual_event(user=user):
            raise PermissionDenied(
                "Individual Event hosting requires an active account, "
                "verified email, and completed onboarding."
            )
        organiser_fields = {"organising_hub": None, "organising_user": user}

    event = Event.objects.create(
        **validated_data,
        **organiser_fields,
        created_by=user,
        organiser_kind=(
            Event.OrganiserKind.CLUB
            if hub is not None
            else Event.OrganiserKind.INDIVIDUAL
        ),
        submission_source=(
            Event.SubmissionSource.CLUB
            if hub is not None
            else Event.SubmissionSource.INDIVIDUAL
        ),
        status=Event.Status.DRAFT,
        moderation_status=Event.ModerationStatus.PENDING,
        reviewed_by=None,
        reviewed_at=None,
        review_notes="",
    )

    manager_notices = (
        notify_hub_managers(
            actor=user,
            hub=hub,
            event=event,
            verb=Notification.Verb.EVENT_SUBMITTED,
        )
        if hub is not None
        else []
    )

    notify_staff(
        actor=user,
        event=event,
        hub=hub,
        verb=Notification.Verb.EVENT_SUBMITTED,
        exclude_ids={
            notice.recipient_id
            for notice in manager_notices
            if notice is not None
        },
    )

    return event


@transaction.atomic
def update_event(*, event_id, user, validated_data):
    """
    Update an event belonging to a Hub.

    Any approved or rejected event that is edited must go through
    BYB moderation again.

    Pending events remain pending when edited.
    Cancelled, completed, and archived events cannot be edited.
    Suspended events cannot be edited through the normal organiser workflow.
    """

    event = (
        Event.objects
        .select_for_update(of=("self",))
        .select_related("organising_hub")
        .filter(id=event_id)
        .first()
    )

    if event is None:
        raise ValidationError({
            "event": "The requested event does not exist."
        })

    if not can_manage_event(user=user, event=event):
        raise PermissionDenied(
            "You do not have permission to manage this Hub event."
        )

    if event.status in [
        Event.Status.CANCELLED,
        Event.Status.COMPLETED,
        Event.Status.ARCHIVED,
    ]:
        raise ValidationError({
            "status": (
                "Cancelled, completed, or archived events "
                "cannot be edited."
            )
        })

    if event.moderation_status == Event.ModerationStatus.SUSPENDED:
        raise ValidationError({
            "moderation_status": (
                "Suspended events cannot be edited through "
                "the normal organiser workflow."
            )
        })

    previous_values = {}
    new_values = {}

    material_fields = {
        "title",
        "organiser_kind",
        "external_organiser_name",
        "external_organiser_url",
        "starts_at",
        "ends_at",
        "format",
        "venue_name",
        "venue_address",
        "city",
        "venue_latitude",
        "venue_longitude",
        "cover_image_url",
        "registration_mode",
        "external_registration_url",
        "online_join_url",
    }

    for field, value in validated_data.items():
        old = getattr(event, field)
        old_value = old.isoformat() if hasattr(old, "isoformat") else old
        new_value = value.isoformat() if hasattr(value, "isoformat") else value

        if old_value != new_value:
            previous_values[field] = old_value
            new_values[field] = new_value

        setattr(event, field, value)

    classification = (
        EventRevision.Classification.MATERIAL
        if material_fields.intersection(previous_values)
        else EventRevision.Classification.MINOR
    )

    if (
        event.moderation_status == Event.ModerationStatus.APPROVED
        and classification == EventRevision.Classification.MATERIAL
    ):
        event.status = Event.Status.DRAFT
        event.publication_state = Event.PublicationState.SUBMITTED
        event.moderation_status = Event.ModerationStatus.PENDING

    elif event.moderation_status == Event.ModerationStatus.REJECTED:
        event.status = Event.Status.DRAFT
        event.publication_state = Event.PublicationState.SUBMITTED
        event.moderation_status = Event.ModerationStatus.PENDING

    if previous_values:
        event.save()

        EventRevision.objects.create(
            event=event,
            revision_number=(
                event.revisions.order_by("-revision_number")
                .values_list("revision_number", flat=True)
                .first() or 0
            ) + 1,
            changed_fields=sorted(previous_values),
            previous_values=previous_values,
            new_values=new_values,
            classification=classification,
            actor=user,
            actor_username_snapshot=user.username,
        )
    else:
        event.save()

    notified_manager_ids = set()

    if event.organising_hub_id:
        notified_manager_ids = {
            notice.recipient_id
            for notice in notify_hub_managers(
                actor=user,
                hub=event.organising_hub,
                event=event,
                verb=Notification.Verb.EVENT_UPDATED,
            )
            if notice is not None
        }

    if event.created_by_id not in notified_manager_ids:
        create_notification(
            actor=user,
            recipient_id=event.created_by_id,
            event=event,
            hub=event.organising_hub if event.organising_hub_id else None,
            verb=Notification.Verb.EVENT_UPDATED,
        )

    return event


@transaction.atomic
def cancel_event(*, event_id, user, reason):
    """
    Cancel an event before its scheduled start.

    Only the actual Hub Owner can cancel an event.

    The event record and all associated content are preserved.
    Eligible Hub managers, the original submitter, registered
    participants, and Vibe/Moment authors receive notifications.
    Each recipient receives at most one notification.
    """

    event = (
        Event.objects
        .select_for_update(of=("self",))
        .select_related("organising_hub")
        .filter(id=event_id)
        .first()
    )

    if event is None:
        raise ValidationError({
            "event": "The requested event does not exist."
        })

    # Club cancellation remains restricted to the actual owner. An
    # individual Event can be cancelled only by its primary organiser.
    if event.organiser_kind == Event.OrganiserKind.EXTERNAL:
        raise PermissionDenied(
            "Community managers must request cancellation for staff review."
        )

    can_cancel = bool(
        user
        and user.is_authenticated
        and (
            (event.organising_hub_id and event.organising_hub.owner_id == user.pk)
            or (event.organising_user_id and event.organising_user_id == user.pk)
        )
    )

    if not can_cancel:
        raise PermissionDenied(
            "Only the Club owner or individual organiser can cancel this Event."
        )

    reason = (reason or "").strip()

    if not reason:
        raise ValidationError({
            "reason": "A cancellation reason is required."
        })

    if len(reason) > 1000:
        raise ValidationError({
            "reason": "The cancellation reason cannot exceed 1000 characters."
        })

    if event.status == Event.Status.CANCELLED:
        raise ValidationError({
            "status": "This event has already been cancelled."
        })

    if event.status == Event.Status.COMPLETED:
        raise ValidationError({
            "status": "Completed events cannot be cancelled."
        })

    if not event.starts_at:
        raise ValidationError({
            "starts_at": "The event must have a scheduled start time."
        })

    now = timezone.now()

    if event.starts_at <= now:
        raise ValidationError({
            "status": "An event cannot be cancelled after it has started."
        })

    event.status = Event.Status.CANCELLED
    event.lifecycle_status = Event.LifecycleStatus.CANCELLED
    event.cancellation_reason = reason
    event.cancelled_at = now
    event.cancelled_by = user

    event.save(
        update_fields=[
            "status",
            "lifecycle_status",
            "cancellation_reason",
            "cancelled_at",
            "cancelled_by",
            "updated_at",
        ]
    )

    notifications_created = notify_cancellation_recipients(
        event=event,
        actor=user,
    )

    return event, notifications_created


def notify_cancellation_recipients(*, event, actor):
    # Collect all eligible recipients in one set.
    recipient_ids = set()

    if event.organising_hub_id:
        manager_ids = event.organising_hub.memberships.filter(
            status=HubMembership.Status.APPROVED,
            role__in=[
                HubMembership.Role.OWNER,
                HubMembership.Role.ADMIN,
                HubMembership.Role.EDITOR,
            ],
        ).values_list("user_id", flat=True)

        recipient_ids.update(manager_ids)
        recipient_ids.add(event.organising_hub.owner_id)

    elif event.organising_user_id:
        recipient_ids.add(event.organising_user_id)

    recipient_ids.add(event.created_by_id)

    registered_user_ids = EventRegistration.objects.filter(
        event=event,
        status=EventRegistration.Status.REGISTERED,
    ).values_list(
        "user_id",
        flat=True,
    )

    recipient_ids.update(registered_user_ids)

    vibe_author_ids = event.vibes.values_list(
        "author_id",
        flat=True,
    )

    recipient_ids.update(vibe_author_ids)

    moment_author_ids = event.moments.values_list(
        "author_id",
        flat=True,
    )

    recipient_ids.update(moment_author_ids)

    recipient_ids.discard(actor.pk)

    notifications_created = 0

    for recipient_id in recipient_ids:
        notification = create_notification(
            actor=actor,
            recipient_id=recipient_id,
            event=event,
            hub=event.organising_hub if event.organising_hub_id else None,
            verb=Notification.Verb.EVENT_CANCELLED,
        )

        if notification is not None:
            notifications_created += 1

    return notifications_created


@transaction.atomic
def request_community_cancellation(*, event_id, user, reason):
    event = Event.objects.select_for_update().get(id=event_id)

    if (
        event.organiser_kind != Event.OrganiserKind.EXTERNAL
        or not can_manage_event(user=user, event=event)
    ):
        raise PermissionDenied(
            "Only the community manager may request cancellation for this Event."
        )

    reason = (reason or "").strip()

    if not reason or len(reason) > 1000:
        raise ValidationError({
            "reason": "Provide a cancellation reason of 1 to 1000 characters."
        })

    if event.status in (
        Event.Status.CANCELLED,
        Event.Status.COMPLETED,
        Event.Status.ARCHIVED,
    ):
        raise ValidationError({
            "status": "This Event cannot accept a cancellation request."
        })

    event.cancellation_requested_at = timezone.now()
    event.cancellation_requested_by = user
    event.cancellation_request_reason = reason

    event.save(
        update_fields=[
            "cancellation_requested_at",
            "cancellation_requested_by",
            "cancellation_request_reason",
            "updated_at",
        ]
    )

    notify_staff(
        actor=user,
        event=event,
        hub=None,
        verb=Notification.Verb.EVENT_UPDATED,
    )

    return event


@transaction.atomic
def resubmit_event(*, event_id, user):
    event = Event.objects.select_for_update().get(id=event_id)

    if not can_manage_event(user=user, event=event):
        raise PermissionDenied("You cannot resubmit this Event.")

    if event.moderation_status != Event.ModerationStatus.CHANGES_REQUESTED:
        raise ValidationError({
            "moderation_status": (
                "Only Events with requested changes can be resubmitted."
            )
        })

    event.moderation_status = Event.ModerationStatus.PENDING
    event.publication_state = Event.PublicationState.SUBMITTED
    event.status = Event.Status.DRAFT
    event.reviewed_by = None
    event.reviewed_at = None

    event.save(
        update_fields=[
            "moderation_status",
            "publication_state",
            "status",
            "reviewed_by",
            "reviewed_at",
            "updated_at",
        ]
    )

    return event
