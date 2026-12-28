from django.contrib.auth import get_user_model
from django.db.models import Q
from rest_framework import serializers
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Profile
from accounts.services.follow_service import annotate_content_follow_state
from events.models import Event
from hubs.models import Hub
from vibespace.models import Moment, Vibe
from vibespace.visibility import publicly_visible_moments


User = get_user_model()


class SearchQuerySerializer(serializers.Serializer):
    q = serializers.CharField(
        min_length=2,
        max_length=120,
        trim_whitespace=True,
    )
    category = serializers.ChoiceField(
        choices=["all", "posts", "users", "events", "hubs"],
        required=False,
        default="all",
    )
    hub_type = serializers.ChoiceField(
        choices=Hub.HubType.choices,
        required=False,
    )
    page = serializers.IntegerField(
        required=False,
        min_value=1,
        default=1,
    )
    page_size = serializers.IntegerField(
        required=False,
        min_value=1,
        max_value=20,
        default=10,
    )


class GlobalSearchView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        query_serializer = SearchQuerySerializer(data=request.query_params)
        query_serializer.is_valid(raise_exception=True)
        params = query_serializer.validated_data
        query = params["q"]
        category = params["category"]
        page = params["page"]
        page_size = params["page_size"]
        offset = (page - 1) * page_size
        end = offset + page_size

        visible_content = (
            Q(
                author__profile__visibility=Profile.Visibility.PUBLIC,
                author__is_active=True,
                author__email_verified=True,
            )
            | Q(author=request.user)
        )
        visible_event = Q(
            event__status=Event.Status.PUBLISHED,
            event__moderation_status=Event.ModerationStatus.APPROVED,
        ) & (
            Q(event__organising_hub__is_active=True)
            | Q(
                event__organising_hub__isnull=True,
                event__organising_user__is_active=True,
            )
            | Q(event__organiser_kind=Event.OrganiserKind.EXTERNAL)
        )
        vibes = annotate_content_follow_state(
            Vibe.objects.filter(visible_content)
            .filter(
                Q(text__icontains=query)
                | Q(author__username__icontains=query)
                | (visible_event & Q(event__title__icontains=query))
            )
            .select_related("author", "author__profile", "event__organising_hub")
            .order_by("-created_at", "-id"),
            request.user,
        )
        moments = annotate_content_follow_state(
            publicly_visible_moments(Moment.objects.filter(visible_content))
            .filter(
                Q(caption__icontains=query)
                | Q(author__username__icontains=query)
                | (visible_event & Q(event__title__icontains=query))
            )
            .select_related("author", "author__profile", "event__organising_hub")
            .order_by("-created_at", "-id"),
            request.user,
        )

        users = (
            User.objects.filter(
                Q(profile__visibility=Profile.Visibility.PUBLIC)
                | Q(pk=request.user.pk)
            )
            .filter(
                is_active=True,
                email_verified=True,
                profile__isnull=False,
            )
            .filter(
                Q(username__icontains=query)
                | Q(first_name__icontains=query)
                | Q(last_name__icontains=query)
                | Q(profile__bio__icontains=query)
                | Q(profile__city__icontains=query)
                | Q(profile__institution__icontains=query)
                | Q(profile__current_organization__icontains=query)
                | Q(profile__job_title__icontains=query)
            )
            .select_related("profile")
            .order_by("username", "id")
            .distinct()
        )
        events = (
            Event.objects.filter(
                status=Event.Status.PUBLISHED,
                moderation_status=Event.ModerationStatus.APPROVED,
            ).filter(
                Q(organising_hub__is_active=True)
                | Q(organising_hub__isnull=True, organising_user__is_active=True)
                | Q(organiser_kind=Event.OrganiserKind.EXTERNAL)
            )
            .filter(
                Q(title__icontains=query)
                | Q(description__icontains=query)
                | Q(venue_name__icontains=query)
                | Q(city__icontains=query)
            )
            .order_by("-starts_at", "-created_at", "-id")
        )
        hubs = Hub.objects.filter(is_active=True)
        if params.get("hub_type"):
            hubs = hubs.filter(hub_type=params["hub_type"])
        hubs = (
            hubs.filter(
                Q(name__icontains=query)
                | Q(short_description__icontains=query)
                | Q(description__icontains=query)
                | Q(slug__icontains=query)
                | Q(city__icontains=query)
                | Q(college_or_parent_organisation__icontains=query)
            )
            .order_by("-created_at", "-id")
        )

        post_count = vibes.count() + moments.count()
        counts = {
            "posts": post_count,
            "users": users.count(),
            "events": events.count(),
            "hubs": hubs.count(),
        }
        results = {
            "posts": [],
            "users": [],
            "events": [],
            "hubs": [],
        }
        has_more = {
            name: offset + page_size < count
            for name, count in counts.items()
        }

        if category in ("all", "posts"):
            post_entries = []
            for vibe in vibes[:end]:
                profile = getattr(vibe.author, "profile", None)
                post_entries.append({
                    "id": str(vibe.id),
                    "content_type": "vibe",
                    "author_username": vibe.author.username,
                    "author_first_name": vibe.author.first_name,
                    "author_last_name": vibe.author.last_name,
                    "author_profile_picture": (
                        profile.profile_picture
                        if profile and profile.profile_picture
                        else ""
                    ),
                    "author_byb_signature": profile.byb_signature if profile else None,
                    "is_following": vibe.viewer_follows_author,
                    "content_text": vibe.text,
                    "image_url": "",
                    "event_title": self._visible_event_title(vibe.event),
                    "created_at": vibe.created_at,
                    "hit_count": vibe.hit_count,
                })
            for moment in moments[:end]:
                profile = getattr(moment.author, "profile", None)
                post_entries.append({
                    "id": str(moment.id),
                    "content_type": "moment",
                    "author_username": moment.author.username,
                    "author_first_name": moment.author.first_name,
                    "author_last_name": moment.author.last_name,
                    "author_profile_picture": (
                        profile.profile_picture
                        if profile and profile.profile_picture
                        else ""
                    ),
                    "author_byb_signature": profile.byb_signature if profile else None,
                    "is_following": moment.viewer_follows_author,
                    "content_text": moment.caption,
                    "image_url": moment.image_url,
                    "event_title": self._visible_event_title(moment.event),
                    "created_at": moment.created_at,
                    "hit_count": moment.hit_count,
                })
            post_entries.sort(
                key=lambda item: (item["created_at"], item["id"]),
                reverse=True,
            )
            results["posts"] = post_entries[offset:end]

        if category in ("all", "users"):
            results["users"] = [
                {
                    "username": user.username,
                    "first_name": user.first_name,
                    "last_name": user.last_name,
                    "profile_type": user.profile.profile_type,
                    "profile_picture": user.profile.profile_picture,
                    "bio": user.profile.bio,
                    "city": user.profile.city,
                }
                for user in users[offset:end]
            ]

        if category in ("all", "events"):
            results["events"] = [
                {
                    "id": str(event.id),
                    "title": event.title,
                    "description": event.description,
                    "starts_at": event.starts_at,
                    "venue_name": event.venue_name,
                    "city": event.city,
                }
                for event in events[offset:end]
            ]

        if category in ("all", "hubs"):
            results["hubs"] = [
                {
                    "id": str(hub.id),
                    "name": hub.name,
                    "slug": hub.slug,
                    "hub_type": hub.hub_type,
                    "short_description": hub.short_description,
                    "logo": hub.logo,
                    "city": hub.city,
                    "is_verified": hub.is_verified,
                }
                for hub in hubs[offset:end]
            ]

        return Response({
            "query": query,
            "category": category,
            "page": page,
            "page_size": page_size,
            "counts": counts,
            "has_more": has_more,
            "results": results,
        })

    @staticmethod
    def _visible_event_title(event):
        if (
            event
            and event.status == Event.Status.PUBLISHED
            and event.moderation_status == Event.ModerationStatus.APPROVED
            and (
                (event.organising_hub_id and event.organising_hub.is_active)
                or (event.organising_user_id and event.organising_user.is_active)
            )
        ):
            return event.title
        return None
