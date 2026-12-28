
from django.db.models import Count, Q
from django.http import Http404
from django.shortcuts import get_object_or_404
from rest_framework import generics, status
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.pagination import PageNumberPagination
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from accounts.models import Profile
from accounts.services.follow_service import annotate_content_follow_state
from events.serializers import (
    ProfileEventCategoryQuerySerializer,
    ProfileEventSerializer,
)
from events.services.profile_events_service import get_profile_events_queryset

from .models import Vibe, Moment
from .serializers import VibeSerializer, MomentSerializer
from .permissions import IsAuthorOrReadOnly
from .visibility import publicly_visible_moments
from .service.moment_image_service import (
    MomentImageError,
    upload_moment_image,
    delete_moment_image,
)


class ProfileContentPagination(PageNumberPagination):
    page_size = 10
    page_query_param = "page"
    max_page_size = 10

    def get_paginated_response(self, data):
        return Response({
            "count": self.page.paginator.count,
            "next": (
                self.page.next_page_number()
                if self.page.has_next()
                else None
            ),
            "previous": (
                self.page.previous_page_number()
                if self.page.has_previous()
                else None
            ),
            "results": data,
        })


class ProfileEventsView(generics.ListAPIView):
    permission_classes = [AllowAny]
    serializer_class = ProfileEventSerializer
    pagination_class = ProfileContentPagination

    def get_queryset(self):
        profile = get_object_or_404(
            Profile.objects.select_related("user"),
            user__username__iexact=self.kwargs["username"],
            user__is_active=True,
            user__email_verified=True,
        )
        is_owner = (
            self.request.user.is_authenticated
            and self.request.user.pk == profile.user_id
        )
        if (
            profile.visibility != Profile.Visibility.PUBLIC
            and not is_owner
        ):
            raise Http404

        query_serializer = ProfileEventCategoryQuerySerializer(
            data=self.request.query_params,
        )
        query_serializer.is_valid(raise_exception=True)

        return get_profile_events_queryset(
            user=profile.user,
            category=query_serializer.validated_data["category"],
        )


# ==================================================
# SHARED VISIBILITY QUERYSET
# ==================================================

class VibeSpaceVisibilityMixin:

    def get_visible_queryset(self, queryset):
        user = self.request.user

        queryset = queryset.select_related(
            "author",
            "author__profile",
            "event",
            "event__organising_hub",
        )

        if queryset.model is Moment:
            queryset = publicly_visible_moments(queryset)

        if user.is_authenticated:
            queryset = queryset.filter(
                Q(
                    author__profile__visibility=Profile.Visibility.PUBLIC,
                    author__is_active=True,
                    author__email_verified=True,
                )
                | Q(author=user)
            )
        else:
            queryset = queryset.filter(
                author__profile__visibility=Profile.Visibility.PUBLIC,
                author__is_active=True,
                author__email_verified=True,
            )

        username = self.request.query_params.get("username")

        if username:
            queryset = queryset.filter(
                author__username__iexact=username
            )

        queryset = annotate_content_follow_state(queryset, user)
        return queryset.annotate(
            like_count=Count("likes", distinct=True),
            comment_count=Count("comments", distinct=True),
            revibe_count=Count("revibes", distinct=True),
            save_count=Count("saved_by", distinct=True),
            share_count=Count("shares", distinct=True),
        ).order_by("-created_at", "-id")


# ==================================================
# VIBE LIST / CREATE
# ==================================================

class VibeListCreateView(
    VibeSpaceVisibilityMixin,
    generics.ListCreateAPIView,
):

    serializer_class = VibeSerializer
    queryset = Vibe.objects.all()
    parser_classes = [JSONParser]
    pagination_class = ProfileContentPagination

    def get_permissions(self):
        if self.request.method == "POST":
            return [IsAuthenticated()]

        return [AllowAny()]

    def get_queryset(self):
        return self.get_visible_queryset(
            Vibe.objects.all()
        )

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        if "page" not in request.query_params:
            # Preserve the legacy array shape while bounding unpaged reads.
            serializer = self.get_serializer(
                queryset[:self.paginator.page_size],
                many=True,
            )
            return Response(serializer.data)

        page = self.paginate_queryset(queryset)
        serializer = self.get_serializer(page, many=True)
        return self.get_paginated_response(serializer.data)

    def perform_create(self, serializer):
        serializer.save(author=self.request.user)


# ==================================================
# VIBE DETAIL / UPDATE / DELETE
# ==================================================

class VibeDetailView(
    VibeSpaceVisibilityMixin,
    generics.RetrieveUpdateDestroyAPIView,
):

    serializer_class = VibeSerializer
    queryset = Vibe.objects.all()
    permission_classes = [IsAuthorOrReadOnly]
    lookup_field = "id"

    def get_queryset(self):
        return self.get_visible_queryset(
            Vibe.objects.all()
        )

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.delete()

        return Response(
            {
                "success": True,
                "message": "Vibe deleted successfully.",
            },
            status=status.HTTP_200_OK,
        )


# ==================================================
# MOMENT LIST / CREATE
# ==================================================

class MomentListCreateView(
    VibeSpaceVisibilityMixin,
    generics.ListCreateAPIView,
):

    serializer_class = MomentSerializer
    queryset = Moment.objects.all()
    pagination_class = ProfileContentPagination

    parser_classes = [
        MultiPartParser,
        FormParser,
        JSONParser,
    ]

    def get_permissions(self):
        if self.request.method == "POST":
            return [IsAuthenticated()]

        return [AllowAny()]

    def get_queryset(self):
        return self.get_visible_queryset(
            Moment.objects.all()
        )

    def list(self, request, *args, **kwargs):
        queryset = self.filter_queryset(self.get_queryset())
        if "page" not in request.query_params:
            # Preserve the legacy array shape while bounding unpaged reads.
            serializer = self.get_serializer(
                queryset[:self.paginator.page_size],
                many=True,
            )
            return Response(serializer.data)

        page = self.paginate_queryset(queryset)
        serializer = self.get_serializer(page, many=True)
        return self.get_paginated_response(serializer.data)

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        uploaded_file = request.FILES.get("image")

        if not uploaded_file:
            return Response(
                {
                    "success": False,
                    "message": "Please select an image for your Moment.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            image_data = upload_moment_image(
                user_id=request.user.id,
                uploaded_file=uploaded_file,
            )

        except MomentImageError as error:
            return Response(
                {
                    "success": False,
                    "message": str(error),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            moment = serializer.save(
                author=request.user,
                image_url=image_data["image_url"],
                cloudinary_public_id=image_data["cloudinary_public_id"],
            )

        except Exception:
            try:
                delete_moment_image(
                    image_data["cloudinary_public_id"]
                )
            except MomentImageError:
                pass

            raise

        return Response(
            {
                "success": True,
                "message": "Moment published successfully.",
                "moment": self.get_serializer(moment).data,
            },
            status=status.HTTP_201_CREATED,
        )


# ==================================================
# MOMENT DETAIL / UPDATE / DELETE
# ==================================================

class MomentDetailView(
    VibeSpaceVisibilityMixin,
    generics.RetrieveUpdateDestroyAPIView,
):

    serializer_class = MomentSerializer
    queryset = Moment.objects.all()
    permission_classes = [IsAuthorOrReadOnly]
    lookup_field = "id"

    def get_queryset(self):
        return self.get_visible_queryset(
            Moment.objects.all()
        )

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()

        try:
            delete_moment_image(
                instance.cloudinary_public_id
            )

        except MomentImageError:
            # Image cleanup is best-effort. The Moment itself must still be
            # deletable even if remote storage cleanup fails.
            pass

        instance.delete()

        return Response(
            {
                "success": True,
                "message": "Moment deleted successfully.",
            },
            status=status.HTTP_200_OK,
        )
