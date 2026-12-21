from hubs.models import Hub

from .models import Event


ASSOCIATION_ELIGIBLE_EVENT_STATUSES = (
    Event.Status.PUBLISHED,
    Event.Status.COMPLETED,
)


def association_eligible_events():
    return Event.objects.filter(
        status__in=ASSOCIATION_ELIGIBLE_EVENT_STATUSES,
        moderation_status=Event.ModerationStatus.APPROVED,
        organising_hub__is_active=True,
        organising_hub__visibility=Hub.Visibility.PUBLIC,
    )


def is_association_eligible_event(event):
    return bool(
        event
        and event.status in ASSOCIATION_ELIGIBLE_EVENT_STATUSES
        and event.moderation_status == Event.ModerationStatus.APPROVED
        and event.organising_hub.is_active
        and event.organising_hub.visibility == Hub.Visibility.PUBLIC
    )


def association_event_title(event):
    if is_association_eligible_event(event):
        return event.title
    return None
