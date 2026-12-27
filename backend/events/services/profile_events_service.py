from django.db.models import Exists, F, OuterRef, Q

from events.association import association_eligible_events
from events.models import Event, EventAttendance, EventRegistration
from hubs.models import Hub, HubMembership


PROFILE_EVENT_MANAGER_ROLES = (
    HubMembership.Role.OWNER,
    HubMembership.Role.ADMIN,
    HubMembership.Role.EDITOR,
)


def get_profile_events_queryset(*, user, category):
    eligible_events = association_eligible_events()

    if category == "registered":
        registered_event_ids = EventRegistration.objects.filter(
            user_id=user.pk,
            status=EventRegistration.Status.REGISTERED,
        ).values("event_id")
        queryset = eligible_events.filter(pk__in=registered_event_ids)
    elif category == "attended":
        attended_event_ids = EventAttendance.objects.filter(
            registration__user_id=user.pk,
        ).values("registration__event_id")
        queryset = eligible_events.filter(pk__in=attended_event_ids)
    elif category == "organized":
        manager_memberships = HubMembership.objects.filter(
            hub_id=OuterRef("organising_hub_id"),
            user_id=user.pk,
            status=HubMembership.Status.APPROVED,
            role__in=PROFILE_EVENT_MANAGER_ROLES,
        )
        queryset = (
            eligible_events
            .annotate(
                has_current_manager_membership=Exists(manager_memberships),
            )
            .filter(
                Q(organising_user_id=user.pk)
                | Q(
                    organising_hub__hub_type=Hub.HubType.COLLEGE_CLUB,
                    has_current_manager_membership=True,
                )
            )
        )
    else:
        raise ValueError(f"Unsupported profile Event category: {category}")

    return queryset.select_related("organising_hub", "organising_user").order_by(
        F("starts_at").asc(nulls_last=True),
        "pk",
    )


def get_profile_club_statistics(user):
    return {
        "clubs_joined": HubMembership.objects.filter(
            user_id=user.pk,
            status=HubMembership.Status.APPROVED,
            hub__is_active=True,
            hub__hub_type=Hub.HubType.COLLEGE_CLUB,
        ).count(),
        "clubs_created": Hub.objects.filter(
            created_by_id=user.pk,
            hub_type=Hub.HubType.COLLEGE_CLUB,
            is_active=True,
            visibility=Hub.Visibility.PUBLIC,
        ).count(),
    }
