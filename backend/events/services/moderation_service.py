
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
def review_event(*, event_id, reviewer, decision, review_notes="", review_category=""):
    """
    Approve or reject an event submitted for BYB moderation.

    Only pending events in the DRAFT lifecycle state can be reviewed.

    Approval:
    - Sets moderation status to APPROVED.
    - Publishes the event.

    Rejection:
    - Sets moderation status to REJECTED.
    - Keeps the event in DRAFT.

    Cancelled, completed, and archived events cannot be reviewed
    through this workflow.

    Both decisions record the reviewer and review timestamp.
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

    if event.moderation_status != Event.ModerationStatus.PENDING:
        raise ValidationError({
            "moderation_status": (
                "This event has already been reviewed "
                "or is not awaiting moderation."
            )
        })

    if decision not in ("approve", "reject"):
        raise ValidationError({
            "decision": "Decision must be approve or reject."
        })

    terminal_statuses = {
        Event.Status.CANCELLED,
        Event.Status.COMPLETED,
        Event.Status.ARCHIVED,
    }

    if event.status in terminal_statuses:
        raise ValidationError({
            "status": (
                "Cancelled, completed, or archived events "
                "cannot be approved or rejected through "
                "the normal moderation workflow."
            )
        })

    if event.status != Event.Status.DRAFT:
        raise ValidationError({
            "status": (
                "Only draft events can enter the moderation "
                "approval or rejection workflow."
            )
        })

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

    event.reviewed_by = reviewer
    event.reviewed_at = timezone.now()
    event.review_notes = review_notes.strip()
    event.review_category = (
        review_category if decision == "reject" else ""
    )

    if decision == "approve":
        event.moderation_status = Event.ModerationStatus.APPROVED
        event.status = Event.Status.PUBLISHED
        event.publication_state = Event.PublicationState.PUBLISHED
    else:
        event.moderation_status = Event.ModerationStatus.REJECTED
        event.status = Event.Status.DRAFT
        event.publication_state = Event.PublicationState.SUBMITTED

    event.save(update_fields=[
        "moderation_status",
        "status",
        "publication_state",
        "reviewed_by",
        "reviewed_at",
        "review_notes",
        "review_category",
        "updated_at",
    ])

    EventModerationReview.objects.create(
        event=event,
        reviewer=reviewer,
        decision=(
            EventModerationReview.Decision.APPROVED
            if decision == "approve"
            else EventModerationReview.Decision.REJECTED
        ),
        review_notes=event.review_notes,
        review_category=event.review_category,
    )

    approved = decision == "approve"

    verb = (
        Notification.Verb.EVENT_APPROVED
        if approved
        else Notification.Verb.EVENT_REJECTED
    )

    manager_notices = (
        notify_hub_managers(
            actor=reviewer,
            hub=event.organising_hub,
            event=event,
            verb=verb,
        )
        if event.organising_hub_id
        else []
    )

    notified_manager_ids = {
        notice.recipient_id
        for notice in manager_notices
        if notice is not None
    }

    organiser_id = event.organising_user_id or event.created_by_id
    if organiser_id not in notified_manager_ids:
        create_notification(
            actor=reviewer,
            recipient_id=organiser_id,
            verb=verb,
            event=event,
            hub=event.organising_hub if event.organising_hub_id else None,
        )

    return event
