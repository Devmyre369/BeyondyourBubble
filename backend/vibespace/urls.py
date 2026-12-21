
from django.urls import path

from .views import (
    VibeListCreateView,
    VibeDetailView,
    MomentListCreateView,
    MomentDetailView,
    ProfileEventsView,
)

from .feed_views import FeedView, ProfilePostsView, SavedFeedView

from .interaction_views import (
    ContentCommentListCreateView,
    CommentDetailView,
    ContentRevibeView,
    ContentLikeView,
    ContentShareView,
    ContentHitView,
    SavedContentListCreateView,
    SavedContentDetailView,
)

urlpatterns = [
    # Feed
    path("feed/", FeedView.as_view(), name="vibespace-feed"),
    path(
        "profiles/<str:username>/posts/",
        ProfilePostsView.as_view(),
        name="profile-posts",
    ),
    path(
        "profiles/<str:username>/events/",
        ProfileEventsView.as_view(),
        name="profile-events",
    ),

    # Vibes
    path("vibes/", VibeListCreateView.as_view(), name="vibe-list-create"),
    path("vibes/<uuid:id>/", VibeDetailView.as_view(), name="vibe-detail"),

    # Moments
    path("moments/", MomentListCreateView.as_view(), name="moment-list-create"),
    path("moments/<uuid:id>/", MomentDetailView.as_view(), name="moment-detail"),

    # Comments
    path(
        "<str:content_type>/<uuid:content_id>/comments/",
        ContentCommentListCreateView.as_view(),
        name="content-comment-list-create",
    ),
    path(
        "comments/<uuid:comment_id>/",
        CommentDetailView.as_view(),
        name="comment-detail",
    ),

    # Revibes
    path(
        "<str:content_type>/<uuid:content_id>/revibe/",
        ContentRevibeView.as_view(),
        name="content-revibe",
    ),
    path(
        "<str:content_type>/<uuid:content_id>/like/",
        ContentLikeView.as_view(),
        name="content-like",
    ),
    path(
        "<str:content_type>/<uuid:content_id>/share/",
        ContentShareView.as_view(),
        name="content-share",
    ),
    path(
        "<str:content_type>/<uuid:content_id>/hit/",
        ContentHitView.as_view(),
        name="content-hit",
    ),

    # Saved content
    path("saved/", SavedContentListCreateView.as_view(), name="saved-content-list-create"),
    path("saved/feed/", SavedFeedView.as_view(), name="saved-content-feed"),
    path(
        "saved/<uuid:saved_id>/",
        SavedContentDetailView.as_view(),
        name="saved-content-detail",
    ),
]
