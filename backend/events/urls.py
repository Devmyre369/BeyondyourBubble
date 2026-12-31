
from django.urls import path

from .views import (
    EventChoiceListView,
    EventCoverImageUploadView,
    EventDiscoveryDetailView,
    EventDiscoveryListCreateView,
    EventMapView,
    EventAttendanceView,
    EventModerationQueueView,
    EventModerationReviewView,
    EventRegistrationView,
    HubEventManagementListView,
    IndividualEventManagementListView,
    EventManagementDetailView,
    EventManagementCancelView,
    EventReportCreateView,
    CommunityEventSubmissionView,
    EventResubmissionView,
    EventDuplicateSuggestionsView,
    EventDuplicateLinkView,
    MyRegisteredEventsView,
)


urlpatterns = [
    path("community-submissions/", CommunityEventSubmissionView.as_view(), name="community-event-submission"),
    path("<uuid:event_id>/duplicates/", EventDuplicateSuggestionsView.as_view(), name="event-duplicate-suggestions"),
    path("moderation/<uuid:event_id>/duplicate-link/", EventDuplicateLinkView.as_view(), name="event-duplicate-link"),

    path(
        "map/",
        EventMapView.as_view(),
        name="event-map",
    ),

    path(
        "",
        EventDiscoveryListCreateView.as_view(),
        name="event-discovery",
    ),
    path(
        "choices/",
        EventChoiceListView.as_view(),
        name="event-choices",
    ),
    path(
        "mine/",
        MyRegisteredEventsView.as_view(),
        name="my-registered-events",
    ),
    path(
        "<uuid:event_id>/registration/",
        EventRegistrationView.as_view(),
        name="event-registration",
    ),
    path(
        "<uuid:event_id>/reports/",
        EventReportCreateView.as_view(),
        name="event-report-create",
    ),
    path(
        "moderation/",
        EventModerationQueueView.as_view(),
        name="event-moderation-queue",
    ),
    path(
        "moderation/<uuid:event_id>/review/",
        EventModerationReviewView.as_view(),
        name="event-moderation-review",
    ),
    path(
        "hubs/<uuid:hub_id>/",
        HubEventManagementListView.as_view(),
        name="hub-event-management",
    ),
    path(
        "manage/<uuid:event_id>/",
        EventManagementDetailView.as_view(),
        name="event-management-detail",
    ),
    path(
        "manage/mine/",
        IndividualEventManagementListView.as_view(),
        name="individual-event-management-list",
    ),
    path(
        "manage/<uuid:event_id>/attendance/",
        EventAttendanceView.as_view(),
        name="event-attendance",
    ),
    path(
        "manage/<uuid:event_id>/cancel/",
        EventManagementCancelView.as_view(),
        name="event-management-cancel",
    ),
    path("manage/<uuid:event_id>/resubmit/", EventResubmissionView.as_view(), name="event-resubmit"),
    path(
        "manage/<uuid:event_id>/cover-image/",
        EventCoverImageUploadView.as_view(),
        name="event-cover-image-upload",
    ),
    path(
        "<uuid:id>/",
        EventDiscoveryDetailView.as_view(),
        name="event-discovery-detail",
    ),
]
