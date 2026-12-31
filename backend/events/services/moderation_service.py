
from django.db import transaction
from django.utils import timezone

from rest_framework.exceptions import ValidationError

from events.models import Event, EventModerationReview
from accounts.models import Notification
from accounts.services.notification_service import (
    create_notification,
    notify_hub_managers,
)


@transaction.atomic
def review_event(
    *,
    event_id,
    reviewer,
    decision,
    review_notes="",
    review_category="",
):
    """
    Approve or reject an event submitted for BYB moderation.

    Only pending events in the DRAFT state can be approved or rejected.

    Approval:
    - Sets moderation status to APPROVED.
    - Publishes the event.

    Rejection:
    - Sets moderation status to REJECTED.
    - Keeps the event in DRAFT.

    Additional moderation actions:
    - Request changes.
    - Approve community cancellation.
    - Suspend an approved event.
    - Restore a suspended event.

    Cancelled, completed, and archived events cannot enter
    the normal approval or rejection workflow.
    """

    event = (
        Event.objects
        .select_for_update()
        .filter(id=event_id)
        .first()
    )

    if event is None:
        raise ValidationError({
            "event": "The requested event does not exist."
        })

    # Validate moderation status.
    if (
        decision not in ("restore", "approve_cancellation", "suspend")
        and event.moderation_status != Event.ModerationStatus.PENDING
    ):
        raise ValidationError({
            "moderation_status": (
                "This event has already been reviewed "
                "or is not awaiting moderation."
            )
        })

    # Validate supported decisions.
    supported_decisions = {
        "approve",
        "reject",
        "changes_requested",
        "approve_cancellation",
        "restore",
        "suspend",
    }

    if decision not in supported_decisions:
        raise ValidationError({
            "decision": "Unsupported moderation decision."
        })

    # Handle special moderation actions.
    if decision == "approve_cancellation":

        if (
            event.organiser_kind != Event.OrganiserKind.EXTERNAL
            or not event.cancellation_requested_at
        ):
            raise ValidationError({
                "decision": (
                    "There is no community cancellation request "
                    "to approve."
                )
            })

        event.status = Event.Status.CANCELLED
        event.lifecycle_status = Event.LifecycleStatus.CANCELLED
        event.cancellation_reason = event.cancellation_request_reason
        event.cancelled_at = timezone.now()
        event.cancelled_by = reviewer

    elif decision == "suspend":

        if event.moderation_status != Event.ModerationStatus.APPROVED:
            raise ValidationError({
                "moderation_status": (
                    "Only approved Events can be suspended."
                )
            })

        event.suspended_from_publication_state = event.publication_state
        event.suspended_from_moderation_status = event.moderation_status
        event.suspended_at = timezone.now()
        event.suspended_by = reviewer
        event.suspended_by_username_snapshot = reviewer.username
        event.suspension_reason = review_notes.strip()
        event.moderation_status = Event.ModerationStatus.SUSPENDED

    elif decision == "restore":

        if event.moderation_status != Event.ModerationStatus.SUSPENDED:
            raise ValidationError({
                "decision": "Only suspended Events can be restored."
            })

        event.moderation_status = Event.ModerationStatus.APPROVED

        event.publication_state = (
            event.suspended_from_publication_state
            or Event.PublicationState.PUBLISHED
        )

        event.status = (
            Event.Status.PUBLISHED
            if event.publication_state == Event.PublicationState.PUBLISHED
            else Event.Status.DRAFT
        )

        event.suspended_at = None
        event.suspended_by = None
        event.suspension_reason = ""

    elif decision == "changes_requested":

        if event.moderation_status != Event.ModerationStatus.PENDING:
            raise ValidationError({
                "moderation_status": (
                    "Only pending Events can have changes requested."
                )
            })

        event.moderation_status = (
            Event.ModerationStatus.CHANGES_REQUESTED
        )
        event.status = Event.Status.DRAFT
        event.publication_state = Event.PublicationState.SUBMITTED

    # Validate normal approval and rejection workflows.
    terminal_statuses = {
        Event.Status.CANCELLED,
        Event.Status.COMPLETED,
        Event.Status.ARCHIVED,
    }

    if (
        decision in ("approve", "reject", "changes_requested")
        and event.status in terminal_statuses
    ):
        raise ValidationError({
            "status": (
                "Cancelled, completed, or archived events "
                "cannot be approved or rejected through "
                "the normal moderation workflow."
            )
        })

    if (
        decision in ("approve", "reject", "changes_requested")
        and event.status != Event.Status.DRAFT
    ):
        raise ValidationError({
            "status": (
                "Only draft events can enter the moderation "
                "approval or rejection workflow."
            )
        })

    # Prevent publishing events that have already started.
    if (
        decision == "approve"
        and event.starts_at
        and event.starts_at <= timezone.now()
    ):
        raise ValidationError({
            "starts_at": (
                "An event that has already started "
                "cannot be published."
            )
        })

    # Record reviewer information.
    event.reviewed_by = reviewer
    event.reviewed_at = timezone.now()
    event.review_notes = review_notes.strip()

    event.review_category = (
        review_category
        if decision == "reject"
        else ""
    )

    # Apply approval or rejection.
    if decision == "approve":

        event.moderation_status = Event.ModerationStatus.APPROVED
        event.status = Event.Status.PUBLISHED
        event.publication_state = Event.PublicationState.PUBLISHED

    elif decision == "reject":

        event.moderation_status = Event.ModerationStatus.REJECTED
        event.status = Event.Status.DRAFT
        event.publication_state = Event.PublicationState.SUBMITTED

    # Persist event changes.
    event.save(update_fields=[
        "moderation_status",
        "status",
        "publication_state",
        "reviewed_by",
        "reviewed_at",
        "review_notes",
        "review_category",
        "updated_at",
        "lifecycle_status",
        "cancellation_reason",
        "cancelled_at",
        "cancelled_by",
        "suspended_from_publication_state",
        "suspended_from_moderation_status",
        "suspended_at",
        "suspended_by",
        "suspended_by_username_snapshot",
        "suspension_reason",
    ])

    # Map API workflow decisions to audit model decisions.
    audit_decisions = {
        "approve": EventModerationReview.Decision.APPROVED,
        "reject": EventModerationReview.Decision.REJECTED,
        "changes_requested": (
            EventModerationReview.Decision.CHANGES_REQUESTED
        ),
        "approve_cancellation": (
            EventModerationReview.Decision.CANCELLATION_APPROVED
        ),
        "suspend": EventModerationReview.Decision.SUSPENDED,
        "restore": EventModerationReview.Decision.RESTORED,
    }

    # Create immutable moderation audit record.
    EventModerationReview.objects.create(
        event=event,
        reviewer=reviewer,
        decision=audit_decisions[decision],
        review_notes=event.review_notes,
        review_category=event.review_category,
    )

    # Determine notification type.
    approved = decision in ("approve", "restore")

    verb = (
        Notification.Verb.EVENT_APPROVED
        if approved
        else Notification.Verb.EVENT_REJECTED
    )

    # Notify recipients of approved cancellation.
    if decision == "approve_cancellation":
        from events.services.event_service import (
            notify_cancellation_recipients,
        )

        notify_cancellation_recipients(
            event=event,
            actor=reviewer,
        )

    # Notify Hub managers.
    manager_notices = (
        notify_hub_managers(
            actor=reviewer,
            hub=event.organising_hub,
            event=event,
            verb=verb,
        )
        if (
            event.organising_hub_id
            and decision != "approve_cancellation"
        )
        else []
    )

    notified_manager_ids = {
        notice.recipient_id
        for notice in manager_notices
        if notice is not None
    }

    # Notify the organiser if they were not already notified.
    organiser_id = (
        event.organising_user_id
        or event.community_manager_id
        or event.created_by_id
    )

    if (
        decision != "approve_cancellation"
        and organiser_id not in notified_manager_ids
    ):
        create_notification(
            actor=reviewer,
            recipient_id=organiser_id,
            verb=verb,
            event=event,
            hub=(
                event.organising_hub
                if event.organising_hub_id
                else None
            ),
        )

    return event
