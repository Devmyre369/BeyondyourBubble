
import uuid

from django.conf import settings
from django.db import models
from django.db import router
from django.core.exceptions import ValidationError


class AppendOnlyEventRecord(models.Model):
    """Prevent ordinary model instance updates or deletes on audit rows."""

    class Meta:
        abstract = True

    def save(self, *args, **kwargs):
        using = kwargs.get("using") or router.db_for_write(type(self), instance=self)
        if self.pk is not None and type(self)._base_manager.using(using).filter(pk=self.pk).exists():
            raise ValidationError("Event audit records are append-only.")
        return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValidationError("Event audit records cannot be deleted.")


class Event(models.Model):

    class OrganiserKind(models.TextChoices):
        CLUB = "club", "Club"
        INDIVIDUAL = "individual", "Individual"
        EXTERNAL = "external", "External"

    class SubmissionSource(models.TextChoices):
        CLUB = "club", "Club submission"
        INDIVIDUAL = "individual", "Individual submission"
        COMMUNITY_MOMENT = "community_moment", "Community Moment submission"

    class RegistrationMode(models.TextChoices):
        INTERNAL = "internal", "BYB registration"
        EXTERNAL = "external", "External registration"
        NONE = "none", "No registration required"

    class PublicationState(models.TextChoices):
        DRAFT = "draft", "Draft"
        SUBMITTED = "submitted", "Submitted"
        PUBLISHED = "published", "Published"

    class ModerationStatus(models.TextChoices):
        PENDING = "pending", "Pending Review"
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"
        CHANGES_REQUESTED = "changes_requested", "Changes Requested"
        SUSPENDED = "suspended", "Suspended"

    class VerificationStatus(models.TextChoices):
        UNVERIFIED = "unverified", "Unverified"
        PENDING = "pending", "Pending"
        VERIFIED = "verified", "Verified"
        REJECTED = "rejected", "Rejected"
        REVOKED = "revoked", "Revoked"

    class LifecycleStatus(models.TextChoices):
        ACTIVE = "active", "Active"
        CANCELLED = "cancelled", "Cancelled"
        ARCHIVED = "archived", "Archived"

    class Category(models.TextChoices):
        TECHNICAL = "technical", "Technical"
        CULTURAL = "cultural", "Cultural"
        ACADEMIC = "academic", "Academic"
        SPORTS = "sports", "Sports"
        BUSINESS = "business", "Business & Entrepreneurship"
        ENTERTAINMENT = "entertainment", "Entertainment"
        SOCIAL = "social", "Social & Community"
        POLITICAL = "political", "Political & Public Affairs"
        WORKSHOP = "workshop", "Workshop & Seminar"
        OTHER = "other", "Other"

    class Format(models.TextChoices):
        OFFLINE = "offline", "Offline"
        ONLINE = "online", "Online"
        HYBRID = "hybrid", "Hybrid"

    class Status(models.TextChoices):
        DRAFT = "draft", "Draft"
        PUBLISHED = "published", "Published"
        CANCELLED = "cancelled", "Cancelled"
        COMPLETED = "completed", "Completed"
        ARCHIVED = "archived", "Archived"

    class RejectionCategory(models.TextChoices):
        INCOMPLETE = "incomplete", "Incomplete information"
        UNVERIFIABLE = "unverifiable", "Invalid or unverifiable details"
        DUPLICATE = "duplicate", "Duplicate event"
        MISLEADING = "misleading", "Misleading information"
        POLICY = "policy_violation", "Policy violation"
        INAPPROPRIATE = "inappropriate", "Inappropriate content"
        OTHER = "other", "Other"

    id = models.UUIDField(
        primary_key=True,
        default=uuid.uuid4,
        editable=False,
    )

    # Event ownership and submission
    organising_hub = models.ForeignKey(
        "hubs.Hub",
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="events",
    )

    organising_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name="organised_events",
    )

    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="created_events",
    )

    created_by_username_snapshot = models.CharField(
        max_length=150,
        blank=True,
        default="",
    )

    organiser_kind = models.CharField(max_length=12, choices=OrganiserKind.choices, default=OrganiserKind.INDIVIDUAL)
    submission_source = models.CharField(max_length=24, choices=SubmissionSource.choices, default=SubmissionSource.INDIVIDUAL)
    external_organiser_name = models.CharField(max_length=200, blank=True, default="")
    external_organiser_url = models.URLField(max_length=500, blank=True, default="")
    official_source_url = models.URLField(max_length=500, blank=True, default="")
    community_manager = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True,
        related_name="managed_community_events",
    )
    share_submitter_attribution = models.BooleanField(default=False)
    registration_mode = models.CharField(max_length=12, choices=RegistrationMode.choices, default=RegistrationMode.INTERNAL)
    external_registration_url = models.URLField(max_length=500, blank=True, default="")
    submission_token = models.UUIDField(null=True, blank=True, unique=True)
    duplicate_of = models.ForeignKey(
        "self", on_delete=models.PROTECT, null=True, blank=True,
        related_name="duplicate_events",
    )
    cancellation_requested_at = models.DateTimeField(null=True, blank=True)
    cancellation_requested_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True,
        related_name="requested_event_cancellations",
    )
    cancellation_request_reason = models.CharField(max_length=1000, blank=True, default="")

    # Organiser contact details
    # Private information used by authorised BYB moderators.
    # Submission validation will enforce required fields.

    organiser_contact_name = models.CharField(
        max_length=150,
        blank=True,
        default="",
    )

    organiser_designation = models.CharField(
        max_length=100,
        blank=True,
        default="",
    )

    organiser_phone = models.CharField(
        max_length=20,
        blank=True,
        default="",
    )

    organiser_whatsapp = models.CharField(
        max_length=20,
        blank=True,
        default="",
    )

    organiser_email = models.EmailField(
        blank=True,
        default="",
    )

    organiser_contact_consent = models.BooleanField(
        default=False,
    )

    # Basic event information
    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)

    category = models.CharField(
        max_length=30,
        choices=Category.choices,
        default=Category.OTHER,
    )

    cover_image_url = models.URLField(
        max_length=500,
        blank=True,
    )

    cover_image_public_id = models.CharField(
        max_length=255,
        blank=True,
    )

    # Event schedule
    starts_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    ends_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    # Event format
    format = models.CharField(
        max_length=20,
        choices=Format.choices,
        default=Format.OFFLINE,
    )

    # Physical location
    venue_name = models.CharField(
        max_length=200,
        blank=True,
    )

    venue_address = models.TextField(blank=True)

    city = models.CharField(
        max_length=100,
        blank=True,
    )


    # Geographic coordinates for Discover map.
    # Optional to preserve compatibility with existing events.
    venue_latitude = models.DecimalField(
        max_digits=9,
        decimal_places=6,
        null=True,
        blank=True,
    )

    venue_longitude = models.DecimalField(
        max_digits=9,
        decimal_places=6,
        null=True,
        blank=True,
    )

    # Online participation
    online_join_url = models.URLField(
        max_length=500,
        blank=True,
    )

    online_access_instructions = models.TextField(
        blank=True,
    )

    # Event lifecycle
    status = models.CharField(
        max_length=20,
        choices=Status.choices,
        default=Status.DRAFT,
    )

    # New state domains. Legacy status fields remain during API compatibility.
    publication_state = models.CharField(
        max_length=20,
        choices=PublicationState.choices,
        default=PublicationState.SUBMITTED,
    )

    verification_status = models.CharField(
        max_length=20,
        choices=VerificationStatus.choices,
        default=VerificationStatus.UNVERIFIED,
    )

    lifecycle_status = models.CharField(
        max_length=20,
        choices=LifecycleStatus.choices,
        default=LifecycleStatus.ACTIVE,
    )

    suspended_at = models.DateTimeField(null=True, blank=True)
    suspended_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="suspended_events",
    )
    suspended_by_username_snapshot = models.CharField(max_length=150, blank=True, default="")
    suspension_reason = models.TextField(blank=True, default="")
    suspended_from_publication_state = models.CharField(
        max_length=20,
        choices=PublicationState.choices,
        blank=True,
        default="",
    )
    suspended_from_moderation_status = models.CharField(
        max_length=20,
        choices=ModerationStatus.choices,
        blank=True,
        default="",
    )

    # Event cancellation
    # Events are retained in the database for historical records.
    cancellation_reason = models.CharField(
        max_length=1000,
        blank=True,
        default="",
    )

    cancelled_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    cancelled_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="cancelled_events",
    )

    # BYB moderation
    moderation_status = models.CharField(
        max_length=20,
        choices=ModerationStatus.choices,
        default=ModerationStatus.PENDING,
    )

    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_events",
    )

    review_notes = models.TextField(blank=True)

    review_category = models.CharField(
        max_length=24,
        choices=RejectionCategory.choices,
        blank=True,
    )

    reviewed_at = models.DateTimeField(
        null=True,
        blank=True,
    )

    # Timestamps
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(
                fields=["status", "moderation_status", "starts_at"],
                name="event_discovery_idx",
            ),
            models.Index(
                fields=["city", "category"],
                name="event_city_category_idx",
            ),
            models.Index(
                fields=["publication_state", "moderation_status", "lifecycle_status", "starts_at"],
                name="evt_public_state_idx",
            ),
            models.Index(
                fields=["moderation_status", "created_at"],
                name="evt_moderation_queue_idx",
            ),
            models.Index(
                fields=["submission_source", "moderation_status", "created_at"],
                name="evt_source_moderation_idx",
            ),
        ]
        constraints = [
            models.CheckConstraint(
                condition=(
                    models.Q(organiser_kind="club", organising_hub__isnull=False, organising_user__isnull=True, external_organiser_name="")
                    | models.Q(organiser_kind="individual", organising_hub__isnull=True, organising_user__isnull=False, external_organiser_name="")
                    | models.Q(organiser_kind="external", organising_hub__isnull=True, organising_user__isnull=True) & ~models.Q(external_organiser_name="")
                ),
                name="evt_organiser_kind_consistent",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(organiser_kind="club", submission_source="club")
                    | models.Q(organiser_kind="individual", submission_source="individual")
                    | models.Q(
                        organiser_kind="external",
                        submission_source="community_moment",
                        community_manager__isnull=False,
                    ) & ~models.Q(official_source_url="")
                ),
                name="evt_source_matches_organiser",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(registration_mode="external") & ~models.Q(external_registration_url="")
                    | ~models.Q(registration_mode="external") & models.Q(external_registration_url="")
                ),
                name="evt_registration_url_mode_consistent",
            ),
            models.CheckConstraint(
                condition=models.Q(publication_state__in=["draft", "submitted", "published"]),
                name="evt_publication_state_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(moderation_status__in=["pending", "approved", "rejected", "changes_requested", "suspended"]),
                name="evt_moderation_state_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(verification_status__in=["unverified", "pending", "verified", "rejected", "revoked"]),
                name="evt_verification_state_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(lifecycle_status__in=["active", "cancelled", "archived"]),
                name="evt_lifecycle_state_valid",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(status="cancelled", lifecycle_status="cancelled")
                    | (
                        ~models.Q(status="cancelled")
                        & ~models.Q(lifecycle_status="cancelled")
                    )
                ),
                name="evt_cancelled_lifecycle_legacy_match",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(status="archived", lifecycle_status="archived")
                    | (
                        ~models.Q(status="archived")
                        & ~models.Q(lifecycle_status="archived")
                    )
                ),
                name="evt_archived_lifecycle_legacy_match",
            ),
            models.CheckConstraint(
                condition=(
                    ~models.Q(publication_state="published")
                    | models.Q(moderation_status__in=["approved", "suspended"])
                ),
                name="evt_published_requires_approval",
            ),
            models.CheckConstraint(
                condition=(
                    models.Q(
                        venue_latitude__isnull=True,
                        venue_longitude__isnull=True,
                    )
                    | models.Q(
                        venue_latitude__isnull=False,
                        venue_longitude__isnull=False,
                    )
                ),
                name="evt_coordinates_both_or_none",
            ),
            models.CheckConstraint(
                condition=(
                    (
                        models.Q(venue_latitude__gte=-90)
                        & models.Q(venue_latitude__lte=90)
                    )
                    | models.Q(venue_latitude__isnull=True)
                )
                & (
                    (
                        models.Q(venue_longitude__gte=-180)
                        & models.Q(venue_longitude__lte=180)
                    )
                    | models.Q(venue_longitude__isnull=True)
                ),
                name="evt_coordinates_valid_range",
            ),
        ]

    def clean(self):
        errors = {}

        if self.organiser_kind == self.OrganiserKind.EXTERNAL:
            if self.organising_hub_id or self.organising_user_id or not self.external_organiser_name.strip() or not self.official_source_url or not self.community_manager_id:
                errors["organiser_kind"] = "External Events require an external organiser name and no BYB organiser account."
        elif self.organiser_kind == self.OrganiserKind.CLUB:
            if not self.organising_hub_id or self.organising_user_id:
                errors["organiser_kind"] = "Club Events require exactly one organising Club."
        elif self.organiser_kind == self.OrganiserKind.INDIVIDUAL:
            if not self.organising_user_id or self.organising_hub_id:
                errors["organiser_kind"] = "Individual Events require exactly one organising user."

        if self.registration_mode == self.RegistrationMode.EXTERNAL and not self.external_registration_url:
            errors["external_registration_url"] = "External registration requires a registration URL."
        if self.registration_mode != self.RegistrationMode.EXTERNAL and self.external_registration_url:
            errors["external_registration_url"] = "Only external registration mode may include an external registration URL."

        if self.publication_state == self.PublicationState.PUBLISHED and self.moderation_status not in (
            self.ModerationStatus.APPROVED,
            self.ModerationStatus.SUSPENDED,
        ):
            errors["publication_state"] = "Only approved or suspended Events can retain published publication state."

        cancellation_status_matches = (
            self.status == self.Status.CANCELLED
        ) == (
            self.lifecycle_status == self.LifecycleStatus.CANCELLED
        )

        archival_status_matches = (
            self.status == self.Status.ARCHIVED
        ) == (
            self.lifecycle_status == self.LifecycleStatus.ARCHIVED
        )

        if not cancellation_status_matches:
            errors["lifecycle_status"] = (
                "Legacy cancelled status and cancelled lifecycle status must match."
            )

        if not archival_status_matches:
            errors["lifecycle_status"] = (
                "Legacy archived status and archived lifecycle status must match."
            )

        if (
            (self.venue_latitude is None)
            != (self.venue_longitude is None)
        ):
            errors["venue_latitude"] = (
                "Latitude and longitude must both be provided or both be empty."
            )

        if self.venue_latitude is not None:
            if not -90 <= self.venue_latitude <= 90:
                errors["venue_latitude"] = "Latitude must be between -90 and 90."

        if self.venue_longitude is not None:
            if not -180 <= self.venue_longitude <= 180:
                errors["venue_longitude"] = "Longitude must be between -180 and 180."

        if errors:
            raise ValidationError(errors)

    def __str__(self):
        return self.title

    def save(self, *args, **kwargs):
        # Preserve compatibility with existing internal callers that create
        # Club Events directly and predate organiser_kind.
        if self.organising_hub_id and self.organiser_kind == self.OrganiserKind.INDIVIDUAL and not self.organising_user_id:
            self.organiser_kind = self.OrganiserKind.CLUB
            self.submission_source = self.SubmissionSource.CLUB
        return super().save(*args, **kwargs)


class EventModerationReview(AppendOnlyEventRecord):
    """Immutable audit entry for each BYB moderation decision."""

    class Decision(models.TextChoices):
        APPROVED = "approved", "Approved"
        REJECTED = "rejected", "Rejected"
        CHANGES_REQUESTED = "changes_requested", "Changes requested"
        CANCELLATION_APPROVED = "approve_cancellation", "Community cancellation approved"
        SUSPENDED = "suspended", "Suspended"
        RESTORED = "restored", "Restored"
        ARCHIVED = "archived", "Archived"

    class RejectionCategory(models.TextChoices):
        INCOMPLETE = "incomplete", "Incomplete information"
        UNVERIFIABLE = "unverifiable", "Invalid or unverifiable details"
        DUPLICATE = "duplicate", "Duplicate event"
        MISLEADING = "misleading", "Misleading information"
        POLICY = "policy_violation", "Policy violation"
        INAPPROPRIATE = "inappropriate", "Inappropriate content"
        OTHER = "other", "Other"

    event = models.ForeignKey(
        Event,
        on_delete=models.PROTECT,
        related_name="moderation_history",
    )

    reviewer = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="event_moderation_reviews",
    )

    decision = models.CharField(
        max_length=20,
        choices=Decision.choices,
    )

    review_notes = models.TextField(blank=True)

    review_category = models.CharField(
        max_length=24,
        choices=RejectionCategory.choices,
        blank=True,
    )

    previous_publication_state = models.CharField(max_length=20, blank=True, default="")
    new_publication_state = models.CharField(max_length=20, blank=True, default="")
    previous_moderation_status = models.CharField(max_length=20, blank=True, default="")
    new_moderation_status = models.CharField(max_length=20, blank=True, default="")
    reviewer_username_snapshot = models.CharField(max_length=150, blank=True, default="")
    metadata = models.JSONField(default=dict, blank=True)

    reviewed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-reviewed_at"]
        indexes = [models.Index(fields=["event", "reviewed_at"], name="evt_review_event_time_idx")]

    def __str__(self):
        return f"{self.event.title}: {self.get_decision_display()}"


class EventContactVerification(AppendOnlyEventRecord):
    """
    Audit history of direct organiser contact and verification attempts.
    """

    class Method(models.TextChoices):
        PHONE = "phone", "Phone call"
        WHATSAPP = "whatsapp", "WhatsApp"
        EMAIL = "email", "Email"

    class Outcome(models.TextChoices):
        CONFIRMED = "confirmed", "Identity and event confirmed"
        NO_RESPONSE = "no_response", "No response"
        UNABLE_TO_REACH = "unable_to_reach", "Unable to reach"
        DETAILS_MISMATCH = "details_mismatch", "Details did not match"
        MORE_INFORMATION = "more_information", "More information required"

    event = models.ForeignKey(
        Event,
        on_delete=models.PROTECT,
        related_name="contact_verifications",
    )

    moderator = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="event_contact_verifications",
    )
    moderator_username_snapshot = models.CharField(max_length=150, blank=True, default="")

    method = models.CharField(
        max_length=12,
        choices=Method.choices,
    )

    outcome = models.CharField(
        max_length=24,
        choices=Outcome.choices,
    )

    notes = models.TextField(
        blank=True,
        max_length=2000,
    )

    contacted_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-contacted_at"]
        indexes = [models.Index(fields=["event", "contacted_at"], name="evt_contact_event_time_idx")]

    def __str__(self):
        return (
            f"{self.event.title}: "
            f"{self.get_outcome_display()}"
        )


class EventRegistration(models.Model):

    class Status(models.TextChoices):
        REGISTERED = "registered", "Registered"
        CANCELLED = "cancelled", "Cancelled"

    event = models.ForeignKey(
        Event,
        on_delete=models.PROTECT,
        related_name="registrations",
    )

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="event_registrations",
    )
    user_username_snapshot = models.CharField(max_length=150, blank=True, default="")

    status = models.CharField(
        max_length=12,
        choices=Status.choices,
        default=Status.REGISTERED,
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["event", "user"],
                name="unique_event_registration",
            ),
        ]
        indexes = [
            models.Index(
                fields=["user", "status"],
                name="evt_reg_user_status_idx",
            ),
        ]

    def save(self, *args, **kwargs):
        if self.user_id and not self.user_username_snapshot:
            self.user_username_snapshot = self.user.username
            if kwargs.get("update_fields") is not None:
                kwargs["update_fields"] = set(kwargs["update_fields"]) | {"user_username_snapshot"}
        super().save(*args, **kwargs)

    def __str__(self):
        attendee = self.user.username if self.user_id else (self.user_username_snapshot or "Deleted user")
        return f"{attendee} - {self.event.title} ({self.get_status_display()})"


class EventAttendance(models.Model):

    class VerificationMethod(models.TextChoices):
        MANAGER_MANUAL = "manager_manual", "Manager manual"

    registration = models.OneToOneField(
        EventRegistration,
        on_delete=models.PROTECT,
        related_name="attendance",
    )

    verified_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="verified_event_attendance",
    )
    verified_by_username_snapshot = models.CharField(max_length=150, blank=True, default="")

    verified_at = models.DateTimeField(auto_now_add=True)

    verification_method = models.CharField(
        max_length=20,
        choices=VerificationMethod.choices,
        default=VerificationMethod.MANAGER_MANUAL,
    )

    def __str__(self):
        attendee = (
            self.registration.user.username
            if self.registration.user_id
            else (self.registration.user_username_snapshot or "Deleted user")
        )
        return (
            f"Attendance for {attendee} "
            f"at {self.registration.event.title}"
        )


class EventRevision(AppendOnlyEventRecord):
    class Classification(models.TextChoices):
        MATERIAL = "material", "Material"
        MINOR = "minor", "Minor"

    event = models.ForeignKey(Event, on_delete=models.PROTECT, related_name="revisions")
    revision_number = models.PositiveIntegerField()
    changed_fields = models.JSONField(default=list)
    previous_values = models.JSONField(default=dict)
    new_values = models.JSONField(default=dict)
    classification = models.CharField(max_length=12, choices=Classification.choices)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="event_revisions",
    )
    actor_username_snapshot = models.CharField(max_length=150, blank=True, default="")
    reason = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["event_id", "revision_number"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(classification__in=["material", "minor"]),
                name="evt_revision_class_valid",
            ),
            models.UniqueConstraint(fields=["event", "revision_number"], name="evt_revision_number_unique"),
            models.CheckConstraint(condition=models.Q(revision_number__gt=0), name="evt_revision_number_positive"),
        ]
        indexes = [models.Index(fields=["event", "created_at"], name="evt_revision_event_time_idx")]

    def __str__(self):
        return f"{self.event_id} revision {self.revision_number}"


class EventReport(models.Model):
    class Category(models.TextChoices):
        SAFETY = "safety", "Safety concern"
        FRAUD = "fraud", "Fraud or scam"
        MISLEADING = "misleading", "Misleading Event information"
        IMPERSONATION = "impersonation", "Impersonation or unauthorized representation"
        SPAM = "spam", "Spam or promotional abuse"
        HARMFUL = "harmful", "Prohibited or harmful content"
        OTHER = "other", "Other"

    class Status(models.TextChoices):
        OPEN = "open", "Open"
        INVESTIGATING = "investigating", "Investigating"
        ESCALATED = "escalated", "Escalated"
        RESOLVED = "resolved", "Resolved"
        DISMISSED = "dismissed", "Dismissed"

    class Outcome(models.TextChoices):
        ACTION_TAKEN = "action_taken", "Action taken"
        NO_VIOLATION = "no_violation", "No violation found"
        INSUFFICIENT_EVIDENCE = "insufficient_evidence", "Insufficient evidence"
        DUPLICATE = "duplicate", "Duplicate report"
        OTHER = "other", "Other"

    event = models.ForeignKey(Event, on_delete=models.PROTECT, related_name="reports")
    reporter = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="event_reports",
    )
    reporter_username_snapshot = models.CharField(max_length=150, blank=True, default="")
    category = models.CharField(max_length=20, choices=Category.choices)
    explanation = models.TextField(blank=True, default="")
    status = models.CharField(max_length=20, choices=Status.choices, default=Status.OPEN)
    assigned_investigator = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="assigned_event_reports",
    )
    assigned_investigator_username_snapshot = models.CharField(max_length=150, blank=True, default="")
    resolution_outcome = models.CharField(max_length=24, choices=Outcome.choices, blank=True, default="")
    resolution_reason = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    resolved_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(category__in=["safety", "fraud", "misleading", "impersonation", "spam", "harmful", "other"]),
                name="evt_report_category_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(status__in=["open", "investigating", "escalated", "resolved", "dismissed"]),
                name="evt_report_status_valid",
            ),
            models.UniqueConstraint(
                fields=["event", "reporter"],
                condition=models.Q(status__in=["open", "investigating", "escalated"]),
                name="evt_one_active_report_per_user",
            ),
        ]
        indexes = [
            models.Index(fields=["status", "created_at"], name="evt_report_queue_idx"),
            models.Index(fields=["status", "category", "created_at"], name="evt_report_filter_idx"),
            models.Index(fields=["event", "created_at"], name="evt_report_event_time_idx"),
        ]

    def __str__(self):
        return f"{self.get_category_display()} report for {self.event_id}"


class EventReportAction(AppendOnlyEventRecord):
    class Action(models.TextChoices):
        SUBMITTED = "submitted", "Submitted"
        EVIDENCE_ADDED = "evidence_added", "Evidence added"
        INVESTIGATING = "investigating", "Investigation started"
        ESCALATED = "escalated", "Escalated"
        ASSIGNED = "assigned", "Assigned"
        RESOLVED = "resolved", "Resolved"
        DISMISSED = "dismissed", "Dismissed"

    report = models.ForeignKey(EventReport, on_delete=models.PROTECT, related_name="actions")
    action = models.CharField(max_length=20, choices=Action.choices)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="event_report_actions",
    )
    actor_username_snapshot = models.CharField(max_length=150, blank=True, default="")
    previous_status = models.CharField(max_length=20, blank=True, default="")
    new_status = models.CharField(max_length=20, blank=True, default="")
    reason = models.TextField(blank=True, default="")
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at", "id"]
        indexes = [models.Index(fields=["report", "created_at"], name="evt_report_action_time_idx")]


class EventVerificationDecision(AppendOnlyEventRecord):
    event = models.ForeignKey(Event, on_delete=models.PROTECT, related_name="verification_decisions")
    previous_state = models.CharField(max_length=20, choices=Event.VerificationStatus.choices)
    new_state = models.CharField(max_length=20, choices=Event.VerificationStatus.choices)
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="event_verification_decisions",
    )
    actor_username_snapshot = models.CharField(max_length=150, blank=True, default="")
    reason = models.TextField()
    evidence_summary = models.TextField(blank=True, default="")
    evidence_reference = models.TextField(blank=True, default="")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at", "-id"]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(previous_state__in=["unverified", "pending", "verified", "rejected", "revoked"]),
                name="evt_verify_previous_valid",
            ),
            models.CheckConstraint(
                condition=models.Q(new_state__in=["unverified", "pending", "verified", "rejected", "revoked"]),
                name="evt_verify_new_valid",
            ),
        ]
        indexes = [models.Index(fields=["event", "created_at"], name="evt_verify_event_time_idx")]
