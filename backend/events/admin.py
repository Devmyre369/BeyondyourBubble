from django.contrib import admin

from .models import (
    Event,
    EventContactVerification,
    EventModerationReview,
    EventRegistration,
    EventReport,
    EventReportAction,
    EventRevision,
    EventVerificationDecision,
)


class ReadOnlyHistoryAdmin(admin.ModelAdmin):
    actions = None

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

class EventModerationReviewInline(admin.TabularInline):
    model = EventModerationReview
    extra = 0
    can_delete = False
    fields = (
        "reviewer",
        "decision",
        "review_notes",
        "review_category",
        "previous_publication_state",
        "new_publication_state",
        "previous_moderation_status",
        "new_moderation_status",
        "reviewed_at",
    )
    readonly_fields = fields

    def has_add_permission(self, request, obj=None):
        return False

    def has_change_permission(self, request, obj=None):
        return False


@admin.register(Event)
class EventAdmin(admin.ModelAdmin):
    inlines = (EventModerationReviewInline,)
    actions = None
    list_display = (
        "title",
        "organising_hub",
        "organising_user",
        "created_by",
        "category",
        "format",
        "status",
        "publication_state",
        "moderation_status",
        "verification_status",
        "lifecycle_status",
        "city",
        "starts_at",
        "created_at",
    )
    list_filter = (
        "status",
        "publication_state",
        "moderation_status",
        "verification_status",
        "lifecycle_status",
        "category",
        "format",
        "city",
        "created_at",
    )
    search_fields = (
        "title",
        "description",
        "city",
        "organising_hub__name",
        "organising_user__username",
        "created_by__username",
        "created_by_username_snapshot",
    )
    readonly_fields = (
        "id",
        "created_by_username_snapshot",
        "created_at",
        "updated_at",
    )
    list_select_related = ("organising_hub", "organising_user", "created_by", "reviewed_by")
    ordering = ("-created_at",)

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(EventModerationReview)
class EventModerationReviewAdmin(ReadOnlyHistoryAdmin):
    list_display = ("event", "decision", "reviewer", "review_category", "reviewed_at")
    list_filter = ("decision", "review_category", "reviewed_at")
    search_fields = ("event__title", "reviewer__username", "reviewer_username_snapshot", "review_notes")
    list_select_related = ("event", "reviewer")
    ordering = ("-reviewed_at", "-id")
    readonly_fields = tuple(field.name for field in EventModerationReview._meta.fields)


@admin.register(EventRevision)
class EventRevisionAdmin(ReadOnlyHistoryAdmin):
    list_display = ("event", "revision_number", "classification", "actor", "created_at")
    list_filter = ("classification", "created_at")
    search_fields = ("event__title", "actor__username", "actor_username_snapshot", "reason")
    list_select_related = ("event", "actor")
    ordering = ("-created_at", "-id")
    readonly_fields = tuple(field.name for field in EventRevision._meta.fields)


@admin.register(EventReport)
class EventReportAdmin(ReadOnlyHistoryAdmin):
    list_display = ("event", "category", "status", "reporter", "assigned_investigator", "created_at", "resolved_at")
    list_filter = ("status", "category", "created_at", "resolved_at")
    search_fields = (
        "event__title",
        "reporter__username",
        "reporter_username_snapshot",
        "assigned_investigator__username",
        "explanation",
    )
    list_select_related = ("event", "reporter", "assigned_investigator")
    ordering = ("-created_at", "-id")
    readonly_fields = tuple(field.name for field in EventReport._meta.fields)


@admin.register(EventReportAction)
class EventReportActionAdmin(ReadOnlyHistoryAdmin):
    list_display = ("report", "action", "actor", "previous_status", "new_status", "created_at")
    list_filter = ("action", "created_at")
    search_fields = ("report__event__title", "actor__username", "actor_username_snapshot", "reason")
    list_select_related = ("report", "report__event", "actor")
    ordering = ("-created_at", "-id")
    readonly_fields = tuple(field.name for field in EventReportAction._meta.fields)


@admin.register(EventVerificationDecision)
class EventVerificationDecisionAdmin(ReadOnlyHistoryAdmin):
    list_display = ("event", "previous_state", "new_state", "actor", "created_at")
    list_filter = ("previous_state", "new_state", "created_at")
    search_fields = ("event__title", "actor__username", "actor_username_snapshot", "reason")
    list_select_related = ("event", "actor")
    ordering = ("-created_at", "-id")
    readonly_fields = tuple(field.name for field in EventVerificationDecision._meta.fields)


@admin.register(EventContactVerification)
class EventContactVerificationAdmin(ReadOnlyHistoryAdmin):
    list_display = ("event", "method", "outcome", "moderator", "contacted_at")
    list_filter = ("method", "outcome", "contacted_at")
    search_fields = ("event__title", "moderator__username", "notes")
    list_select_related = ("event", "moderator")
    ordering = ("-contacted_at", "-id")
    readonly_fields = tuple(field.name for field in EventContactVerification._meta.fields)


@admin.register(EventRegistration)
class EventRegistrationAdmin(admin.ModelAdmin):
    actions = None
    list_display = ("event", "user", "user_username_snapshot", "status", "created_at", "updated_at")
    list_filter = ("status", "created_at")
    search_fields = ("event__title", "user__username", "user_username_snapshot")
    list_select_related = ("event", "user")
    ordering = ("-created_at", "-id")
    readonly_fields = ("user_username_snapshot",)

    def has_delete_permission(self, request, obj=None):
        return False
