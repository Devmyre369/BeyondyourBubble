from django.contrib.admin.sites import AdminSite
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.db.models.deletion import ProtectedError
from django.core.exceptions import ValidationError
from django.test import RequestFactory, TestCase, TransactionTestCase
from django.db import connection
from django.db.migrations.executor import MigrationExecutor
from django.utils import timezone

from events.admin import (
    EventAdmin,
    EventContactVerificationAdmin,
    EventModerationReviewAdmin,
    EventReportActionAdmin,
    EventRevisionAdmin,
    EventVerificationDecisionAdmin,
)
from events.models import (
    Event,
    EventAttendance,
    EventContactVerification,
    EventModerationReview,
    EventRegistration,
    EventReport,
    EventReportAction,
    EventRevision,
    EventVerificationDecision,
)
from hubs.models import Hub


User = get_user_model()


class EventModerationModelTests(TestCase):
    def setUp(self):
        self.owner = User.objects.create_user(
            username="phase1_owner",
            email="phase1_owner@example.com",
            password="TestPassword123!",
        )
        self.hub = Hub.objects.create(
            name="Phase 1 Club",
            slug="phase-1-club",
            hub_type=Hub.HubType.COMMUNITY,
            created_by=self.owner,
            owner=self.owner,
        )
        self.event = Event.objects.create(
            organising_hub=self.hub,
            created_by=self.owner,
            title="Phase 1 Event",
        )

    def test_new_state_domain_defaults_and_choices(self):
        self.assertEqual(self.event.publication_state, Event.PublicationState.SUBMITTED)
        self.assertEqual(self.event.moderation_status, Event.ModerationStatus.PENDING)
        self.assertEqual(self.event.verification_status, Event.VerificationStatus.UNVERIFIED)
        self.assertEqual(self.event.lifecycle_status, Event.LifecycleStatus.ACTIVE)
        self.assertEqual(Event.PublicationState.DRAFT, "draft")
        self.assertEqual(Event.ModerationStatus.CHANGES_REQUESTED, "changes_requested")

    def test_database_rejects_published_event_without_approval(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Event.objects.filter(pk=self.event.pk).update(
                    publication_state=Event.PublicationState.PUBLISHED,
                    moderation_status=Event.ModerationStatus.PENDING,
                )

    def test_database_requires_exactly_one_event_organiser(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Event.objects.filter(pk=self.event.pk).update(
                    organising_hub=None,
                    organising_user=None,
                )

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Event.objects.filter(pk=self.event.pk).update(
                    organising_user=self.owner,
                )

        individual = Event.objects.create(
            organising_hub=None,
            organising_user=self.owner,
            created_by=self.owner,
            title="Individual Event",
        )
        self.assertIsNone(individual.organising_hub_id)
        self.assertEqual(individual.organising_user_id, self.owner.pk)

    def test_revision_numbers_are_unique_per_event(self):
        revision = EventRevision.objects.create(
            event=self.event,
            revision_number=1,
            changed_fields=["title"],
            previous_values={"title": "Before"},
            new_values={"title": "After"},
            classification=EventRevision.Classification.MATERIAL,
            actor=self.owner,
        )
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                EventRevision.objects.create(
                    event=self.event,
                    revision_number=1,
                    changed_fields=["description"],
                    classification=EventRevision.Classification.MATERIAL,
                )
        revision.reason = "Changed after creation"
        with self.assertRaises(ValidationError):
            revision.save()
        with self.assertRaises(ValidationError):
            revision.delete()

    def test_only_one_active_report_per_reporter_and_event(self):
        report = EventReport.objects.create(
            event=self.event,
            reporter=self.owner,
            category=EventReport.Category.SAFETY,
        )
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                EventReport.objects.create(
                    event=self.event,
                    reporter=self.owner,
                    category=EventReport.Category.FRAUD,
                )
        EventReport.objects.filter(pk=report.pk).update(status=EventReport.Status.RESOLVED)
        replacement = EventReport.objects.create(
            event=self.event,
            reporter=self.owner,
            category=EventReport.Category.FRAUD,
        )
        self.assertNotEqual(report.pk, replacement.pk)

    def test_event_and_registration_history_prevent_parent_deletion(self):
        attendee = User.objects.create_user(
            username="phase1_attendee",
            email="phase1_attendee@example.com",
            password="TestPassword123!",
        )
        registration = EventRegistration.objects.create(event=self.event, user=attendee)
        attendance = EventAttendance.objects.create(registration=registration, verified_by=self.owner)
        EventModerationReview.objects.create(event=self.event, decision=EventModerationReview.Decision.APPROVED)
        EventContactVerification.objects.create(
            event=self.event,
            moderator=self.owner,
            method=EventContactVerification.Method.EMAIL,
            outcome=EventContactVerification.Outcome.CONFIRMED,
        )
        EventRevision.objects.create(
            event=self.event,
            revision_number=1,
            changed_fields=["title"],
            classification=EventRevision.Classification.MINOR,
        )
        report = EventReport.objects.create(
            event=self.event,
            reporter=attendee,
            category=EventReport.Category.OTHER,
        )
        EventReportAction.objects.create(report=report, action=EventReportAction.Action.SUBMITTED)
        EventVerificationDecision.objects.create(
            event=self.event,
            previous_state=Event.VerificationStatus.UNVERIFIED,
            new_state=Event.VerificationStatus.PENDING,
            reason="Verification requested.",
        )

        with self.assertRaises(ProtectedError):
            self.event.delete()
        with self.assertRaises(ProtectedError):
            registration.delete()
        self.assertTrue(EventAttendance.objects.filter(pk=attendance.pk).exists())

    def test_actor_set_null_keeps_attribution_snapshots(self):
        actor = User.objects.create_user(
            username="phase1_actor",
            email="phase1_actor@example.com",
            password="TestPassword123!",
        )
        revision = EventRevision.objects.create(
            event=self.event,
            revision_number=1,
            changed_fields=["title"],
            classification=EventRevision.Classification.MINOR,
            actor=actor,
            actor_username_snapshot=actor.username,
        )
        attempt = EventContactVerification.objects.create(
            event=self.event,
            moderator=actor,
            moderator_username_snapshot=actor.username,
            method=EventContactVerification.Method.EMAIL,
            outcome=EventContactVerification.Outcome.NO_RESPONSE,
        )
        decision = EventVerificationDecision.objects.create(
            event=self.event,
            previous_state=Event.VerificationStatus.UNVERIFIED,
            new_state=Event.VerificationStatus.PENDING,
            actor=actor,
            actor_username_snapshot=actor.username,
            reason="Review requested.",
        )
        review = EventModerationReview.objects.create(
            event=self.event,
            reviewer=actor,
            reviewer_username_snapshot=actor.username,
            decision=EventModerationReview.Decision.APPROVED,
        )
        attendee = User.objects.create_user(
            username="phase1_snapshot_attendee",
            email="phase1_snapshot_attendee@example.com",
            password="TestPassword123!",
        )
        registration = EventRegistration.objects.create(event=self.event, user=attendee)
        attendance = EventAttendance.objects.create(
            registration=registration,
            verified_by=actor,
            verified_by_username_snapshot=actor.username,
        )

        actor.delete()
        for record in (
            EventRevision.objects.get(pk=revision.pk),
            EventContactVerification.objects.get(pk=attempt.pk),
            EventVerificationDecision.objects.get(pk=decision.pk),
            EventModerationReview.objects.get(pk=review.pk),
            EventAttendance.objects.get(pk=attendance.pk),
        ):
            if isinstance(record, EventContactVerification):
                self.assertIsNone(record.moderator)
            elif isinstance(record, EventAttendance):
                self.assertIsNone(record.verified_by)
            elif isinstance(record, EventModerationReview):
                self.assertIsNone(record.reviewer)
            else:
                self.assertIsNone(record.actor)
        self.assertEqual(EventRevision.objects.get(pk=revision.pk).actor_username_snapshot, "phase1_actor")
        self.assertEqual(EventContactVerification.objects.get(pk=attempt.pk).moderator_username_snapshot, "phase1_actor")
        self.assertEqual(EventVerificationDecision.objects.get(pk=decision.pk).actor_username_snapshot, "phase1_actor")
        self.assertEqual(EventModerationReview.objects.get(pk=review.pk).reviewer_username_snapshot, "phase1_actor")
        self.assertEqual(EventAttendance.objects.get(pk=attendance.pk).verified_by_username_snapshot, "phase1_actor")

    def test_historical_admin_models_are_read_only(self):
        request = RequestFactory().get("/admin/")
        request.user = self.owner
        site = AdminSite()
        for model_admin, model in (
            (EventModerationReviewAdmin, EventModerationReview),
            (EventRevisionAdmin, EventRevision),
            (EventReportActionAdmin, EventReportAction),
            (EventVerificationDecisionAdmin, EventVerificationDecision),
            (EventContactVerificationAdmin, EventContactVerification),
        ):
            instance = model_admin(model, site)
            self.assertFalse(instance.has_add_permission(request))
            self.assertFalse(instance.has_change_permission(request))
            self.assertFalse(instance.has_delete_permission(request))
            self.assertIsNone(instance.get_actions(request).get("delete_selected"))
        self.assertFalse(EventAdmin(Event, site).has_delete_permission(request, self.event))


class EventStateBackfillMigrationTests(TransactionTestCase):
    migrate_from = [("events", "0010_alter_event_moderation_status_alter_event_status")]
    migrate_to = [("events", "0014_eventregistration_user_account_deletion_compatibility")]

    def setUp(self):
        executor = MigrationExecutor(connection)
        executor.migrate(self.migrate_from)
        old_apps = executor.loader.project_state(self.migrate_from).apps
        OldHub = old_apps.get_model("hubs", "Hub")
        OldEvent = old_apps.get_model("events", "Event")
        OldReview = old_apps.get_model("events", "EventModerationReview")
        OldContact = old_apps.get_model("events", "EventContactVerification")
        OldRegistration = old_apps.get_model("events", "EventRegistration")

        user = User.objects.create_user(
            username="event-state-migration-user",
            email="event-state-migration@example.com",
            password="TestPassword123!",
            onboarding_completed=False,
        )
        hub = OldHub.objects.create(
            name="Migration Event Club",
            slug="migration-event-club",
            hub_type="community",
            created_by_id=user.pk,
            owner_id=user.pk,
        )
        self.event_ids = [
            OldEvent.objects.create(
                organising_hub_id=hub.pk,
                created_by_id=user.pk,
                title=f"Migration event {status}-{moderation}",
                status=status,
                moderation_status=moderation,
            ).pk
            for status, moderation in (
                ("draft", "pending"),
                ("published", "approved"),
                ("cancelled", "pending"),
                ("archived", "approved"),
            )
        ]
        reviewed = OldEvent.objects.get(pk=self.event_ids[1])
        reviewed.reviewed_at = timezone.now()
        reviewed.reviewed_by_id = user.pk
        reviewed.save(update_fields=["reviewed_at", "reviewed_by"])
        OldReview.objects.create(event_id=reviewed.pk, reviewer_id=user.pk, decision="approved")
        OldContact.objects.create(
            event_id=reviewed.pk,
            moderator_id=user.pk,
            method="email",
            outcome="confirmed",
        )
        registration = OldRegistration.objects.create(
            event_id=reviewed.pk,
            user_id=user.pk,
            status="registered",
        )
        self.registration_id = registration.pk

        executor = MigrationExecutor(connection)
        executor.migrate(self.migrate_to)
        self.apps = executor.loader.project_state(self.migrate_to).apps
        self.username = user.username

    def tearDown(self):
        executor = MigrationExecutor(connection)
        executor.migrate(executor.loader.graph.leaf_nodes())
        super().tearDown()

    def test_legacy_states_are_mapped_and_existing_history_is_preserved(self):
        Event = self.apps.get_model("events", "Event")
        Review = self.apps.get_model("events", "EventModerationReview")
        Contact = self.apps.get_model("events", "EventContactVerification")
        Registration = self.apps.get_model("events", "EventRegistration")
        events = list(Event.objects.filter(pk__in=self.event_ids).order_by("created_at", "id"))
        self.assertEqual(events[0].publication_state, "submitted")
        self.assertEqual(events[0].lifecycle_status, "active")
        self.assertEqual(
            Event.objects.get(pk=self.event_ids[1]).publication_state,
            "published",
        )
        self.assertEqual(Event.objects.get(pk=self.event_ids[2]).lifecycle_status, "cancelled")
        self.assertEqual(Event.objects.get(pk=self.event_ids[3]).lifecycle_status, "archived")
        self.assertEqual(Event.objects.get(pk=self.event_ids[1]).created_by_username_snapshot, self.username)
        self.assertEqual(Review.objects.filter(event_id=self.event_ids[1]).count(), 1)
        self.assertEqual(Review.objects.get(event_id=self.event_ids[1]).reviewer_username_snapshot, self.username)
        self.assertEqual(Contact.objects.filter(event_id=self.event_ids[1]).count(), 1)
        self.assertEqual(Contact.objects.get(event_id=self.event_ids[1]).moderator_username_snapshot, self.username)
        registration = Registration.objects.get(pk=self.registration_id)
        self.assertEqual(registration.user_username_snapshot, self.username)
        self.assertEqual(registration.user_id, Event.objects.get(pk=self.event_ids[1]).created_by_id)


class EventLegacyLifecycleConstraintMigrationTests(TransactionTestCase):
    migrate_from = [("events", "0014_eventregistration_user_account_deletion_compatibility")]
    migrate_to = [("events", "0015_align_event_legacy_lifecycle_constraints")]

    def setUp(self):
        executor = MigrationExecutor(connection)
        executor.migrate(self.migrate_from)
        old_apps = executor.loader.project_state(self.migrate_from).apps
        OldHub = old_apps.get_model("hubs", "Hub")
        OldEvent = old_apps.get_model("events", "Event")
        user = User.objects.create_user(
            username="legacy-lifecycle-migration-user",
            email="legacy-lifecycle-migration@example.com",
            password="TestPassword123!",
            onboarding_completed=False,
        )
        hub = OldHub.objects.create(
            name="Legacy Lifecycle Club",
            slug="legacy-lifecycle-club",
            hub_type="community",
            created_by_id=user.pk,
            owner_id=user.pk,
        )
        event = OldEvent.objects.create(
            organising_hub_id=hub.pk,
            created_by_id=user.pk,
            title="Cancelled before lifecycle compatibility migration",
            status="cancelled",
            moderation_status="pending",
            publication_state="submitted",
            lifecycle_status="active",
        )
        self.event_id = event.pk

        executor = MigrationExecutor(connection)
        executor.migrate(self.migrate_to)
        self.apps = executor.loader.project_state(self.migrate_to).apps

    def tearDown(self):
        executor = MigrationExecutor(connection)
        executor.migrate(executor.loader.graph.leaf_nodes())
        super().tearDown()

    def test_legacy_cancelled_status_is_aligned_before_constraint(self):
        MigratedEvent = self.apps.get_model("events", "Event")
        self.assertEqual(
            MigratedEvent.objects.get(pk=self.event_id).lifecycle_status,
            "cancelled",
        )

