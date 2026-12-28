from django.db.models import Q

from .models import Moment


def publicly_visible_moments(queryset=None):
    queryset = queryset if queryset is not None else Moment.objects.all()
    return queryset.filter(
        ~Q(event_relationship_kind=Moment.EventRelationshipKind.ANNOUNCEMENT)
        | Q(
            event__status__in=("published", "completed", "cancelled"),
            event__publication_state="published",
            event__moderation_status="approved",
        )
    )
