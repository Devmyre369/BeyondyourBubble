from django.db.models import Q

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
    ).filter(
        Q(
            organising_hub__is_active=True,
            organising_hub__visibility=Hub.Visibility.PUBLIC,
            organising_user__isnull=True,
        )
        | Q(
            organising_hub__isnull=True,
            organising_user__is_active=True,
        )
        | Q(organiser_kind=Event.OrganiserKind.EXTERNAL)
    )


def is_association_eligible_event(event):
    return bool(
        event
        and event.status in ASSOCIATION_ELIGIBLE_EVENT_STATUSES
        and event.moderation_status == Event.ModerationStatus.APPROVED
        and (
            (
                event.organising_hub_id is not None
                and event.organising_hub.is_active
                and event.organising_hub.visibility == Hub.Visibility.PUBLIC
            )
            or (
                event.organising_hub_id is None
                and event.organising_user_id is not None
                and event.organising_user.is_active
            )
            or event.organiser_kind == Event.OrganiserKind.EXTERNAL
        )
    )


def association_event_title(event):
    if is_association_eligible_event(event):
        return event.title
    return None
