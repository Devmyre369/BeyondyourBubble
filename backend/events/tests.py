
from datetime import datetime, time, timedelta
from unittest.mock import patch
from accounts.models import Notification, UserSettings
from accounts.models import Profile
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.test import TestCase
from django.utils import timezone
from rest_framework.exceptions import ValidationError
from rest_framework.test import APITestCase
from django.core.files.uploadedfile import SimpleUploadedFile
from vibespace.models import Vibe, Moment
from accounts.models import Notification
from events.models import (
    Event,
    EventAttendance,
    EventModerationReview,
    EventRegistration,
    EventReport,
    EventReportAction,
)
from events.services.attendance_service import (
    AttendanceConflict,
    record_event_attendance,
)
from hubs.models import Hub, HubMembership


User = get_user_model()


class EventAttendanceModelTests(TestCase):

    def setUp(self):
        self.verifier = User.objects.create_user(
            username="attendance_verifier",
            email="attendance_verifier@example.com",
            password="TestPassword123!",
        )
        self.attendee = User.objects.create_user(
            username="attendance_attendee",
            email="attendance_attendee@example.com",
            password="TestPassword123!",
        )
        self.hub = Hub.objects.create(
            name="Attendance Test Hub",
            slug="attendance-test-hub",
            hub_type=Hub.HubType.COMMUNITY,
            created_by=self.verifier,
            owner=self.verifier,
        )
        self.event = Event.objects.create(
            organising_hub=self.hub,
            created_by=self.verifier,
            title="Attendance Test Event",
        )
        self.registration = EventRegistration.objects.create(
            event=self.event,
            user=self.attendee,
            status=EventRegistration.Status.REGISTERED,
        )

    def test_create_attendance_records_registration_verifier_and_timestamp(self):
        before_create = timezone.now()

        attendance = EventAttendance.objects.create(
            registration=self.registration,
            verified_by=self.verifier,
        )

        after_create = timezone.now()
        self.assertEqual(attendance.registration, self.registration)
        self.assertEqual(attendance.verified_by, self.verifier)
        self.assertEqual(
            attendance.verification_method,
            EventAttendance.VerificationMethod.MANAGER_MANUAL,
        )
        self.assertGreaterEqual(attendance.verified_at, before_create)
        self.assertLessEqual(attendance.verified_at, after_create)

    def test_database_prevents_duplicate_attendance_for_registration(self):
        EventAttendance.objects.create(
            registration=self.registration,
            verified_by=self.verifier,
        )

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                EventAttendance.objects.create(
                    registration=self.registration,
                    verified_by=self.verifier,
                )

        self.assertEqual(
            EventAttendance.objects.filter(
                registration=self.registration,
            ).count(),
            1,
        )

    def test_attendance_remains_associated_after_cancel_and_reregistration(self):
        attendance = EventAttendance.objects.create(
            registration=self.registration,
            verified_by=self.verifier,
        )

        self.registration.status = EventRegistration.Status.CANCELLED
        self.registration.save(update_fields=["status"])
        self.registration.refresh_from_db()
        self.assertEqual(self.registration.attendance, attendance)

        self.registration.status = EventRegistration.Status.REGISTERED
        self.registration.save(update_fields=["status"])
        self.registration.refresh_from_db()
        self.assertEqual(self.registration.attendance, attendance)
        self.assertEqual(EventAttendance.objects.count(), 1)

    def test_cancelled_registration_reactivation_preserves_username_snapshot(self):
        snapshot = self.registration.user_username_snapshot
        self.assertEqual(snapshot, self.attendee.username)
        self.registration.status = EventRegistration.Status.CANCELLED
        self.registration.save(update_fields=["status", "updated_at"])
        self.registration.status = EventRegistration.Status.REGISTERED
        self.registration.save(update_fields=["status", "updated_at"])
        self.registration.refresh_from_db()
        self.assertEqual(self.registration.user_username_snapshot, snapshot)

    def test_creating_attendance_does_not_change_registration_data(self):
        original_values = (
            self.registration.status,
            self.registration.created_at,
            self.registration.updated_at,
        )

        EventAttendance.objects.create(
            registration=self.registration,
            verified_by=self.verifier,
        )

        self.registration.refresh_from_db()
        self.assertEqual(
            (
                self.registration.status,
                self.registration.created_at,
                self.registration.updated_at,
            ),
            original_values,
        )

    def test_cancelled_registration_does_not_create_attendance_automatically(self):
        cancelled_registration = EventRegistration.objects.create(
            event=self.event,
            user=User.objects.create_user(
                username="cancelled_attendee",
                email="cancelled_attendee@example.com",
                password="TestPassword123!",
            ),
            status=EventRegistration.Status.CANCELLED,
        )

        self.assertFalse(
            EventAttendance.objects.filter(
                registration=cancelled_registration,
            ).exists(),
        )

    def test_completed_event_does_not_create_attendance_automatically(self):
        self.event.status = Event.Status.COMPLETED
        self.event.save(update_fields=["status"])

        self.assertFalse(
            EventAttendance.objects.filter(
                registration=self.registration,
            ).exists(),
        )


class EventAttendanceServiceTests(TestCase):

    def setUp(self):
        self.manager = User.objects.create_user(
            username="attendance_service_manager",
            email="attendance_service_manager@example.com",
            password="TestPassword123!",
        )
        self.attendee = User.objects.create_user(
            username="attendance_service_attendee",
            email="attendance_service_attendee@example.com",
            password="TestPassword123!",
        )
        self.hub = Hub.objects.create(
            name="Attendance Service Hub",
            slug="attendance-service-hub",
            hub_type=Hub.HubType.COMMUNITY,
            created_by=self.manager,
            owner=self.manager,
        )
        HubMembership.objects.create(
            hub=self.hub,
            user=self.manager,
            role=HubMembership.Role.OWNER,
            status=HubMembership.Status.APPROVED,
        )
        now = timezone.now()
        self.event = Event.objects.create(
            organising_hub=self.hub,
            created_by=self.manager,
            title="Attendance Service Event",
            status=Event.Status.PUBLISHED,
            moderation_status=Event.ModerationStatus.APPROVED,
            starts_at=now - timedelta(minutes=30),
            ends_at=now + timedelta(minutes=30),
        )
        self.registration = EventRegistration.objects.create(
            event=self.event,
            user=self.attendee,
            status=EventRegistration.Status.REGISTERED,
        )

    def test_service_records_authenticated_manager_and_method(self):
        attendance = record_event_attendance(
            event_id=self.event.id,
            registration_id=self.registration.id,
            user=self.manager,
        )

        self.assertEqual(attendance.registration, self.registration)
        self.assertEqual(attendance.verified_by, self.manager)
        self.assertEqual(
            attendance.verification_method,
            EventAttendance.VerificationMethod.MANAGER_MANUAL,
        )

    def test_service_rejects_cancelled_registration(self):
        self.registration.status = EventRegistration.Status.CANCELLED
        self.registration.save(update_fields=["status"])

        with self.assertRaises(ValidationError):
            record_event_attendance(
                event_id=self.event.id,
                registration_id=self.registration.id,
                user=self.manager,
            )

    def test_service_reports_duplicate_attendance_as_conflict(self):
        record_event_attendance(
            event_id=self.event.id,
            registration_id=self.registration.id,
            user=self.manager,
        )

        with self.assertRaises(AttendanceConflict):
            record_event_attendance(
                event_id=self.event.id,
                registration_id=self.registration.id,
                user=self.manager,
            )

        self.assertEqual(EventAttendance.objects.count(), 1)


class EventAttendanceAPITests(APITestCase):

    def setUp(self):
        self.now = timezone.now()
        self.owner = self.create_user("attendance_owner")
        self.admin = self.create_user("attendance_admin")
        self.editor = self.create_user("attendance_editor")
        self.member = self.create_user("attendance_member")
        self.pending_manager = self.create_user("attendance_pending")
        self.rejected_manager = self.create_user("attendance_rejected")
        self.creator = self.create_user("attendance_creator")
        self.staff = self.create_user("attendance_staff")
        self.staff.is_staff = True
        self.staff.save(update_fields=["is_staff"])
        self.other_hub_manager = self.create_user("attendance_other_manager")

        self.hub = Hub.objects.create(
            name="Attendance API Hub",
            slug="attendance-api-hub",
            hub_type=Hub.HubType.COMMUNITY,
            created_by=self.owner,
            owner=self.owner,
        )
        self.add_membership(self.owner, HubMembership.Role.OWNER)
        self.add_membership(self.admin, HubMembership.Role.ADMIN)
        self.add_membership(self.editor, HubMembership.Role.EDITOR)
        self.add_membership(self.member, HubMembership.Role.MEMBER)
        self.add_membership(
            self.pending_manager,
            HubMembership.Role.EDITOR,
            HubMembership.Status.PENDING,
        )
        self.add_membership(
            self.rejected_manager,
            HubMembership.Role.ADMIN,
            HubMembership.Status.REJECTED,
        )

        self.other_hub = Hub.objects.create(
            name="Other Attendance Hub",
            slug="other-attendance-hub",
            hub_type=Hub.HubType.COMMUNITY,
            created_by=self.other_hub_manager,
            owner=self.other_hub_manager,
        )
        self.add_membership(
            self.other_hub_manager,
            HubMembership.Role.OWNER,
            hub=self.other_hub,
        )

        self.event = self.create_event()

    def create_user(self, username):
        return User.objects.create_user(
            username=username,
            email=f"{username}@example.com",
            password="TestPassword123!",
            email_verified=True,
        )

    def create_profile(self, user, visibility):
        return Profile.objects.create(
            user=user,
            profile_type=Profile.ProfileType.STUDENT,
            visibility=visibility,
        )

    def add_membership(
        self,
        user,
        role,
        status=HubMembership.Status.APPROVED,
        hub=None,
    ):
        return HubMembership.objects.create(
            hub=hub or self.hub,
            user=user,
            role=role,
            status=status,
        )

    def create_event(self, **overrides):
        values = {
            "organising_hub": self.hub,
            "created_by": self.creator,
            "title": f"Attendance API Event {Event.objects.count() + 1}",
            "status": Event.Status.PUBLISHED,
            "moderation_status": Event.ModerationStatus.APPROVED,
            "starts_at": self.now - timedelta(hours=1),
            "ends_at": self.now + timedelta(hours=1),
        }
        values.update(overrides)
        return Event.objects.create(**values)

    def create_registration(self, event=None, status=EventRegistration.Status.REGISTERED):
        attendee = self.create_user(
            f"attendance_attendee_{EventRegistration.objects.count() + 1}"
        )
        return EventRegistration.objects.create(
            event=event or self.event,
            user=attendee,
            status=status,
        )

    def attendance_url(self, event=None):
        return f"/api/events/manage/{(event or self.event).id}/attendance/"

    def authenticate(self, user):
        self.client.force_authenticate(user=user)

    def post_check_in(self, registration, at=None, event=None, payload=None):
        request_payload = payload or {"registration_id": registration.id}
        with patch(
            "events.services.attendance_service.timezone.now",
            return_value=at or self.now,
        ):
            return self.client.post(
                self.attendance_url(event),
                request_payload,
                format="json",
            )

    def test_approved_owner_admin_and_editor_can_verify_attendance(self):
        for manager in (self.owner, self.admin, self.editor):
            with self.subTest(role=manager.username):
                registration = self.create_registration()
                self.authenticate(manager)

                response = self.post_check_in(registration)

                self.assertEqual(response.status_code, 201)
                self.assertEqual(
                    response.data["registration_id"],
                    registration.id,
                )

    def test_non_managers_and_unapproved_managers_are_denied(self):
        registration = self.create_registration()
        denied_users = (
            self.member,
            self.pending_manager,
            self.rejected_manager,
            self.create_user("attendance_nonmember"),
            self.other_hub_manager,
            self.creator,
            self.staff,
        )

        for user in denied_users:
            with self.subTest(user=user.username):
                self.authenticate(user)
                response = self.post_check_in(registration)
                self.assertEqual(response.status_code, 403)

        self.assertFalse(EventAttendance.objects.exists())

    def test_unauthenticated_user_cannot_access_either_method(self):
        registration = self.create_registration()

        post_response = self.client.post(
            self.attendance_url(),
            {"registration_id": registration.id},
            format="json",
        )
        get_response = self.client.get(self.attendance_url())

        self.assertEqual(post_response.status_code, 401)
        self.assertEqual(get_response.status_code, 401)

    def test_inactive_hub_blocks_attendance_access(self):
        self.hub.is_active = False
        self.hub.save(update_fields=["is_active"])
        registration = self.create_registration()
        self.authenticate(self.owner)

        post_response = self.post_check_in(registration)
        get_response = self.client.get(self.attendance_url())

        self.assertEqual(post_response.status_code, 404)
        self.assertEqual(get_response.status_code, 404)

    def test_unpublished_unapproved_cancelled_and_completed_events_are_rejected(self):
        registration = self.create_registration()
        ineligible_states = (
            {"status": Event.Status.DRAFT},
            {"status": Event.Status.CANCELLED},
            {"status": Event.Status.COMPLETED},
            {"moderation_status": Event.ModerationStatus.PENDING},
            {"moderation_status": Event.ModerationStatus.REJECTED},
        )
        self.authenticate(self.owner)

        for state in ineligible_states:
            with self.subTest(state=state):
                self.event.status = Event.Status.PUBLISHED
                self.event.lifecycle_status = Event.LifecycleStatus.ACTIVE
                self.event.moderation_status = Event.ModerationStatus.APPROVED
                for field, value in state.items():
                    setattr(self.event, field, value)
                if state.get("status") == Event.Status.CANCELLED:
                    self.event.lifecycle_status = Event.LifecycleStatus.CANCELLED
                self.event.save()

                post_response = self.post_check_in(registration)
                get_response = self.client.get(self.attendance_url())

                self.assertEqual(post_response.status_code, 400)
                self.assertEqual(get_response.status_code, 400)

        self.assertFalse(EventAttendance.objects.exists())

    def test_check_in_time_window_is_inclusive_at_both_ends(self):
        self.event.starts_at = self.now
        self.event.ends_at = self.now + timedelta(hours=1)
        self.event.save(update_fields=["starts_at", "ends_at"])
        self.authenticate(self.owner)

        cases = (
            (self.now - timedelta(seconds=1), 400),
            (self.now, 201),
            (self.now + timedelta(minutes=30), 201),
            (self.event.ends_at, 201),
            (self.event.ends_at + timedelta(seconds=1), 400),
        )
        for timestamp, expected_status in cases:
            with self.subTest(timestamp=timestamp):
                registration = self.create_registration()
                response = self.post_check_in(registration, at=timestamp)
                self.assertEqual(response.status_code, expected_status)

        self.assertEqual(EventAttendance.objects.count(), 3)

    def test_missing_event_schedule_is_ineligible_for_check_in(self):
        self.event.ends_at = None
        self.event.save(update_fields=["ends_at"])
        registration = self.create_registration()
        self.authenticate(self.owner)

        response = self.post_check_in(registration)

        self.assertEqual(response.status_code, 400)
        self.assertFalse(EventAttendance.objects.exists())

    def test_cancelled_registration_cannot_be_checked_in(self):
        registration = self.create_registration(
            status=EventRegistration.Status.CANCELLED,
        )
        self.authenticate(self.owner)

        response = self.post_check_in(registration)

        self.assertEqual(response.status_code, 400)
        self.assertFalse(EventAttendance.objects.exists())

    def test_unknown_or_other_event_registration_returns_not_found(self):
        other_event = self.create_event()
        registration = self.create_registration(event=other_event)
        self.authenticate(self.owner)

        foreign_response = self.post_check_in(registration)
        unknown_response = self.post_check_in(
            registration,
            at=self.event.ends_at + timedelta(seconds=1),
            payload={"registration_id": 99999999},
        )

        self.assertEqual(foreign_response.status_code, 404)
        self.assertEqual(unknown_response.status_code, 404)
        self.assertFalse(EventAttendance.objects.exists())

    def test_check_in_records_manager_and_rejects_client_verifier_fields(self):
        registration = self.create_registration()
        self.authenticate(self.owner)
        check_in_time = timezone.now()

        spoofed_response = self.post_check_in(
            registration,
            payload={
                "registration_id": registration.id,
                "verified_by": str(self.creator.id),
                "verified_at": self.now.isoformat(),
            },
        )
        self.assertEqual(spoofed_response.status_code, 400)
        self.assertFalse(EventAttendance.objects.exists())

        response = self.post_check_in(registration, at=check_in_time)

        self.assertEqual(response.status_code, 201)
        attendance = EventAttendance.objects.get(registration=registration)
        self.assertEqual(attendance.verified_by, self.owner)
        self.assertEqual(
            attendance.verification_method,
            EventAttendance.VerificationMethod.MANAGER_MANUAL,
        )
        self.assertEqual(attendance.verified_at, check_in_time)

    def test_duplicate_check_in_returns_conflict_and_keeps_one_record(self):
        registration = self.create_registration()
        self.authenticate(self.owner)

        first = self.post_check_in(registration)
        second = self.post_check_in(
            registration,
            at=self.event.ends_at + timedelta(seconds=1),
        )

        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 409)
        self.assertEqual(EventAttendance.objects.count(), 1)

    def test_existing_attendance_conflicts_after_event_completion_or_cancellation(self):
        self.authenticate(self.owner)

        for event_status in (
            Event.Status.COMPLETED,
            Event.Status.CANCELLED,
        ):
            with self.subTest(event_status=event_status):
                self.event.status = Event.Status.PUBLISHED
                self.event.moderation_status = Event.ModerationStatus.APPROVED
                self.event.save(update_fields=["status", "moderation_status"])
                registration = self.create_registration()

                first = self.post_check_in(registration)
                self.event.status = event_status
                update_fields = ["status"]
                if event_status == Event.Status.CANCELLED:
                    self.event.lifecycle_status = Event.LifecycleStatus.CANCELLED
                    update_fields.append("lifecycle_status")
                self.event.save(update_fields=update_fields)
                duplicate = self.post_check_in(registration)

                self.assertEqual(first.status_code, 201)
                self.assertEqual(duplicate.status_code, 409)

        self.assertEqual(EventAttendance.objects.count(), 2)

    def test_cancellation_and_reregistration_preserve_attendance_and_registration(self):
        self.event.starts_at = self.now + timedelta(hours=1)
        self.event.ends_at = self.now + timedelta(hours=2)
        self.event.save(update_fields=["starts_at", "ends_at"])
        registration = self.create_registration()
        self.authenticate(self.owner)

        check_in = self.post_check_in(
            registration,
            at=self.event.starts_at,
        )
        self.assertEqual(check_in.status_code, 201)

        self.authenticate(registration.user)
        registration_url = (
            f"/api/events/{self.event.id}/registration/"
        )
        cancelled = self.client.delete(registration_url)
        self.assertEqual(cancelled.status_code, 200)
        registration.refresh_from_db()
        self.assertEqual(
            registration.status,
            EventRegistration.Status.CANCELLED,
        )
        self.assertTrue(
            EventAttendance.objects.filter(registration=registration).exists()
        )

        self.authenticate(self.owner)
        duplicate_while_cancelled = self.post_check_in(
            registration,
            at=self.event.starts_at,
        )
        self.assertEqual(duplicate_while_cancelled.status_code, 409)

        self.authenticate(registration.user)
        with patch(
            "events.views.timezone.now",
            return_value=self.event.starts_at - timedelta(seconds=1),
        ):
            reregistered = self.client.post(
                registration_url,
                {},
                format="json",
            )

        self.assertEqual(reregistered.status_code, 200)
        registration.refresh_from_db()
        self.assertEqual(registration.status, EventRegistration.Status.REGISTERED)
        self.assertEqual(
            EventRegistration.objects.filter(
                event=self.event,
                user=registration.user,
            ).count(),
            1,
        )
        self.assertEqual(EventAttendance.objects.count(), 1)

        self.authenticate(self.owner)
        duplicate = self.post_check_in(registration, at=self.event.starts_at)
        self.assertEqual(duplicate.status_code, 409)
        self.assertEqual(EventAttendance.objects.count(), 1)

    def test_roster_is_authorized_paginated_scoped_and_privacy_limited(self):
        unverified = self.create_registration()
        verified = self.create_registration()
        cancelled_verified = self.create_registration()
        cancelled_unverified = self.create_registration()
        other_event = self.create_event()
        self.create_registration(event=other_event)
        self.authenticate(self.owner)

        self.assertEqual(self.post_check_in(verified).status_code, 201)
        self.assertEqual(self.post_check_in(cancelled_verified).status_code, 201)
        cancelled_verified.status = EventRegistration.Status.CANCELLED
        cancelled_verified.save(update_fields=["status"])
        cancelled_unverified.status = EventRegistration.Status.CANCELLED
        cancelled_unverified.save(update_fields=["status"])

        first_page = self.client.get(
            f"{self.attendance_url()}?page_size=2"
        )
        second_page = self.client.get(
            f"{self.attendance_url()}?page_size=2&page=2"
        )

        self.assertEqual(first_page.status_code, 200)
        self.assertEqual(second_page.status_code, 200)
        self.assertEqual(first_page.data["count"], 3)
        self.assertEqual(len(first_page.data["results"]), 2)
        self.assertIsNotNone(first_page.data["next"])
        self.assertEqual(len(second_page.data["results"]), 1)
        self.assertIsNone(second_page.data["next"])

        rows = first_page.data["results"] + second_page.data["results"]
        rows_by_registration = {
            row["registration_id"]: row
            for row in rows
        }
        self.assertEqual(
            set(rows_by_registration),
            {unverified.id, verified.id, cancelled_verified.id},
        )

        unverified_row = rows_by_registration[unverified.id]
        self.assertEqual(unverified_row["registration_status"], "registered")
        self.assertFalse(unverified_row["is_verified"])
        self.assertIsNone(unverified_row["attendance"])

        verified_row = rows_by_registration[verified.id]
        self.assertTrue(verified_row["is_verified"])
        self.assertEqual(
            verified_row["attendance"]["verification_method"],
            EventAttendance.VerificationMethod.MANAGER_MANUAL,
        )
        self.assertEqual(
            set(verified_row["attendee"]),
            {"id", "username"},
        )
        self.assertIsNone(verified_row["attendee"]["id"])
        self.assertIsNone(verified_row["attendee"]["username"])
        self.assertEqual(
            set(verified_row["attendance"]["verified_by"]),
            {"id", "username"},
        )
        self.assertIsNone(verified_row["attendance"]["verified_by"]["id"])
        self.assertIsNone(verified_row["attendance"]["verified_by"]["username"])

        cancelled_row = rows_by_registration[cancelled_verified.id]
        self.assertEqual(
            cancelled_row["registration_status"],
            EventRegistration.Status.CANCELLED,
        )
        self.assertTrue(cancelled_row["is_verified"])

        self.authenticate(self.member)
        denied = self.client.get(self.attendance_url())
        self.assertEqual(denied.status_code, 403)

    def test_public_attendee_identity_is_returned(self):
        registration = self.create_registration()
        self.create_profile(registration.user, Profile.Visibility.PUBLIC)
        self.authenticate(self.owner)

        response = self.post_check_in(registration)
        roster = self.client.get(self.attendance_url())

        self.assertEqual(response.status_code, 201)
        self.assertEqual(
            response.data["attendee"],
            {
                "id": str(registration.user_id),
                "username": registration.user.username,
            },
        )
        self.assertEqual(
            roster.data["results"][0]["attendee"],
            response.data["attendee"],
        )

    def test_private_and_profileless_attendee_identities_are_masked(self):
        private_registration = self.create_registration()
        self.create_profile(
            private_registration.user,
            Profile.Visibility.PRIVATE,
        )
        profileless_registration = self.create_registration()
        self.authenticate(self.owner)

        private_response = self.post_check_in(private_registration)
        profileless_response = self.post_check_in(profileless_registration)
        roster = self.client.get(self.attendance_url())

        masked_identity = {
            "id": None,
            "username": None,
        }
        self.assertEqual(private_response.data["attendee"], masked_identity)
        self.assertEqual(profileless_response.data["attendee"], masked_identity)
        identities = {
            row["registration_id"]: row["attendee"]
            for row in roster.data["results"]
        }
        self.assertEqual(
            identities[private_registration.id],
            masked_identity,
        )
        self.assertEqual(
            identities[profileless_registration.id],
            masked_identity,
        )

    def test_deleted_attendee_is_null_and_username_snapshot_stays_private(self):
        registration = self.create_registration()
        username_snapshot = registration.user_username_snapshot
        self.authenticate(self.owner)
        response = self.post_check_in(registration)
        self.assertEqual(response.status_code, 201)
        attendance = EventAttendance.objects.get(registration=registration)

        registration.user.delete()
        registration.refresh_from_db()
        attendance.refresh_from_db()

        self.assertIsNone(registration.user)
        self.assertEqual(registration.user_username_snapshot, username_snapshot)
        self.assertIn(username_snapshot, str(attendance))

        roster = self.client.get(self.attendance_url())
        self.assertEqual(roster.status_code, 200)
        row = next(
            item for item in roster.data["results"]
            if item["registration_id"] == registration.id
        )
        self.assertIsNone(row["attendee"])
        self.assertNotIn("user_username_snapshot", row)
        self.assertTrue(EventAttendance.objects.filter(pk=attendance.pk).exists())

        from events.serializers import EventAttendanceDetailSerializer

        detail = EventAttendanceDetailSerializer(attendance).data
        self.assertIsNone(detail["attendee"])
        self.assertNotIn("user_username_snapshot", detail)

    def test_verifier_identity_obeys_public_profile_visibility(self):
        public_registration = self.create_registration()
        self.create_profile(self.owner, Profile.Visibility.PUBLIC)
        self.create_profile(
            public_registration.user,
            Profile.Visibility.PUBLIC,
        )
        self.authenticate(self.owner)

        public_response = self.post_check_in(public_registration)
        self.assertEqual(
            public_response.data["verified_by"],
            {
                "id": str(self.owner.id),
                "username": self.owner.username,
            },
        )

        owner_profile = self.owner.profile
        owner_profile.visibility = Profile.Visibility.PRIVATE
        owner_profile.save(update_fields=["visibility"])
        private_registration = self.create_registration()
        self.create_profile(
            private_registration.user,
            Profile.Visibility.PUBLIC,
        )

        private_response = self.post_check_in(private_registration)

        self.assertEqual(
            private_response.data["verified_by"],
            {
                "id": None,
                "username": None,
            },
        )


class EventDiscoveryAPITests(APITestCase):

    def setUp(self):
        self.owner = self.create_user("hub_owner")
        self.editor = self.create_user("hub_editor")
        self.member = self.create_user("hub_member")
        self.non_member = self.create_user("non_member")

        self.staff = self.create_user("byb_staff")
        self.staff.is_staff = True
        self.staff.save(update_fields=["is_staff"])

        self.hub = Hub.objects.create(
            name="Test Event Hub",
            slug="test-event-hub",
            hub_type=Hub.HubType.COMMUNITY,
            created_by=self.owner,
            owner=self.owner,
        )

        self.create_membership(self.owner, HubMembership.Role.OWNER)
        self.create_membership(self.editor, HubMembership.Role.EDITOR)
        self.create_membership(self.member, HubMembership.Role.MEMBER)

        self.starts_at = timezone.now() + timedelta(days=7)
        self.ends_at = self.starts_at + timedelta(hours=3)

    # --------------------------------------------------
    # TEST HELPERS
    # --------------------------------------------------

    def create_user(self, username):
        return User.objects.create_user(
            username=username,
            email=f"{username}@example.com",
            password="TestPassword123!",
            email_verified=True,
        )

    def create_membership(
        self,
        user,
        role,
        status=HubMembership.Status.APPROVED,
    ):
        return HubMembership.objects.create(
            hub=self.hub,
            user=user,
            role=role,
            status=status,
        )

    def authenticate(self, user):
        self.client.force_authenticate(user=user)

    def event_payload(self, **overrides):
        payload = {
            "hub_id": str(self.hub.id),
            "title": "BYB Technical Summit",
            "description": "A technical community event.",
            "category": Event.Category.TECHNICAL,
            "starts_at": self.starts_at.isoformat(),
            "ends_at": self.ends_at.isoformat(),
            "format": Event.Format.OFFLINE,
            "venue_name": "Main Auditorium",
            "venue_address": "Lucknow, Uttar Pradesh",
            "city": "Lucknow",

            # Organiser contact information required for submission.
            "organiser_contact_name": "Rahul Sharma",
            "organiser_designation": "Event Coordinator",
            "organiser_phone": "+919876543210",
            "organiser_whatsapp": "+919876543210",
            "organiser_email": "organiser@example.com",
            "organiser_contact_consent": True,
        }
        payload.update(overrides)
        return payload

    def create_event(self, **overrides):
        defaults = {
            "organising_hub": self.hub,
            "created_by": self.owner,
            "title": "Approved Technical Summit",
            "description": "An approved technical event.",
            "category": Event.Category.TECHNICAL,
            "starts_at": self.starts_at,
            "ends_at": self.ends_at,
            "format": Event.Format.OFFLINE,
            "venue_name": "Main Auditorium",
            "venue_address": "Lucknow",
            "city": "Lucknow",
            "status": Event.Status.PUBLISHED,
            "moderation_status": Event.ModerationStatus.APPROVED,
        }
        defaults.update(overrides)
        if defaults["status"] == Event.Status.CANCELLED:
            defaults["lifecycle_status"] = Event.LifecycleStatus.CANCELLED
        elif defaults["status"] == Event.Status.ARCHIVED:
            defaults["lifecycle_status"] = Event.LifecycleStatus.ARCHIVED
        return Event.objects.create(**defaults)

    # --------------------------------------------------
    # EVENT SUBMISSION TESTS
    # --------------------------------------------------

    def test_owner_can_submit_event_for_moderation(self):
        self.authenticate(self.owner)

        response = self.client.post(
            "/api/events/",
            self.event_payload(),
            format="json",
        )

        self.assertEqual(response.status_code, 201)

        event = Event.objects.get(id=response.data["id"])

        self.assertEqual(event.organising_hub, self.hub)
        self.assertEqual(event.created_by, self.owner)
        self.assertEqual(event.status, Event.Status.DRAFT)
        self.assertEqual(
            event.moderation_status,
            Event.ModerationStatus.PENDING,
        )
        self.assertIsNone(event.reviewed_by)
        self.assertIsNone(event.reviewed_at)

    def test_eligible_user_can_submit_individual_event(self):
        organiser = self.create_user("individual_host")
        organiser.onboarding_completed = True
        organiser.save(update_fields=["onboarding_completed"])
        payload = self.event_payload()
        payload.pop("hub_id")
        payload["organiser_type"] = "individual"

        self.authenticate(organiser)
        response = self.client.post("/api/events/", payload, format="json")

        self.assertEqual(response.status_code, 201, response.data)
        event = Event.objects.get(pk=response.data["id"])
        self.assertIsNone(event.organising_hub_id)
        self.assertEqual(event.organising_user_id, organiser.pk)
        self.assertEqual(event.created_by_id, organiser.pk)
        self.assertEqual(event.moderation_status, Event.ModerationStatus.PENDING)
        self.assertEqual(response.data["organiser_type"], "individual")

    def test_individual_submission_rejects_ineligible_accounts(self):
        cases = (
            ("unverified_host", {"email_verified": False}),
            ("inactive_host", {"is_active": False}),
            ("incomplete_host", {"onboarding_completed": False}),
        )
        for username, changes in cases:
            with self.subTest(username=username):
                organiser = self.create_user(username)
                for field, value in changes.items():
                    setattr(organiser, field, value)
                if "onboarding_completed" not in changes:
                    organiser.onboarding_completed = True
                organiser.save()
                payload = self.event_payload()
                payload.pop("hub_id")
                payload["organiser_type"] = "individual"
                self.authenticate(organiser)
                response = self.client.post("/api/events/", payload, format="json")
                self.assertEqual(response.status_code, 400)

    def test_submission_rejects_missing_or_conflicting_organisers(self):
        organiser = self.create_user("organiser_choice")
        organiser.onboarding_completed = True
        organiser.save(update_fields=["onboarding_completed"])
        self.authenticate(organiser)

        no_organiser = self.event_payload()
        no_organiser.pop("hub_id")
        response = self.client.post("/api/events/", no_organiser, format="json")
        self.assertEqual(response.status_code, 400)

        both = self.event_payload(organiser_type="individual")
        response = self.client.post("/api/events/", both, format="json")
        self.assertEqual(response.status_code, 400)

    def test_individual_submission_cannot_assign_another_organiser(self):
        organiser = self.create_user("self_organiser")
        organiser.onboarding_completed = True
        organiser.save(update_fields=["onboarding_completed"])
        another_user = self.create_user("other_organiser")
        payload = self.event_payload()
        payload.pop("hub_id")
        payload.update({
            "organiser_type": "individual",
            "organising_user": str(another_user.pk),
        })
        self.authenticate(organiser)

        response = self.client.post("/api/events/", payload, format="json")

        self.assertEqual(response.status_code, 201, response.data)
        event = Event.objects.get(pk=response.data["id"])
        self.assertEqual(event.organising_user_id, organiser.pk)
        self.assertNotEqual(event.organising_user_id, another_user.pk)

    def test_individual_submission_requires_authentication(self):
        payload = self.event_payload()
        payload.pop("hub_id")
        payload["organiser_type"] = "individual"
        response = self.client.post("/api/events/", payload, format="json")
        self.assertEqual(response.status_code, 401)

    def test_staff_can_moderate_individual_event(self):
        organiser = self.create_user("individual_for_review")
        event = Event.objects.create(
            organising_hub=None,
            organising_user=organiser,
            created_by=organiser,
            title="Individual review event",
            starts_at=self.starts_at,
            ends_at=self.ends_at,
            venue_name="Hall",
            venue_address="Road",
            city="Lucknow",
        )
        self.authenticate(self.staff)
        queue = self.client.get("/api/events/moderation/")
        self.assertEqual(queue.status_code, 200)
        self.assertIn(str(event.pk), [item["id"] for item in queue.data["results"]])
        response = self.client.post(
            f"/api/events/moderation/{event.pk}/review/",
            {"decision": "approve"},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        event.refresh_from_db()
        self.assertEqual(event.status, Event.Status.PUBLISHED)
        self.assertEqual(event.organising_user_id, organiser.pk)

    def test_individual_event_registration_uses_shared_registration_model(self):
        organiser = self.create_user("individual_registration_owner")
        event = self.create_event(
            organising_hub=None,
            organising_user=organiser,
            created_by=organiser,
        )
        attendee = self.create_user("individual_event_attendee")
        self.authenticate(attendee)
        response = self.client.post(
            f"/api/events/{event.pk}/registration/", {}, format="json",
        )
        self.assertEqual(response.status_code, 201)
        self.assertTrue(EventRegistration.objects.filter(
            event=event, user=attendee, status=EventRegistration.Status.REGISTERED,
        ).exists())

    def test_individual_event_uses_shared_report_history(self):
        organiser = self.create_user("individual_report_owner")
        event = self.create_event(
            organising_hub=None,
            organising_user=organiser,
            created_by=organiser,
        )
        reporter = self.create_user("individual_event_reporter")
        self.authenticate(reporter)

        url = f"/api/events/{event.pk}/reports/"
        response = self.client.post(
            url,
            {"category": EventReport.Category.SAFETY, "explanation": "Please review."},
            format="json",
        )
        self.assertEqual(response.status_code, 201, response.data)
        report = EventReport.objects.get(pk=response.data["id"])
        self.assertEqual(report.event_id, event.pk)
        self.assertTrue(EventReportAction.objects.filter(
            report=report,
            action=EventReportAction.Action.SUBMITTED,
        ).exists())

        duplicate = self.client.post(
            url,
            {"category": EventReport.Category.OTHER},
            format="json",
        )
        self.assertEqual(duplicate.status_code, 409)
        self.assertTrue(Event.objects.filter(pk=event.pk).exists())

    def test_individual_organiser_can_view_attendance_roster(self):
        organiser = self.create_user("individual_attendance_owner")
        now = timezone.now()
        event = self.create_event(
            organising_hub=None,
            organising_user=organiser,
            created_by=organiser,
            starts_at=now - timedelta(minutes=30),
            ends_at=now + timedelta(minutes=30),
        )
        self.authenticate(organiser)
        response = self.client.get(f"/api/events/manage/{event.pk}/attendance/")
        self.assertEqual(response.status_code, 200, response.data)

    def test_individual_organiser_can_cancel_without_deleting_history(self):
        organiser = self.create_user("individual_cancel_owner")
        event = self.create_event(
            organising_hub=None,
            organising_user=organiser,
            created_by=organiser,
        )
        attendee = self.create_user("individual_cancel_attendee")
        registration = EventRegistration.objects.create(event=event, user=attendee)
        self.authenticate(organiser)
        response = self.client.post(
            f"/api/events/manage/{event.pk}/cancel/",
            {"reason": "The organiser needs to reschedule."},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        event.refresh_from_db()
        self.assertEqual(event.status, Event.Status.CANCELLED)
        self.assertEqual(event.lifecycle_status, Event.LifecycleStatus.CANCELLED)
        self.assertTrue(EventRegistration.objects.filter(pk=registration.pk).exists())

    def test_individual_event_owner_can_manage_and_other_user_is_denied(self):
        organiser = self.create_user("individual_manager")
        event = self.create_event(
            organising_hub=None,
            organising_user=organiser,
            created_by=organiser,
            title="Individual managed event",
        )

        self.authenticate(organiser)
        response = self.client.patch(
            f"/api/events/manage/{event.id}/", {"title": "Updated individually"}, format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(str(response.data["organising_user"]), str(organiser.pk))

        self.authenticate(self.non_member)
        denied = self.client.patch(
            f"/api/events/manage/{event.id}/", {"title": "Impersonated"}, format="json",
        )
        self.assertEqual(denied.status_code, 403)

    def test_individual_events_appear_in_owner_management_list(self):
        organiser = self.create_user("individual_list_owner")
        event = Event.objects.create(
            organising_hub=None,
            organising_user=organiser,
            created_by=organiser,
            title="Listed individual event",
        )
        self.authenticate(organiser)
        response = self.client.get("/api/events/manage/mine/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["id"] for item in response.data["results"]], [str(event.pk)])

    def test_submission_notifies_staff_and_other_hub_managers_once(self):
        self.authenticate(self.editor)
        response = self.client.post(
            "/api/events/", self.event_payload(), format="json",
        )
        event = Event.objects.get(pk=response.data["id"])
        self.assertEqual(response.status_code, 201)
        self.assertEqual(Notification.objects.filter(
            recipient=self.owner,
            event=event,
            verb=Notification.Verb.EVENT_SUBMITTED,
        ).count(), 1)
        self.assertEqual(Notification.objects.filter(
            recipient=self.staff,
            event=event,
            verb=Notification.Verb.EVENT_SUBMITTED,
        ).count(), 1)

    def test_moderation_notifies_submitter_and_hub_managers(self):
        event = Event.objects.create(
            organising_hub=self.hub,
            created_by=self.editor,
            title="Moderated Event",
            category=Event.Category.TECHNICAL,
            starts_at=self.starts_at,
            ends_at=self.ends_at,
            format=Event.Format.OFFLINE,
            venue_name="Hall",
            venue_address="Road",
            city="Lucknow",
            status=Event.Status.DRAFT,
            moderation_status=Event.ModerationStatus.PENDING,
        )
        self.authenticate(self.staff)
        response = self.client.post(
            f"/api/events/moderation/{event.id}/review/",
            {"decision": "approve"}, format="json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(Notification.objects.filter(
            recipient=self.editor,
            event=event,
            verb=Notification.Verb.EVENT_APPROVED,
        ).count(), 1)
        self.assertEqual(Notification.objects.filter(
            recipient=self.owner,
            event=event,
            verb=Notification.Verb.EVENT_APPROVED,
        ).count(), 1)

    def test_event_notifications_do_not_expose_inaccessible_pending_event(self):
        event = Event.objects.create(
            organising_hub=self.hub,
            created_by=self.owner,
            title="Private Pending Event",
            category=Event.Category.TECHNICAL,
            starts_at=self.starts_at,
            ends_at=self.ends_at,
            format=Event.Format.OFFLINE,
            venue_name="Hall",
            venue_address="Road",
            city="Lucknow",
            status=Event.Status.DRAFT,
            moderation_status=Event.ModerationStatus.PENDING,
        )
        Notification.objects.create(
            recipient=self.non_member,
            actor=self.staff,
            verb=Notification.Verb.EVENT_SUBMITTED,
            event=event,
            hub=self.hub,
        )
        self.authenticate(self.non_member)
        response = self.client.get("/api/accounts/notifications/")
        item = response.data["results"][0]
        self.assertIsNone(item["event_id"])
        self.assertIsNone(item["event_title"])

    def test_editor_can_submit_event(self):
        self.authenticate(self.editor)

        response = self.client.post(
            "/api/events/",
            self.event_payload(),
            format="json",
        )

        self.assertEqual(response.status_code, 201)

    def test_member_cannot_submit_event(self):
        self.authenticate(self.member)

        response = self.client.post(
            "/api/events/",
            self.event_payload(),
            format="json",
        )

        self.assertEqual(response.status_code, 403)

    def test_non_member_cannot_submit_event(self):
        self.authenticate(self.non_member)

        response = self.client.post(
            "/api/events/",
            self.event_payload(),
            format="json",
        )

        self.assertEqual(response.status_code, 403)

    def test_pending_editor_cannot_submit_event(self):
        pending_editor = self.create_user("pending_editor")

        self.create_membership(
            pending_editor,
            HubMembership.Role.EDITOR,
            status=HubMembership.Status.PENDING,
        )

        self.authenticate(pending_editor)

        response = self.client.post(
            "/api/events/",
            self.event_payload(),
            format="json",
        )

        self.assertEqual(response.status_code, 403)

    def test_inactive_hub_cannot_accept_event_submission(self):
        self.hub.is_active = False
        self.hub.save()

        self.authenticate(self.owner)

        response = self.client.post(
            "/api/events/",
            self.event_payload(),
            format="json",
        )

        self.assertEqual(response.status_code, 400)

    def test_verified_hub_event_still_requires_moderation(self):
        self.hub.is_verified = True
        self.hub.save()

        self.authenticate(self.owner)

        response = self.client.post(
            "/api/events/",
            self.event_payload(),
            format="json",
        )

        self.assertEqual(response.status_code, 201)

        event = Event.objects.get(id=response.data["id"])

        self.assertEqual(
            event.moderation_status,
            Event.ModerationStatus.PENDING,
        )
        self.assertEqual(event.status, Event.Status.DRAFT)

    def test_hub_manager_cannot_review_an_event(self):
        event = self.create_event(
            status=Event.Status.DRAFT,
            moderation_status=Event.ModerationStatus.PENDING,
        )
        self.authenticate(self.owner)

        response = self.client.post(
            f"/api/events/moderation/{event.id}/review/",
            {"decision": "approve"},
            format="json",
        )

        self.assertEqual(response.status_code, 403)
        event.refresh_from_db()
        self.assertEqual(event.moderation_status, Event.ModerationStatus.PENDING)
        self.assertFalse(EventModerationReview.objects.filter(event=event).exists())

    def test_client_cannot_override_moderation_fields(self):
        self.authenticate(self.owner)

        payload = self.event_payload()
        payload["status"] = Event.Status.PUBLISHED
        payload["moderation_status"] = Event.ModerationStatus.APPROVED

        response = self.client.post(
            "/api/events/",
            payload,
            format="json",
        )

        self.assertEqual(response.status_code, 201)

        event = Event.objects.get(id=response.data["id"])

        self.assertEqual(event.status, Event.Status.DRAFT)
        self.assertEqual(
            event.moderation_status,
            Event.ModerationStatus.PENDING,
        )

    # --------------------------------------------------
    # EVENT FORMAT VALIDATION TESTS
    # --------------------------------------------------

    def test_offline_event_requires_physical_venue(self):
        self.authenticate(self.owner)

        payload = self.event_payload(
            venue_name="",
            venue_address="",
            city="",
        )

        response = self.client.post(
            "/api/events/",
            payload,
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("venue_name", response.data)
        self.assertIn("venue_address", response.data)
        self.assertIn("city", response.data)

    def test_online_event_requires_join_url(self):
        self.authenticate(self.owner)

        payload = self.event_payload(
            format=Event.Format.ONLINE,
            venue_name="",
            venue_address="",
            city="",
        )

        response = self.client.post(
            "/api/events/",
            payload,
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("online_join_url", response.data)

    def test_online_event_can_be_submitted(self):
        self.authenticate(self.owner)

        payload = self.event_payload(
            format=Event.Format.ONLINE,
            venue_name="",
            venue_address="",
            city="",
            online_join_url="https://example.com/meeting",
            online_access_instructions="Join using the meeting link.",
        )

        response = self.client.post(
            "/api/events/",
            payload,
            format="json",
        )

        self.assertEqual(response.status_code, 201)

    def test_hybrid_event_requires_physical_venue_and_join_url(self):
        self.authenticate(self.owner)

        payload = self.event_payload(
            format=Event.Format.HYBRID,
            online_join_url="",
        )

        response = self.client.post(
            "/api/events/",
            payload,
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("online_join_url", response.data)

    def test_event_end_must_be_after_start(self):
        self.authenticate(self.owner)

        payload = self.event_payload(
            ends_at=(self.starts_at - timedelta(hours=1)).isoformat(),
        )

        response = self.client.post(
            "/api/events/",
            payload,
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("ends_at", response.data)

    def test_new_event_start_must_be_in_the_future(self):
        self.authenticate(self.owner)
        response = self.client.post(
            "/api/events/",
            self.event_payload(starts_at=(timezone.now() - timedelta(minutes=1)).isoformat()),
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("starts_at", response.data)

    # --------------------------------------------------
    # PUBLIC EVENT DISCOVERY TESTS
    # --------------------------------------------------

    def test_discovery_returns_only_approved_published_events(self):
        self.create_event(title="Approved Event")

        self.create_event(
            title="Pending Event",
            status=Event.Status.DRAFT,
            moderation_status=Event.ModerationStatus.PENDING,
        )

        self.create_event(
            title="Rejected Event",
            status=Event.Status.DRAFT,
            moderation_status=Event.ModerationStatus.REJECTED,
        )

        self.create_event(
            title="Unapproved Published Event",
            status=Event.Status.PUBLISHED,
            moderation_status=Event.ModerationStatus.PENDING,
        )

        self.authenticate(self.non_member)

        response = self.client.get("/api/events/")

        self.assertEqual(response.status_code, 200)

        results = response.data["results"]
        titles = [event["title"] for event in results]

        self.assertEqual(titles, ["Approved Event"])
        self.assertEqual(response.data["count"], 1)

    def test_discovery_excludes_events_from_inactive_hubs(self):
        inactive_hub = Hub.objects.create(
            name="Inactive Hub",
            slug="inactive-event-hub",
            hub_type=Hub.HubType.COMMUNITY,
            created_by=self.owner,
            owner=self.owner,
            is_active=False,
        )

        self.create_event(title="Active Hub Event")

        self.create_event(
            title="Inactive Hub Event",
            organising_hub=inactive_hub,
        )

        self.authenticate(self.non_member)

        response = self.client.get("/api/events/")

        self.assertEqual(response.status_code, 200)

        results = response.data["results"]
        titles = [event["title"] for event in results]

        self.assertEqual(titles, ["Active Hub Event"])
        self.assertEqual(response.data["count"], 1)

    def test_discovery_response_uses_default_page_size(self):
        for index in range(13):
            self.create_event(title=f"Paginated Event {index}")

        self.authenticate(self.non_member)

        response = self.client.get("/api/events/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 13)
        self.assertEqual(len(response.data["results"]), 12)
        self.assertIsNotNone(response.data["next"])
        self.assertIsNone(response.data["previous"])

    def test_discovery_supports_custom_page_size(self):
        for index in range(3):
            self.create_event(title=f"Custom Size Event {index}")

        self.authenticate(self.non_member)

        first_page = self.client.get("/api/events/?page_size=2")
        self.assertEqual(first_page.status_code, 200)
        self.assertEqual(first_page.data["count"], 3)
        self.assertEqual(len(first_page.data["results"]), 2)
        self.assertIsNotNone(first_page.data["next"])
        self.assertIsNone(first_page.data["previous"])

        second_page = self.client.get("/api/events/?page_size=2&page=2")
        self.assertEqual(second_page.status_code, 200)
        self.assertEqual(second_page.data["count"], 3)
        self.assertEqual(len(second_page.data["results"]), 1)
        self.assertIsNone(second_page.data["next"])
        self.assertIsNotNone(second_page.data["previous"])

    def test_discovery_enforces_maximum_page_size(self):
        for index in range(51):
            self.create_event(title=f"Large Page Event {index}")

        self.authenticate(self.non_member)

        response = self.client.get("/api/events/?page_size=100")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 51)
        self.assertEqual(len(response.data["results"]), 50)

    def test_discovery_filters_still_apply_with_pagination(self):
        self.create_event(
            title="Cultural Event",
            category=Event.Category.CULTURAL,
            city="Delhi",
        )
        self.create_event(
            title="Technical Event",
            category=Event.Category.TECHNICAL,
            city="Lucknow",
        )
        self.create_event(
            title="Another Technical Event",
            category=Event.Category.TECHNICAL,
            city="Lucknow",
        )

        self.authenticate(self.non_member)

        response = self.client.get(
            "/api/events/?category=technical&city=Lucknow&page_size=1"
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 2)
        self.assertEqual(len(response.data["results"]), 1)
        self.assertIsNotNone(response.data["next"])

    def test_discovery_filters_by_inclusive_date_range_and_searches_college(self):
        selected_date = timezone.localtime(self.starts_at).date()
        self.create_event(
            title="Selected Date Event",
            starts_at=self.starts_at,
            ends_at=self.ends_at,
        )
        self.create_event(
            title="Previous Date Event",
            starts_at=self.starts_at - timedelta(days=1),
            ends_at=self.ends_at - timedelta(days=1),
        )
        self.create_event(
            title="Following Date Event",
            starts_at=self.starts_at + timedelta(days=1),
            ends_at=self.ends_at + timedelta(days=1),
        )

        self.authenticate(self.non_member)
        date_response = self.client.get(
            "/api/events/",
            {
                "date_from": selected_date.isoformat(),
                "date_to": selected_date.isoformat(),
            },
        )

        self.assertEqual(date_response.status_code, 200)
        self.assertEqual(
            [event["title"] for event in date_response.data["results"]],
            ["Selected Date Event"],
        )

        self.hub.college_or_parent_organisation = "North Campus University"
        self.hub.save(update_fields=["college_or_parent_organisation"])
        college_response = self.client.get(
            "/api/events/?search=North%20Campus"
        )

        self.assertEqual(college_response.status_code, 200)
        self.assertEqual(
            [event["title"] for event in college_response.data["results"]],
            [
                "Previous Date Event",
                "Selected Date Event",
                "Following Date Event",
            ],
        )

    def test_discovery_rejects_invalid_or_reversed_date_ranges(self):
        self.authenticate(self.non_member)

        for query in (
            "?date_from=not-a-date",
            "?date_from=2027-01-02&date_to=2027-01-01",
        ):
            with self.subTest(query=query):
                response = self.client.get(f"/api/events/{query}")
                self.assertEqual(response.status_code, 400)

    def test_event_choices_returns_plain_list(self):
        event = self.create_event(created_by=self.owner)

        self.authenticate(self.owner)

        response = self.client.get("/api/events/choices/")

        self.assertEqual(response.status_code, 200)
        self.assertIsInstance(response.data, list)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]["id"], str(event.id))

    def test_online_join_details_are_hidden_until_registration(self):
        event = self.create_event(
            format=Event.Format.ONLINE,
            venue_name="",
            venue_address="",
            city="",
            online_join_url="https://example.com/meeting",
            online_access_instructions="Join at the scheduled time.",
        )

        self.authenticate(self.non_member)

        response = self.client.get(f"/api/events/{event.id}/")

        self.assertEqual(response.status_code, 200)
        self.assertNotIn("online_join_url", response.data)
        self.assertNotIn("online_access_instructions", response.data)
        self.client.post(f"/api/events/{event.id}/registration/", {}, format="json")
        response = self.client.get(f"/api/events/{event.id}/")
        self.assertEqual(
            response.data["online_join_url"],
            "https://example.com/meeting",
        )
        self.assertEqual(
            response.data["online_access_instructions"],
            "Join at the scheduled time.",
        )

    def test_online_join_details_are_available_to_event_hub_manager(self):
        event = self.create_event(
            format=Event.Format.ONLINE,
            venue_name="", venue_address="", city="",
            online_join_url="https://example.com/private",
            online_access_instructions="Participants only.",
        )
        self.authenticate(self.owner)
        response = self.client.get(f"/api/events/{event.id}/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["online_join_url"], "https://example.com/private")

    def test_pending_event_cannot_be_retrieved_publicly(self):
        event = self.create_event(
            title="Pending Event",
            status=Event.Status.DRAFT,
            moderation_status=Event.ModerationStatus.PENDING,
        )

        self.authenticate(self.non_member)

        response = self.client.get(f"/api/events/{event.id}/")

        self.assertEqual(response.status_code, 404)

    def test_approved_event_can_be_retrieved_by_authenticated_user(self):
        event = self.create_event()
        self.authenticate(self.non_member)

        response = self.client.get(f"/api/events/{event.id}/")

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["id"], str(event.id))

    def test_upcoming_discovery_filters_to_public_events_for_one_hub(self):
        upcoming = self.create_event(title="Upcoming approved")
        self.create_event(
            title="Past published",
            starts_at=timezone.now() - timedelta(days=1),
            ends_at=timezone.now() - timedelta(hours=20),
        )
        self.create_event(
            title="Pending upcoming", status=Event.Status.DRAFT,
            moderation_status=Event.ModerationStatus.PENDING,
        )
        other_hub = Hub.objects.create(
            name="Other events hub", slug="other-events-hub",
            hub_type=Hub.HubType.COMMUNITY, created_by=self.owner,
            owner=self.owner,
        )
        self.create_event(title="Other Hub upcoming", organising_hub=other_hub)

        self.authenticate(self.non_member)
        response = self.client.get(
            f"/api/events/?upcoming=true&hub_id={self.hub.id}"
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["id"], str(upcoming.id))
        self.assertFalse(response.data["results"][0]["is_registered"])

    def test_event_registration_is_idempotent_and_can_be_cancelled(self):
        event = self.create_event()
        self.authenticate(self.non_member)
        url = f"/api/events/{event.id}/registration/"

        first = self.client.post(url, {}, format="json")
        second = self.client.post(url, {}, format="json")
        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(EventRegistration.objects.filter(event=event).count(), 1)
        self.assertTrue(second.data["is_registered"])

        cancelled = self.client.delete(url)
        self.assertEqual(cancelled.status_code, 200)
        self.assertFalse(cancelled.data["is_registered"])
        registration = EventRegistration.objects.get(event=event)
        self.assertEqual(registration.status, EventRegistration.Status.CANCELLED)

    def test_event_registration_requires_authentication(self):
        event = self.create_event()
        response = self.client.post(
            f"/api/events/{event.id}/registration/", {}, format="json",
        )
        self.assertEqual(response.status_code, 401)
        self.assertFalse(EventRegistration.objects.filter(event=event).exists())

    def test_cancelled_and_completed_events_cannot_be_registered_for(self):
        cancelled = self.create_event(status=Event.Status.CANCELLED)
        completed = self.create_event(status=Event.Status.COMPLETED)
        self.authenticate(self.non_member)
        for event in (cancelled, completed):
            response = self.client.post(
                f"/api/events/{event.id}/registration/", {}, format="json",
            )
            self.assertEqual(response.status_code, 404)
        self.assertFalse(EventRegistration.objects.exists())

    def test_cancelled_registration_loses_private_online_access(self):
        event = self.create_event(
            format=Event.Format.ONLINE,
            venue_name="", venue_address="", city="",
            online_join_url="https://example.com/private",
            online_access_instructions="Participants only.",
        )
        self.authenticate(self.non_member)
        self.client.post(f"/api/events/{event.id}/registration/", {}, format="json")
        self.client.delete(f"/api/events/{event.id}/registration/")
        response = self.client.get(f"/api/events/{event.id}/")
        self.assertNotIn("online_join_url", response.data)
        self.assertNotIn("online_access_instructions", response.data)

    def test_inactive_hub_event_is_not_publicly_visible(self):
        event = self.create_event()
        self.hub.is_active = False
        self.hub.save(update_fields=["is_active"])
        self.authenticate(self.non_member)

        response = self.client.get(f"/api/events/{event.id}/")

        self.assertEqual(response.status_code, 404)

    # --------------------------------------------------
    # STAFF MODERATION TESTS
    # --------------------------------------------------

    def test_staff_can_view_pending_moderation_queue(self):
        pending_event = self.create_event(
            title="Pending Review Event",
            status=Event.Status.DRAFT,
            moderation_status=Event.ModerationStatus.PENDING,
        )

        self.create_event(title="Already Approved Event")

        self.authenticate(self.staff)

        response = self.client.get("/api/events/moderation/")

        self.assertEqual(response.status_code, 200)

        results = response.data["results"]
        event_ids = [item["id"] for item in results]

        self.assertEqual(len(event_ids), 1)
        self.assertEqual(event_ids[0], str(pending_event.id))
        self.assertEqual(response.data["count"], 1)
        self.assertIsNone(response.data["next"])
        self.assertIsNone(response.data["previous"])

    def test_non_staff_cannot_access_moderation_queue(self):
        self.authenticate(self.owner)

        response = self.client.get("/api/events/moderation/")

        self.assertEqual(response.status_code, 403)

    def test_staff_can_approve_pending_event(self):
        event = self.create_event(
            title="Event Awaiting Approval",
            status=Event.Status.DRAFT,
            moderation_status=Event.ModerationStatus.PENDING,
        )

        self.authenticate(self.staff)

        response = self.client.post(
            f"/api/events/moderation/{event.id}/review/",
            {
                "decision": "approve",
                "review_notes": "Event details verified.",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200)

        event.refresh_from_db()

        self.assertEqual(
            event.moderation_status,
            Event.ModerationStatus.APPROVED,
        )
        self.assertEqual(event.status, Event.Status.PUBLISHED)
        self.assertEqual(event.reviewed_by, self.staff)
        self.assertIsNotNone(event.reviewed_at)
        self.assertEqual(
            event.review_notes,
            "Event details verified.",
        )
        review = EventModerationReview.objects.get(event=event)
        self.assertEqual(review.reviewer, self.staff)
        self.assertEqual(review.decision, EventModerationReview.Decision.APPROVED)
        self.assertEqual(review.review_notes, "Event details verified.")

    def test_staff_can_reject_pending_event(self):
        event = self.create_event(
            title="Event Awaiting Rejection",
            status=Event.Status.DRAFT,
            moderation_status=Event.ModerationStatus.PENDING,
        )

        self.authenticate(self.staff)

        response = self.client.post(
            f"/api/events/moderation/{event.id}/review/",
            {
                "decision": "reject",
                "review_category": Event.RejectionCategory.INCOMPLETE,
                "review_notes": "Insufficient event information.",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200)

        event.refresh_from_db()

        self.assertEqual(
            event.moderation_status,
            Event.ModerationStatus.REJECTED,
        )
        self.assertEqual(event.status, Event.Status.DRAFT)
        self.assertEqual(event.reviewed_by, self.staff)
        self.assertIsNotNone(event.reviewed_at)
        self.assertEqual(
            event.review_notes,
            "Insufficient event information.",
        )
        self.assertEqual(event.review_category, Event.RejectionCategory.INCOMPLETE)
        self.assertTrue(
            EventModerationReview.objects.filter(
                event=event,
                reviewer=self.staff,
                decision=EventModerationReview.Decision.REJECTED,
                review_category=Event.RejectionCategory.INCOMPLETE,
                review_notes="Insufficient event information.",
            ).exists()
        )

    def test_terminal_events_cannot_be_approved_or_rejected(self):
        terminal_statuses = [
            Event.Status.CANCELLED,
            Event.Status.COMPLETED,
            Event.Status.ARCHIVED,
        ]

        decisions = ["approve", "reject"]

        self.authenticate(self.staff)

        for status in terminal_statuses:
            for decision in decisions:
                with self.subTest(status=status, decision=decision):
                    event = self.create_event(
                        title=f"{status.title()} Event",
                        status=status,
                        moderation_status=Event.ModerationStatus.PENDING,
                    )

                    payload = {"decision": decision}

                    if decision == "reject":
                        payload.update({
                            "review_category": Event.RejectionCategory.INCOMPLETE,
                            "review_notes": (
                                "Event cannot be rejected through this workflow."
                            ),
                        })

                    response = self.client.post(
                        f"/api/events/moderation/{event.id}/review/",
                        payload,
                        format="json",
                    )

                    self.assertEqual(response.status_code, 400)

                    event.refresh_from_db()

                    self.assertEqual(event.status, status)
                    self.assertEqual(
                        event.moderation_status,
                        Event.ModerationStatus.PENDING,
                    )
                    self.assertEqual(
                        EventModerationReview.objects.filter(
                            event=event
                        ).count(),
                        0,
                    )

    def test_rejection_requires_review_reason(self):
        event = self.create_event(
            status=Event.Status.DRAFT,
            moderation_status=Event.ModerationStatus.PENDING,
        )

        self.authenticate(self.staff)

        response = self.client.post(
            f"/api/events/moderation/{event.id}/review/",
            {
                "decision": "reject",
                "review_notes": "",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 400)

        event.refresh_from_db()

        self.assertEqual(
            event.moderation_status,
            Event.ModerationStatus.PENDING,
        )

    def test_rejection_requires_category_and_explanatory_comment(self):
        event = self.create_event(
            status=Event.Status.DRAFT,
            moderation_status=Event.ModerationStatus.PENDING,
        )
        self.authenticate(self.staff)
        response = self.client.post(
            f"/api/events/moderation/{event.id}/review/",
            {"decision": "reject", "review_category": Event.RejectionCategory.DUPLICATE},
            format="json",
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn("review_notes", response.data)
        self.assertEqual(event.moderation_history.count(), 0)

    def test_moderation_queue_can_filter_by_hub_and_submission_date(self):
        pending = self.create_event(
            status=Event.Status.DRAFT,
            moderation_status=Event.ModerationStatus.PENDING,
        )
        self.authenticate(self.staff)
        response = self.client.get(
            f"/api/events/moderation/?hub={self.hub.name}&submitted_after={(timezone.now() - timedelta(days=1)).date()}"
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(response.data["results"][0]["id"], str(pending.id))

    def test_non_staff_cannot_review_event(self):
        event = self.create_event(
            status=Event.Status.DRAFT,
            moderation_status=Event.ModerationStatus.PENDING,
        )

        self.authenticate(self.owner)

        response = self.client.post(
            f"/api/events/moderation/{event.id}/review/",
            {
                "decision": "approve",
            },
            format="json",
        )

        self.assertEqual(response.status_code, 403)

        event.refresh_from_db()

        self.assertEqual(
            event.moderation_status,
            Event.ModerationStatus.PENDING,
        )

    def test_already_reviewed_event_cannot_be_reviewed_again(self):
        event = self.create_event(
            status=Event.Status.DRAFT,
            moderation_status=Event.ModerationStatus.PENDING,
        )

        self.authenticate(self.staff)

        first_response = self.client.post(
            f"/api/events/moderation/{event.id}/review/",
            {
                "decision": "approve",
            },
            format="json",
        )

        self.assertEqual(first_response.status_code, 200)

        second_response = self.client.post(
            f"/api/events/moderation/{event.id}/review/",
            {
                "decision": "reject",
                "review_category": Event.RejectionCategory.INCOMPLETE,
                "review_notes": "Trying to reverse the decision.",
            },
            format="json",
        )

        self.assertEqual(second_response.status_code, 400)

        event.refresh_from_db()

        self.assertEqual(
            event.moderation_status,
            Event.ModerationStatus.APPROVED,
        )
        self.assertEqual(event.status, Event.Status.PUBLISHED)

    # --------------------------------------------------
    # HUB EVENT MANAGEMENT TESTS
    # --------------------------------------------------

    def test_owner_can_view_all_hub_events(self):
        self.create_event(
            title="Pending Event",
            status=Event.Status.DRAFT,
            moderation_status=Event.ModerationStatus.PENDING,
        )

        self.create_event(
            title="Rejected Event",
            status=Event.Status.DRAFT,
            moderation_status=Event.ModerationStatus.REJECTED,
            reviewed_by=self.staff,
            reviewed_at=timezone.now(),
            review_notes="Needs changes",
        )
        rejected_event = Event.objects.get(title="Rejected Event")
        EventModerationReview.objects.create(
            event=rejected_event,
            reviewer=self.staff,
            decision=EventModerationReview.Decision.REJECTED,
            review_notes="Needs changes",
        )

        self.create_event(title="Published Event")

        self.authenticate(self.owner)

        response = self.client.get(
            f"/api/events/hubs/{self.hub.id}/"
        )

        self.assertEqual(response.status_code, 200)

        results = response.data["results"]

        self.assertEqual(response.data["count"], 3)
        self.assertEqual(len(results), 3)

        rejected_event = next(
            event for event in results
            if event["title"] == "Rejected Event"
        )

        self.assertEqual(
            rejected_event["review_notes"],
            "Needs changes",
        )
        self.assertEqual(len(rejected_event["moderation_history"]), 1)
        self.assertEqual(
            rejected_event["moderation_history"][0]["reviewer_username"],
            self.staff.username,
        )

    def test_hub_event_management_supports_page_size(self):
        for index in range(3):
            self.create_event(title=f"Hub Event {index}")

        self.authenticate(self.owner)

        first_page = self.client.get(
            f"/api/events/hubs/{self.hub.id}/?page_size=2"
        )

        self.assertEqual(first_page.status_code, 200)
        self.assertEqual(first_page.data["count"], 3)
        self.assertEqual(len(first_page.data["results"]), 2)
        self.assertIsNotNone(first_page.data["next"])
        self.assertIsNone(first_page.data["previous"])

        second_page = self.client.get(
            f"/api/events/hubs/{self.hub.id}/?page_size=2&page=2"
        )

        self.assertEqual(second_page.status_code, 200)
        self.assertEqual(second_page.data["count"], 3)
        self.assertEqual(len(second_page.data["results"]), 1)
        self.assertIsNone(second_page.data["next"])
        self.assertIsNotNone(second_page.data["previous"])

    def test_editor_can_manage_event_created_by_another_hub_member(self):
        event = self.create_event(
            created_by=self.owner,
            title="Original Event",
        )

        self.authenticate(self.editor)

        response = self.client.patch(
            f"/api/events/manage/{event.id}/",
            {"title": "Updated Event"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["title"], "Updated Event")

    def test_member_cannot_view_hub_event_management(self):
        self.authenticate(self.member)

        response = self.client.get(
            f"/api/events/hubs/{self.hub.id}/"
        )

        self.assertEqual(response.status_code, 403)

    def test_non_member_cannot_view_hub_event_management(self):
        self.authenticate(self.non_member)

        response = self.client.get(
            f"/api/events/hubs/{self.hub.id}/"
        )

        self.assertEqual(response.status_code, 403)

    def test_manager_cannot_access_another_hubs_events(self):
        another_hub = Hub.objects.create(
            name="Another Hub",
            slug="another-hub",
            description="Another test hub",
            created_by=self.non_member,
            owner=self.non_member,
        )

        event = self.create_event(
            organising_hub=another_hub,
            title="Another Hub Event",
        )

        self.authenticate(self.owner)

        response = self.client.get(
            f"/api/events/manage/{event.id}/"
        )

        self.assertEqual(response.status_code, 403)

    # --------------------------------------------------
    # EVENT MODIFICATION AND MODERATION RESET TESTS
    # --------------------------------------------------

    def test_editing_approved_event_resets_moderation(self):
        event = self.create_event(
            status=Event.Status.PUBLISHED,
            moderation_status=Event.ModerationStatus.APPROVED,
            reviewed_by=self.staff,
            reviewed_at=timezone.now(),
            review_notes="Approved",
        )
        EventModerationReview.objects.create(
            event=event,
            reviewer=self.staff,
            decision=EventModerationReview.Decision.APPROVED,
            review_notes="Approved",
        )

        self.authenticate(self.owner)

        response = self.client.patch(
            f"/api/events/manage/{event.id}/",
            {"title": "Updated Approved Event"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)

        event.refresh_from_db()

        self.assertEqual(event.status, Event.Status.DRAFT)
        self.assertEqual(
            event.moderation_status,
            Event.ModerationStatus.PENDING,
        )
        self.assertEqual(event.reviewed_by, self.staff)
        self.assertIsNotNone(event.reviewed_at)
        self.assertEqual(event.review_notes, "Approved")
        self.assertEqual(event.moderation_history.count(), 1)
        self.assertTrue(Notification.objects.filter(
            recipient=self.editor,
            event=event,
            verb=Notification.Verb.EVENT_UPDATED,
        ).exists())

    def test_editing_rejected_event_resubmits_for_moderation(self):
        event = self.create_event(
            status=Event.Status.DRAFT,
            moderation_status=Event.ModerationStatus.REJECTED,
            reviewed_by=self.staff,
            reviewed_at=timezone.now(),
            review_notes="Please correct the event details.",
        )
        EventModerationReview.objects.create(
            event=event,
            reviewer=self.staff,
            decision=EventModerationReview.Decision.REJECTED,
            review_notes="Please correct the event details.",
        )

        self.authenticate(self.owner)

        response = self.client.patch(
            f"/api/events/manage/{event.id}/",
            {"description": "Updated description"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)

        event.refresh_from_db()

        self.assertEqual(event.status, Event.Status.DRAFT)
        self.assertEqual(
            event.moderation_status,
            Event.ModerationStatus.PENDING,
        )
        self.assertEqual(event.reviewed_by, self.staff)
        self.assertIsNotNone(event.reviewed_at)
        self.assertEqual(event.review_notes, "Please correct the event details.")
        self.assertEqual(event.moderation_history.count(), 1)

    def test_edit_then_reapprove_keeps_both_moderation_decisions(self):
        event = self.create_event(
            status=Event.Status.PUBLISHED,
            moderation_status=Event.ModerationStatus.APPROVED,
            reviewed_by=self.staff,
            reviewed_at=timezone.now(),
            review_notes="First approval",
        )
        EventModerationReview.objects.create(
            event=event,
            reviewer=self.staff,
            decision=EventModerationReview.Decision.APPROVED,
            review_notes="First approval",
        )

        self.authenticate(self.owner)
        update_response = self.client.patch(
            f"/api/events/manage/{event.id}/",
            {"title": "Revised event"},
            format="json",
        )
        self.assertEqual(update_response.status_code, 200)
        self.assertEqual(update_response.data["moderation_status"], "pending")
        self.assertEqual(len(update_response.data["moderation_history"]), 1)

        self.authenticate(self.staff)
        review_response = self.client.post(
            f"/api/events/moderation/{event.id}/review/",
            {"decision": "approve", "review_notes": "Updated details checked."},
            format="json",
        )
        self.assertEqual(review_response.status_code, 200)
        event.refresh_from_db()
        self.assertEqual(event.moderation_status, Event.ModerationStatus.APPROVED)
        self.assertEqual(event.moderation_history.count(), 2)

    def test_hub_manager_cannot_publish_event_through_update_api(self):
        event = self.create_event(
            status=Event.Status.DRAFT,
            moderation_status=Event.ModerationStatus.PENDING,
        )
        self.authenticate(self.owner)

        response = self.client.patch(
            f"/api/events/manage/{event.id}/",
            {
                "title": "Attempt to bypass moderation",
                "status": Event.Status.PUBLISHED,
                "moderation_status": Event.ModerationStatus.APPROVED,
            },
            format="json",
        )

        self.assertEqual(response.status_code, 200)
        event.refresh_from_db()
        self.assertEqual(event.status, Event.Status.DRAFT)
        self.assertEqual(event.moderation_status, Event.ModerationStatus.PENDING)

    def test_editing_pending_event_keeps_it_pending(self):
        event = self.create_event(
            status=Event.Status.DRAFT,
            moderation_status=Event.ModerationStatus.PENDING,
        )

        self.authenticate(self.owner)

        response = self.client.patch(
            f"/api/events/manage/{event.id}/",
            {"title": "Updated Pending Event"},
            format="json",
        )

        self.assertEqual(response.status_code, 200)

        event.refresh_from_db()

        self.assertEqual(event.status, Event.Status.DRAFT)
        self.assertEqual(
            event.moderation_status,
            Event.ModerationStatus.PENDING,
        )

    def test_replacing_cover_image_on_approved_event_resubmits_for_moderation(self):
        event = self.create_event(
            status=Event.Status.PUBLISHED,
            moderation_status=Event.ModerationStatus.APPROVED,
            cover_image_url="https://example.com/old.jpg",
        )
        self.authenticate(self.owner)
        upload = SimpleUploadedFile("cover.png", b"fake-image", content_type="image/png")
        with patch("events.views.upload_event_cover_image", return_value="https://example.com/new.jpg"):
            response = self.client.post(
                f"/api/events/manage/{event.id}/cover-image/",
                {"image": upload},
                format="multipart",
            )
        self.assertEqual(response.status_code, 200)
        event.refresh_from_db()
        self.assertEqual(event.cover_image_url, "https://example.com/new.jpg")
        self.assertEqual(event.moderation_status, Event.ModerationStatus.PENDING)
        self.assertEqual(event.status, Event.Status.DRAFT)

    # --------------------------------------------------
    # EVENT CANCELLATION TESTS
    # --------------------------------------------------

    
    # --------------------------------------------------
    # EVENT CANCELLATION TESTS
    # --------------------------------------------------

    def test_owner_can_cancel_published_event(self):
        event = self.create_event(
            status=Event.Status.PUBLISHED,
            moderation_status=Event.ModerationStatus.APPROVED,
        )

        self.authenticate(self.owner)

        response = self.client.post(
            f"/api/events/manage/{event.id}/cancel/",
            {"reason": "The venue is unavailable."},
            format="json",
        )

        self.assertEqual(response.status_code, 200)

        event.refresh_from_db()

        self.assertEqual(event.status, Event.Status.CANCELLED)
        self.assertEqual(
            event.cancellation_reason,
            "The venue is unavailable.",
        )
        self.assertIsNotNone(event.cancelled_at)
        self.assertEqual(event.cancelled_by, self.owner)

        self.assertEqual(
            Notification.objects.filter(
                recipient=self.editor,
                event=event,
                verb=Notification.Verb.EVENT_CANCELLED,
            ).count(),
            1,
        )

    def test_cancellation_requires_a_reason(self):
        event = self.create_event()

        self.authenticate(self.owner)

        response = self.client.post(
            f"/api/events/manage/{event.id}/cancel/",
            {"reason": "   "},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("reason", response.data)

        event.refresh_from_db()
        self.assertEqual(event.status, Event.Status.PUBLISHED)
        self.assertIsNone(event.cancelled_at)

    def test_cancellation_reason_cannot_exceed_1000_characters(self):
        event = self.create_event()
        self.authenticate(self.owner)

        response = self.client.post(
            f"/api/events/manage/{event.id}/cancel/",
            {"reason": "x" * 1001},
            format="json",
        )

        self.assertEqual(response.status_code, 400)
        self.assertIn("reason", response.data)

        event.refresh_from_db()
        self.assertEqual(event.status, Event.Status.PUBLISHED)

    def test_only_actual_hub_owner_can_cancel_event(self):
        event = self.create_event()

        self.authenticate(self.editor)

        response = self.client.post(
            f"/api/events/manage/{event.id}/cancel/",
            {"reason": "Cancellation test."},
            format="json",
        )

        self.assertEqual(response.status_code, 403)

        event.refresh_from_db()
        self.assertEqual(event.status, Event.Status.PUBLISHED)

    def test_member_cannot_cancel_published_event(self):
        event = self.create_event()

        self.authenticate(self.member)

        response = self.client.post(
            f"/api/events/manage/{event.id}/cancel/",
            {"reason": "Cancellation test."},
            format="json",
        )

        self.assertEqual(response.status_code, 403)

        event.refresh_from_db()
        self.assertEqual(event.status, Event.Status.PUBLISHED)

    def test_event_that_has_already_started_cannot_be_cancelled(self):
        event = self.create_event(
            starts_at=timezone.now() - timedelta(minutes=5),
            ends_at=timezone.now() + timedelta(hours=2),
        )

        self.authenticate(self.owner)

        response = self.client.post(
            f"/api/events/manage/{event.id}/cancel/",
            {"reason": "The event has already started."},
            format="json",
        )

        self.assertEqual(response.status_code, 400)

        event.refresh_from_db()
        self.assertEqual(event.status, Event.Status.PUBLISHED)

    def test_completed_event_cannot_be_cancelled(self):
        event = self.create_event(
            status=Event.Status.COMPLETED,
        )

        self.authenticate(self.owner)

        response = self.client.post(
            f"/api/events/manage/{event.id}/cancel/",
            {"reason": "Cancellation test."},
            format="json",
        )

        self.assertEqual(response.status_code, 400)

        event.refresh_from_db()
        self.assertEqual(event.status, Event.Status.COMPLETED)

    def test_event_without_start_time_cannot_be_cancelled(self):
        event = self.create_event(starts_at=None)

        self.authenticate(self.owner)

        response = self.client.post(
            f"/api/events/manage/{event.id}/cancel/",
            {"reason": "Cancellation test."},
            format="json",
        )

        self.assertEqual(response.status_code, 400)

        event.refresh_from_db()
        self.assertEqual(event.status, Event.Status.PUBLISHED)

    def test_already_cancelled_event_cannot_be_cancelled_again(self):
        event = self.create_event(
            status=Event.Status.CANCELLED,
            cancellation_reason="Previously cancelled.",
            cancelled_at=timezone.now(),
            cancelled_by=self.owner,
        )

        self.authenticate(self.owner)

        response = self.client.post(
            f"/api/events/manage/{event.id}/cancel/",
            {"reason": "Another cancellation attempt."},
            format="json",
        )

        self.assertEqual(response.status_code, 400)

        event.refresh_from_db()
        self.assertEqual(
            event.cancellation_reason,
            "Previously cancelled.",
        )

    def test_cancellation_notifies_registered_users_but_not_cancelled_registrations(self):
        active_user = self.create_user("active_attendee")
        withdrawn_user = self.create_user("withdrawn_attendee")

        event = self.create_event()

        EventRegistration.objects.create(
            event=event,
            user=active_user,
            status=EventRegistration.Status.REGISTERED,
        )

        EventRegistration.objects.create(
            event=event,
            user=withdrawn_user,
            status=EventRegistration.Status.CANCELLED,
        )

        self.authenticate(self.owner)

        response = self.client.post(
            f"/api/events/manage/{event.id}/cancel/",
            {"reason": "The event has been postponed indefinitely."},
            format="json",
        )

        self.assertEqual(response.status_code, 200)

        self.assertEqual(
            Notification.objects.filter(
                recipient=active_user,
                event=event,
                verb=Notification.Verb.EVENT_CANCELLED,
            ).count(),
            1,
        )

        self.assertEqual(
            Notification.objects.filter(
                recipient=withdrawn_user,
                event=event,
                verb=Notification.Verb.EVENT_CANCELLED,
            ).count(),
            0,
        )

    def test_cancellation_notifies_vibe_and_moment_authors(self):
        vibe_author = self.create_user("vibe_author")
        moment_author = self.create_user("moment_author")

        event = self.create_event()

        vibe = Vibe.objects.create(
            author=vibe_author,
            event=event,
            text="Looking forward to this event!",
        )

        moment = Moment.objects.create(
            author=moment_author,
            event=event,
            image_url="https://example.com/event.jpg",
            caption="Event announcement.",
        )

        self.authenticate(self.owner)

        response = self.client.post(
            f"/api/events/manage/{event.id}/cancel/",
            {"reason": "The event has been cancelled."},
            format="json",
        )

        self.assertEqual(response.status_code, 200)

        for recipient in (vibe_author, moment_author):
            self.assertEqual(
                Notification.objects.filter(
                    recipient=recipient,
                    event=event,
                    verb=Notification.Verb.EVENT_CANCELLED,
                ).count(),
                1,
            )

        # Cancellation must preserve the associated content.
        self.assertTrue(Vibe.objects.filter(pk=vibe.pk, event=event).exists())
        self.assertTrue(Moment.objects.filter(pk=moment.pk, event=event).exists())

    def test_recipient_in_multiple_categories_gets_only_one_notification(self):
        attendee = self.create_user("attendee_and_author")
        event = self.create_event()

        EventRegistration.objects.create(
            event=event,
            user=attendee,
            status=EventRegistration.Status.REGISTERED,
        )

        Vibe.objects.create(
            author=attendee,
            event=event,
            text="I am attending!",
        )

        Moment.objects.create(
            author=attendee,
            event=event,
            image_url="https://example.com/attendee.jpg",
        )

        self.authenticate(self.owner)

        response = self.client.post(
            f"/api/events/manage/{event.id}/cancel/",
            {"reason": "The event cannot take place."},
            format="json",
        )

        self.assertEqual(response.status_code, 200)

        self.assertEqual(
            Notification.objects.filter(
                recipient=attendee,
                event=event,
                verb=Notification.Verb.EVENT_CANCELLED,
            ).count(),
            1,
        )

    def test_cancellation_respects_explicit_notification_preferences(self):
        opted_out_user = self.create_user("opted_out_user")
        opted_in_user = self.create_user("opted_in_user")

        UserSettings.objects.create(
            user=opted_out_user,
            event_cancellations=False,
        )

        UserSettings.objects.create(
            user=opted_in_user,
            event_cancellations=True,
            in_app_notifications=True,
        )

        event = self.create_event()

        EventRegistration.objects.create(
            event=event,
            user=opted_out_user,
        )

        EventRegistration.objects.create(
            event=event,
            user=opted_in_user,
        )

        self.authenticate(self.owner)

        response = self.client.post(
            f"/api/events/manage/{event.id}/cancel/",
            {"reason": "The event has been cancelled."},
            format="json",
        )

        self.assertEqual(response.status_code, 200)

        self.assertFalse(
            Notification.objects.filter(
                recipient=opted_out_user,
                event=event,
                verb=Notification.Verb.EVENT_CANCELLED,
            ).exists()
        )

        self.assertTrue(
            Notification.objects.filter(
                recipient=opted_in_user,
                event=event,
                verb=Notification.Verb.EVENT_CANCELLED,
            ).exists()
        )

    def test_user_without_settings_record_receives_cancellation_notification(self):
        attendee = self.create_user("default_settings_attendee")
        event = self.create_event()

        EventRegistration.objects.create(
            event=event,
            user=attendee,
        )

        self.assertFalse(
            UserSettings.objects.filter(user=attendee).exists()
        )

        self.authenticate(self.owner)

        response = self.client.post(
            f"/api/events/manage/{event.id}/cancel/",
            {"reason": "The event has been cancelled."},
            format="json",
        )

        self.assertEqual(response.status_code, 200)

        self.assertTrue(
            Notification.objects.filter(
                recipient=attendee,
                event=event,
                verb=Notification.Verb.EVENT_CANCELLED,
            ).exists()
        )

    def test_cancellation_preserves_event_and_moderation_history(self):
        event = self.create_event(
            status=Event.Status.PUBLISHED,
            moderation_status=Event.ModerationStatus.APPROVED,
            reviewed_by=self.staff,
            reviewed_at=timezone.now(),
            review_notes="Event verified.",
        )

        review = EventModerationReview.objects.create(
            event=event,
            reviewer=self.staff,
            decision=EventModerationReview.Decision.APPROVED,
            review_notes="Event verified.",
        )

        self.authenticate(self.owner)

        response = self.client.post(
            f"/api/events/manage/{event.id}/cancel/",
            {"reason": "The event organiser cannot proceed."},
            format="json",
        )

        self.assertEqual(response.status_code, 200)

        event.refresh_from_db()

        self.assertTrue(Event.objects.filter(pk=event.pk).exists())
        self.assertEqual(event.status, Event.Status.CANCELLED)
        self.assertEqual(event.moderation_status, Event.ModerationStatus.APPROVED)
        self.assertTrue(
            EventModerationReview.objects.filter(
                pk=review.pk,
                event=event,
            ).exists()
        )

    def test_archived_event_cannot_be_edited(self):
        event = self.create_event(
            status=Event.Status.ARCHIVED,
            moderation_status=Event.ModerationStatus.APPROVED,
        )
        original_title = event.title

        self.authenticate(self.owner)
        response = self.client.patch(
            f"/api/events/manage/{event.id}/",
            {"title": "Attempted Update"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)

        event.refresh_from_db()
        self.assertEqual(event.status, Event.Status.ARCHIVED)
        self.assertEqual(event.title, original_title)

    def test_suspended_event_cannot_be_edited(self):
        event = self.create_event(
            status=Event.Status.PUBLISHED,
            moderation_status=Event.ModerationStatus.SUSPENDED,
        )
        original_title = event.title

        self.authenticate(self.owner)
        response = self.client.patch(
            f"/api/events/manage/{event.id}/",
            {"title": "Attempted Update"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)

        event.refresh_from_db()
        self.assertEqual(
            event.moderation_status,
            Event.ModerationStatus.SUSPENDED,
        )
        self.assertEqual(event.title, original_title)

    def test_cancelled_event_cannot_be_edited(self):
        event = self.create_event(
            status=Event.Status.CANCELLED,
            moderation_status=Event.ModerationStatus.APPROVED,
        )

        self.authenticate(self.owner)

        response = self.client.patch(
            f"/api/events/manage/{event.id}/",
            {"title": "Attempted Update"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)

    def test_completed_event_cannot_be_edited(self):
        event = self.create_event(
            status=Event.Status.COMPLETED,
            moderation_status=Event.ModerationStatus.APPROVED,
        )

        self.authenticate(self.owner)

        response = self.client.patch(
            f"/api/events/manage/{event.id}/",
            {"title": "Attempted Update"},
            format="json",
        )

        self.assertEqual(response.status_code, 400)


    # EVENT MAP API TESTS

    def test_map_returns_only_geocoded_events_inside_viewport(self):
        inside_event = self.create_event(
            title="Map Event Inside Viewport",
            venue_latitude="26.846700",
            venue_longitude="80.946200",
        )

        self.create_event(
            title="Map Event Outside Viewport",
            venue_latitude="27.500000",
            venue_longitude="81.000000",
        )

        self.create_event(
            title="Map Event Without Coordinates",
        )

        self.authenticate(self.non_member)

        response = self.client.get(
            "/api/events/map/",
            {
                "south": "26.700000",
                "west": "80.700000",
                "north": "27.000000",
                "east": "81.200000",
            },
        )

        self.assertEqual(response.status_code, 200, response.data)

        returned_ids = {
            item["id"] for item in response.data["results"]
        }

        self.assertIn(str(inside_event.pk), returned_ids)
        self.assertEqual(len(returned_ids), 1)

    def test_map_requires_authentication(self):
        response = self.client.get(
            "/api/events/map/",
            {
                "south": "26.7",
                "west": "80.7",
                "north": "27.0",
                "east": "81.2",
            },
        )

        self.assertEqual(response.status_code, 401)

    def test_map_rejects_missing_viewport_parameters(self):
        self.authenticate(self.non_member)

        response = self.client.get("/api/events/map/")

        self.assertEqual(response.status_code, 400)

    def test_map_rejects_invalid_viewport_parameters(self):
        self.authenticate(self.non_member)

        invalid_viewports = [
            {
                "south": "invalid",
                "west": "80.7",
                "north": "27.0",
                "east": "81.2",
            },
            {
                "south": "26.7",
                "west": "80.7",
                "north": "NaN",
                "east": "81.2",
            },
            {
                "south": "26.7",
                "west": "80.7",
                "north": "27.0",
                "east": "inf",
            },
            {
                "south": "27.0",
                "west": "80.7",
                "north": "26.7",
                "east": "81.2",
            },
            {
                "south": "26.7",
                "west": "181",
                "north": "27.0",
                "east": "182",
            },
        ]

        for viewport in invalid_viewports:
            with self.subTest(viewport=viewport):
                response = self.client.get(
                    "/api/events/map/",
                    viewport,
                )

                self.assertEqual(
                    response.status_code,
                    400,
                    response.data,
                )

    def test_map_only_returns_public_eligible_events_to_organizers(self):
        public_event = self.create_event(
            title="Public Map Event",
            venue_latitude="26.846700",
            venue_longitude="80.946200",
        )

        pending_event = self.create_event(
            title="Pending Map Event",
            status=Event.Status.DRAFT,
            moderation_status=Event.ModerationStatus.PENDING,
            venue_latitude="26.850000",
            venue_longitude="80.950000",
        )

        self.create_event(
            title="Rejected Map Event",
            status=Event.Status.DRAFT,
            moderation_status=Event.ModerationStatus.REJECTED,
            venue_latitude="26.851000",
            venue_longitude="80.951000",
        )
        self.create_event(
            title="Cancelled Map Event",
            status=Event.Status.CANCELLED,
            venue_latitude="26.852000",
            venue_longitude="80.952000",
        )
        self.create_event(
            title="Archived Map Event",
            status=Event.Status.ARCHIVED,
            venue_latitude="26.853000",
            venue_longitude="80.953000",
        )
        self.create_event(
            title="Online Map Event",
            format=Event.Format.ONLINE,
            venue_latitude="26.854000",
            venue_longitude="80.954000",
        )

        viewport = {
            "south": "26.7",
            "west": "80.7",
            "north": "27.0",
            "east": "81.2",
        }

        self.authenticate(self.non_member)

        public_response = self.client.get(
            "/api/events/map/",
            viewport,
        )

        self.assertEqual(public_response.status_code, 200)

        public_ids = {
            item["id"]
            for item in public_response.data["results"]
        }

        self.assertIn(str(public_event.pk), public_ids)
        self.assertNotIn(str(pending_event.pk), public_ids)

        self.authenticate(self.owner)

        owner_response = self.client.get(
            "/api/events/map/",
            viewport,
        )

        self.assertEqual(owner_response.status_code, 200)

        owner_ids = {
            item["id"]
            for item in owner_response.data["results"]
        }

        self.assertIn(str(public_event.pk), owner_ids)
        self.assertNotIn(str(pending_event.pk), owner_ids)

        self.authenticate(self.staff)
        staff_response = self.client.get(
            "/api/events/map/",
            viewport,
        )
        self.assertEqual(staff_response.status_code, 200)
        staff_ids = {item["id"] for item in staff_response.data["results"]}
        self.assertIn(str(public_event.pk), staff_ids)
        self.assertNotIn(str(pending_event.pk), staff_ids)

    def test_map_searches_venue_address_and_filters_by_date_range(self):
        matching_event = self.create_event(
            title="Riverfront Gathering",
            venue_address="55 Riverfront Lane",
            starts_at=self.starts_at,
            venue_latitude="26.846700",
            venue_longitude="80.946200",
        )
        self.create_event(
            title="Another Riverfront Gathering",
            venue_address="55 Riverfront Lane",
            starts_at=self.starts_at + timedelta(days=14),
            venue_latitude="26.846700",
            venue_longitude="80.946200",
        )
        self.authenticate(self.non_member)

        response = self.client.get(
            "/api/events/map/",
            {
                "south": "26.7",
                "west": "80.7",
                "north": "27.0",
                "east": "81.2",
                "search": "Riverfront Lane",
                "date_from": (self.starts_at.date() - timedelta(days=1)).isoformat(),
                "date_to": (self.starts_at.date() + timedelta(days=1)).isoformat(),
            },
        )

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(
            [item["id"] for item in response.data["results"]],
            [str(matching_event.pk)],
        )

    def test_map_date_range_matches_discovery_for_overlapping_multiday_events(self):
        first_day = timezone.localtime(self.starts_at).date()
        last_day = first_day + timedelta(days=1)

        def at(day, hour=12):
            return timezone.make_aware(datetime.combine(day, time(hour=hour)))

        coordinates = {
            "venue_latitude": "26.846700",
            "venue_longitude": "80.946200",
        }
        expected_events = [
            self.create_event(
                title="Within Date Range",
                starts_at=at(first_day),
                ends_at=at(last_day),
                **coordinates,
            ),
            self.create_event(
                title="Started Before Date Range",
                starts_at=at(first_day - timedelta(days=1)),
                ends_at=at(first_day + timedelta(days=1)),
                **coordinates,
            ),
            self.create_event(
                title="Ends After Date Range",
                starts_at=at(last_day),
                ends_at=at(last_day + timedelta(days=2)),
                **coordinates,
            ),
        ]
        self.create_event(
            title="Entirely Before Date Range",
            starts_at=at(first_day - timedelta(days=3)),
            ends_at=at(first_day - timedelta(days=2)),
            **coordinates,
        )
        self.create_event(
            title="Entirely After Date Range",
            starts_at=at(last_day + timedelta(days=1)),
            ends_at=at(last_day + timedelta(days=2)),
            **coordinates,
        )

        self.authenticate(self.non_member)
        date_params = {
            "date_from": first_day.isoformat(),
            "date_to": last_day.isoformat(),
        }
        viewport_params = {
            "south": "26.7",
            "west": "80.7",
            "north": "27.0",
            "east": "81.2",
            **date_params,
        }
        map_response = self.client.get(
            "/api/events/map/",
            viewport_params,
        )
        discovery_response = self.client.get(
            "/api/events/",
            {**date_params, "page_size": 50},
        )

        self.assertEqual(map_response.status_code, 200, map_response.data)
        self.assertEqual(
            discovery_response.status_code,
            200,
            discovery_response.data,
        )
        expected_ids = {str(event.pk) for event in expected_events}
        map_ids = {
            event["id"] for event in map_response.data["results"]
        }
        discovery_ids = {
            event["id"] for event in discovery_response.data["results"]
        }
        self.assertEqual(map_ids, expected_ids)
        self.assertEqual(discovery_ids, expected_ids)

    def test_map_single_day_range_respects_local_timezone_boundaries(self):
        selected_day = timezone.localtime(self.starts_at).date()
        local_midnight = timezone.make_aware(
            datetime.combine(selected_day, time.min)
        )
        previous_day_event = self.create_event(
            title="Ends At Local Midnight",
            starts_at=local_midnight - timedelta(days=1),
            ends_at=local_midnight,
            venue_latitude="26.846700",
            venue_longitude="80.946200",
        )
        within_day_event = self.create_event(
            title="Within Single Local Day",
            starts_at=local_midnight,
            ends_at=local_midnight + timedelta(hours=1),
            venue_latitude="26.846700",
            venue_longitude="80.946200",
        )
        self.create_event(
            title="Ended Before Local Midnight",
            starts_at=local_midnight - timedelta(days=1),
            ends_at=local_midnight - timedelta(microseconds=1),
            venue_latitude="26.846700",
            venue_longitude="80.946200",
        )
        self.create_event(
            title="Starts After Selected Local Day",
            starts_at=local_midnight + timedelta(days=1),
            ends_at=local_midnight + timedelta(days=1, hours=1),
            venue_latitude="26.846700",
            venue_longitude="80.946200",
        )

        self.assertEqual(
            timezone.localtime(previous_day_event.ends_at).date(),
            selected_day,
        )
        self.assertEqual(
            timezone.localtime(within_day_event.starts_at).date(),
            selected_day,
        )

        self.authenticate(self.non_member)
        date_params = {
            "date_from": selected_day.isoformat(),
            "date_to": selected_day.isoformat(),
        }
        map_response = self.client.get(
            "/api/events/map/",
            {
                "south": "26.7",
                "west": "80.7",
                "north": "27.0",
                "east": "81.2",
                **date_params,
            },
        )
        discovery_response = self.client.get("/api/events/", date_params)

        self.assertEqual(map_response.status_code, 200, map_response.data)
        self.assertEqual(
            discovery_response.status_code,
            200,
            discovery_response.data,
        )
        expected_ids = {
            str(previous_day_event.pk),
            str(within_day_event.pk),
        }
        self.assertEqual(
            {event["id"] for event in map_response.data["results"]},
            expected_ids,
        )
        self.assertEqual(
            {event["id"] for event in discovery_response.data["results"]},
            expected_ids,
        )

    def test_map_rejects_invalid_or_reversed_date_ranges(self):
        self.authenticate(self.non_member)
        base_params = {
            "south": "26.7",
            "west": "80.7",
            "north": "27.0",
            "east": "81.2",
        }

        invalid_ranges = [
            {"date_from": "not-a-date"},
            {"date_to": "2027-02-30"},
            {"date_from": "2027-01-02", "date_to": "2027-01-01"},
        ]
        for date_range in invalid_ranges:
            with self.subTest(date_range=date_range):
                response = self.client.get(
                    "/api/events/map/",
                    {**base_params, **date_range},
                )
                self.assertEqual(response.status_code, 400, response.data)

    def test_map_supports_antimeridian_crossing_viewports(self):
        east_event = self.create_event(
            title="East Dateline Event",
            venue_latitude="0",
            venue_longitude="179.5",
        )
        west_event = self.create_event(
            title="West Dateline Event",
            venue_latitude="0",
            venue_longitude="-179.5",
        )
        self.create_event(
            title="Midpoint Event",
            venue_latitude="0",
            venue_longitude="0",
        )
        self.authenticate(self.non_member)

        response = self.client.get(
            "/api/events/map/",
            {
                "south": "-10",
                "west": "170",
                "north": "10",
                "east": "-170",
            },
        )

        self.assertEqual(response.status_code, 200, response.data)
        returned_ids = {item["id"] for item in response.data["results"]}
        self.assertEqual(
            returned_ids,
            {str(east_event.pk), str(west_event.pk)},
        )

    def test_map_limits_results_to_200_markers(self):
        for index in range(201):
            self.create_event(
                title=f"Map Limit Event {index}",
                venue_latitude="26.846700",
                venue_longitude="80.946200",
            )

        self.authenticate(self.non_member)

        response = self.client.get(
            "/api/events/map/",
            {
                "south": "26.7",
                "west": "80.7",
                "north": "27.0",
                "east": "81.2",
            },
        )

        self.assertEqual(response.status_code, 200, response.data)
        self.assertEqual(len(response.data["results"]), 200)
        self.assertTrue(response.data["truncated"])