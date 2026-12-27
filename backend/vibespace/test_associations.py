from datetime import timedelta
from io import BytesIO
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase
from django.utils import timezone
from PIL import Image
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import Profile, User
from events.models import Event, EventRegistration
from hubs.models import Hub, HubMembership
from vibespace.models import Moment, Vibe


class VibeSpaceAssociationAPITests(TestCase):

    def setUp(self):
        self.client = APIClient()
        self.author = self.create_user("content_author")
        self.organizer = self.create_user("event_organizer")
        self.create_profile(self.author)
        self.create_profile(self.organizer)
        self.hub_sequence = 0

    def create_user(self, username):
        return User.objects.create_user(
            username=username,
            email=f"{username}@example.com",
            password="TestPassword123!",
            email_verified=True,
        )

    def create_profile(self, user):
        return Profile.objects.create(
            user=user,
            profile_type=Profile.ProfileType.STUDENT,
            visibility=Profile.Visibility.PUBLIC,
        )

    def create_hub(
        self,
        *,
        owner=None,
        hub_type=Hub.HubType.COLLEGE_CLUB,
        is_active=True,
        visibility=Hub.Visibility.PUBLIC,
    ):
        self.hub_sequence += 1
        owner = owner or self.organizer
        return Hub.objects.create(
            name=f"Test Hub {self.hub_sequence}",
            slug=f"test-hub-{self.hub_sequence}",
            hub_type=hub_type,
            visibility=visibility,
            is_active=is_active,
            created_by=owner,
            owner=owner,
        )

    def create_event(
        self,
        *,
        status_value=Event.Status.PUBLISHED,
        moderation_status=Event.ModerationStatus.APPROVED,
        hub=None,
        created_by=None,
        starts_at=None,
        ends_at=None,
    ):
        now = timezone.now()
        if starts_at is None:
            starts_at = now + timedelta(days=2)
        if ends_at is None:
            ends_at = starts_at + timedelta(hours=2)

        return Event.objects.create(
            organising_hub=hub or self.create_hub(
                owner=self.organizer,
                hub_type=Hub.HubType.COMMUNITY,
            ),
            created_by=created_by or self.organizer,
            title="Association Test Event",
            description="Event used for association API tests.",
            starts_at=starts_at,
            ends_at=ends_at,
            status=status_value,
            lifecycle_status=(
                Event.LifecycleStatus.CANCELLED
                if status_value == Event.Status.CANCELLED
                else Event.LifecycleStatus.ARCHIVED
                if status_value == Event.Status.ARCHIVED
                else Event.LifecycleStatus.ACTIVE
            ),
            moderation_status=moderation_status,
        )

    def create_image(self):
        buffer = BytesIO()
        Image.new("RGB", (10, 10), "blue").save(buffer, format="PNG")
        return SimpleUploadedFile(
            "moment.png",
            buffer.getvalue(),
            content_type="image/png",
        )

    def post_vibe(self, **data):
        payload = {"text": "Association test Vibe"}
        payload.update(data)
        return self.client.post(
            "/api/vibespace/vibes/",
            payload,
            format="json",
        )

    def post_moment(self, **data):
        payload = {"caption": "Association test Moment", **data}
        payload["image"] = self.create_image()
        with patch("vibespace.views.upload_moment_image") as upload:
            upload.return_value = {
                "image_url": "https://example.com/moment.png",
                "cloudinary_public_id": "byb/test/association-moment",
            }
            return self.client.post(
                "/api/vibespace/moments/",
                payload,
                format="multipart",
            )

    def test_standalone_vibe_and_moment_creation(self):
        self.client.force_authenticate(user=self.author)

        vibe_response = self.post_vibe()
        moment_response = self.post_moment()

        self.assertEqual(vibe_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(moment_response.status_code, status.HTTP_201_CREATED)
        vibe = Vibe.objects.get(id=vibe_response.data["id"])
        moment = Moment.objects.get(id=moment_response.data["moment"]["id"])
        self.assertIsNone(vibe.event)
        self.assertIsNone(vibe.hub)
        self.assertIsNone(moment.event)
        self.assertIsNone(moment.hub)

    def test_public_active_college_club_association_needs_no_membership(self):
        hub = self.create_hub(owner=self.organizer)
        self.client.force_authenticate(user=self.author)

        vibe_response = self.post_vibe(hub=str(hub.id))
        moment_response = self.post_moment(hub=str(hub.id))

        self.assertEqual(vibe_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(moment_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(str(vibe_response.data["hub"]), str(hub.id))
        self.assertIsNone(vibe_response.data["event"])
        self.assertEqual(
            str(moment_response.data["moment"]["hub"]),
            str(hub.id),
        )
        self.assertIsNone(moment_response.data["moment"]["event"])
        self.assertFalse(
            HubMembership.objects.filter(hub=hub, user=self.author).exists()
        )

    def test_invalid_direct_hubs_are_rejected_for_vibes_and_moments(self):
        invalid_hubs = [
            (
                self.create_hub(hub_type=Hub.HubType.COMMUNITY),
                "Only College Club Hubs",
            ),
            (
                self.create_hub(is_active=False),
                "Inactive Hubs",
            ),
            (
                self.create_hub(visibility="private"),
                "publicly accessible Hubs",
            ),
        ]
        self.client.force_authenticate(user=self.author)

        for hub, expected_message in invalid_hubs:
            with self.subTest(hub=hub.slug):
                vibe_response = self.post_vibe(hub=str(hub.id))
                moment_response = self.post_moment(hub=str(hub.id))
                self.assertEqual(
                    vibe_response.status_code,
                    status.HTTP_400_BAD_REQUEST,
                )
                self.assertEqual(
                    moment_response.status_code,
                    status.HTTP_400_BAD_REQUEST,
                )
                self.assertIn(expected_message, str(vibe_response.data["hub"]))
                self.assertIn(expected_message, str(moment_response.data["hub"]))

    def test_association_accepts_upcoming_ongoing_and_completed_events(self):
        now = timezone.now()
        events = [
            self.create_event(
                starts_at=now + timedelta(days=3),
                ends_at=now + timedelta(days=3, hours=2),
            ),
            self.create_event(
                starts_at=now - timedelta(hours=1),
                ends_at=now + timedelta(hours=1),
            ),
            self.create_event(
                status_value=Event.Status.COMPLETED,
                starts_at=now - timedelta(days=2),
                ends_at=now - timedelta(days=2) + timedelta(hours=2),
            ),
        ]
        self.client.force_authenticate(user=self.author)

        for event in events:
            with self.subTest(event_status=event.status, starts_at=event.starts_at):
                response = self.post_vibe(event=str(event.id))
                self.assertEqual(response.status_code, status.HTTP_201_CREATED)
                self.assertEqual(response.data["event_title"], event.title)
                self.assertEqual(
                    Vibe.objects.get(id=response.data["id"]).event,
                    event,
                )

        moment_response = self.post_moment(event=str(events[-1].id))
        self.assertEqual(moment_response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(
            moment_response.data["moment"]["event_title"],
            events[-1].title,
        )
        self.assertEqual(
            Moment.objects.get(id=moment_response.data["moment"]["id"]).event,
            events[-1],
        )
        self.assertFalse(
            EventRegistration.objects.filter(
                event__in=events,
                user=self.author,
            ).exists()
        )
        self.assertFalse(
            HubMembership.objects.filter(
                hub__events__in=events,
                user=self.author,
            ).exists()
        )

    def test_individual_event_uses_shared_vibespace_association(self):
        starts_at = timezone.now() + timedelta(days=2)
        event = Event.objects.create(
            organising_hub=None,
            organising_user=self.organizer,
            created_by=self.organizer,
            title="Individually organised event",
            starts_at=starts_at,
            ends_at=starts_at + timedelta(hours=2),
            status=Event.Status.PUBLISHED,
            moderation_status=Event.ModerationStatus.APPROVED,
        )
        self.client.force_authenticate(user=self.author)

        choices = self.client.get("/api/events/choices/")
        self.assertEqual(choices.status_code, status.HTTP_200_OK)
        self.assertIn(str(event.pk), {item["id"] for item in choices.data})

        response = self.post_vibe(event=str(event.pk))
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        self.assertEqual(Vibe.objects.get(pk=response.data["id"]).event_id, event.pk)

    def test_event_choices_and_association_validation_share_eligibility(self):
        now = timezone.now()
        eligible_events = [
            self.create_event(),
            self.create_event(
                status_value=Event.Status.COMPLETED,
                starts_at=now - timedelta(days=2),
                ends_at=now - timedelta(days=2) + timedelta(hours=2),
            ),
        ]
        ineligible_events = [
            self.create_event(status_value=Event.Status.DRAFT),
            self.create_event(
                moderation_status=Event.ModerationStatus.REJECTED,
            ),
            self.create_event(status_value=Event.Status.CANCELLED),
            self.create_event(
                hub=self.create_hub(
                    hub_type=Hub.HubType.COMMUNITY,
                    is_active=False,
                ),
            ),
            self.create_event(
                hub=self.create_hub(
                    hub_type=Hub.HubType.COMMUNITY,
                    visibility="private",
                ),
            ),
        ]
        self.client.force_authenticate(user=self.author)

        choices_response = self.client.get("/api/events/choices/")
        self.assertEqual(choices_response.status_code, status.HTTP_200_OK)
        choice_ids = {item["id"] for item in choices_response.data}
        eligible_ids = {str(event.id) for event in eligible_events}
        self.assertEqual(choice_ids, eligible_ids)

        for event in eligible_events:
            with self.subTest(eligible_event=event.id):
                response = self.post_vibe(event=str(event.id))
                self.assertEqual(response.status_code, status.HTTP_201_CREATED)

        for event in ineligible_events:
            with self.subTest(ineligible_event=event.id):
                response = self.post_vibe(event=str(event.id))
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertIn("event", response.data)

    def test_vibe_and_moment_can_switch_between_clubs(self):
        club_a = self.create_hub()
        club_b = self.create_hub()
        vibe = Vibe.objects.create(
            author=self.author,
            text="Club switch Vibe",
            hub=club_a,
        )
        moment = Moment.objects.create(
            author=self.author,
            image_url="https://example.com/moment.png",
            hub=club_a,
        )
        self.client.force_authenticate(user=self.author)

        vibe_response = self.client.patch(
            f"/api/vibespace/vibes/{vibe.id}/",
            {"hub": str(club_b.id)},
            format="json",
        )
        moment_response = self.client.patch(
            f"/api/vibespace/moments/{moment.id}/",
            {"hub": str(club_b.id)},
            format="json",
        )

        self.assertEqual(vibe_response.status_code, status.HTTP_200_OK)
        self.assertEqual(moment_response.status_code, status.HTTP_200_OK)
        vibe.refresh_from_db()
        moment.refresh_from_db()
        self.assertEqual(vibe.hub_id, club_b.id)
        self.assertNotEqual(vibe.hub_id, club_a.id)
        self.assertIsNone(vibe.event_id)
        self.assertEqual(moment.hub_id, club_b.id)
        self.assertNotEqual(moment.hub_id, club_a.id)
        self.assertIsNone(moment.event_id)

    def test_association_modes_can_be_changed_with_patch(self):
        event = self.create_event()
        next_event = self.create_event()
        hub = self.create_hub()
        next_hub = self.create_hub()
        vibe = Vibe.objects.create(
            author=self.author,
            text="Transition Vibe",
            event=event,
        )
        moment = Moment.objects.create(
            author=self.author,
            image_url="https://example.com/moment.png",
            event=event,
        )
        self.client.force_authenticate(user=self.author)

        for path, content in (
            (f"/api/vibespace/vibes/{vibe.id}/", vibe),
            (f"/api/vibespace/moments/{moment.id}/", moment),
        ):
            with self.subTest(content_type=content.__class__.__name__):
                response = self.client.patch(
                    path,
                    {"hub": str(hub.id)},
                    format="json",
                )
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                content.refresh_from_db()
                self.assertIsNone(content.event)
                self.assertEqual(content.hub, hub)

                response = self.client.patch(
                    path,
                    {"event": str(next_event.id)},
                    format="json",
                )
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                content.refresh_from_db()
                self.assertEqual(content.event, next_event)
                self.assertIsNone(content.hub)

                response = self.client.patch(
                    path,
                    {"event": None, "hub": None},
                    format="json",
                )
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                content.refresh_from_db()
                self.assertIsNone(content.event)
                self.assertIsNone(content.hub)

                response = self.client.patch(
                    path,
                    {"hub": str(next_hub.id)},
                    format="json",
                )
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                content.refresh_from_db()
                self.assertIsNone(content.event)
                self.assertEqual(content.hub, next_hub)

                response = self.client.patch(
                    path,
                    {"event": None, "hub": None},
                    format="json",
                )
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                content.refresh_from_db()
                self.assertIsNone(content.event)
                self.assertIsNone(content.hub)

    def test_omitted_and_single_null_association_fields_preserve_other_mode(self):
        event = self.create_event()
        hub = self.create_hub()
        event_vibe = Vibe.objects.create(
            author=self.author,
            text="Preserved Event Vibe",
            event=event,
        )
        hub_vibe = Vibe.objects.create(
            author=self.author,
            text="Preserved Hub Vibe",
            hub=hub,
        )
        event_moment = Moment.objects.create(
            author=self.author,
            image_url="https://example.com/moment.png",
            event=event,
        )
        hub_moment = Moment.objects.create(
            author=self.author,
            image_url="https://example.com/moment.png",
            hub=hub,
        )
        self.client.force_authenticate(user=self.author)

        for path, content, expected_event, expected_hub in (
            (
                f"/api/vibespace/vibes/{event_vibe.id}/",
                event_vibe,
                event,
                None,
            ),
            (
                f"/api/vibespace/vibes/{hub_vibe.id}/",
                hub_vibe,
                None,
                hub,
            ),
            (
                f"/api/vibespace/moments/{event_moment.id}/",
                event_moment,
                event,
                None,
            ),
            (
                f"/api/vibespace/moments/{hub_moment.id}/",
                hub_moment,
                None,
                hub,
            ),
        ):
            with self.subTest(content_type=content.__class__.__name__, id=content.id):
                response = self.client.patch(path, {}, format="json")
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                content.refresh_from_db()
                self.assertEqual(content.event, expected_event)
                self.assertEqual(content.hub, expected_hub)

        for path, content in (
            (f"/api/vibespace/vibes/{event_vibe.id}/", event_vibe),
            (f"/api/vibespace/moments/{event_moment.id}/", event_moment),
        ):
            with self.subTest(single_null="event", content_type=content.__class__.__name__):
                response = self.client.patch(
                    path,
                    {"event": None},
                    format="json",
                )
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                content.refresh_from_db()
                self.assertEqual(content.event, event)
                self.assertIsNone(content.hub)

        for path, content in (
            (f"/api/vibespace/vibes/{hub_vibe.id}/", hub_vibe),
            (f"/api/vibespace/moments/{hub_moment.id}/", hub_moment),
        ):
            with self.subTest(single_null="hub", content_type=content.__class__.__name__):
                response = self.client.patch(
                    path,
                    {"hub": None},
                    format="json",
                )
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                content.refresh_from_db()
                self.assertIsNone(content.event)
                self.assertEqual(content.hub, hub)

    def test_both_non_null_associations_are_rejected(self):
        event = self.create_event()
        hub = self.create_hub()
        self.client.force_authenticate(user=self.author)

        vibe_response = self.post_vibe(event=str(event.id), hub=str(hub.id))
        moment_response = self.post_moment(
            event=str(event.id),
            hub=str(hub.id),
        )

        self.assertEqual(vibe_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(moment_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("hub", vibe_response.data)
        self.assertIn("hub", moment_response.data)
        self.assertEqual(Vibe.objects.count(), 0)
        self.assertEqual(Moment.objects.count(), 0)

    def test_both_non_null_associations_are_rejected_by_patch(self):
        event = self.create_event()
        next_event = self.create_event()
        club = self.create_hub()
        next_club = self.create_hub()
        vibe = Vibe.objects.create(
            author=self.author,
            text="Existing Event Vibe",
            event=event,
        )
        moment = Moment.objects.create(
            author=self.author,
            image_url="https://example.com/moment.png",
            hub=club,
        )
        self.client.force_authenticate(user=self.author)

        vibe_response = self.client.patch(
            f"/api/vibespace/vibes/{vibe.id}/",
            {"event": str(next_event.id), "hub": str(next_club.id)},
            format="json",
        )
        moment_response = self.client.patch(
            f"/api/vibespace/moments/{moment.id}/",
            {"event": str(next_event.id), "hub": str(next_club.id)},
            format="json",
        )

        self.assertEqual(vibe_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(moment_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("hub", vibe_response.data)
        self.assertIn("hub", moment_response.data)
        moment.refresh_from_db()
        vibe.refresh_from_db()
        self.assertEqual(vibe.event_id, event.id)
        self.assertIsNone(vibe.hub_id)
        self.assertIsNone(moment.event_id)
        self.assertEqual(moment.hub_id, club.id)
