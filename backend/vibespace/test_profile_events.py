from datetime import timedelta

from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import Profile, User
from events.models import Event, EventAttendance, EventRegistration
from hubs.models import Hub, HubMembership


class ProfileEventsAPITests(APITestCase):
    def setUp(self):
        self.target = self.create_user("profile_events_target")
        self.viewer = self.create_user("profile_events_viewer")
        self.manager = self.create_user("profile_events_manager")
        self.starts_at = timezone.now() + timedelta(days=2)
        self.hub_number = 0
        self.event_number = 0

    def create_user(self, username, visibility=Profile.Visibility.PUBLIC):
        user = User.objects.create_user(
            username=username,
            email=f"{username}@example.com",
            password="TestPassword123!",
            email_verified=True,
        )
        Profile.objects.create(
            user=user,
            profile_type=Profile.ProfileType.STUDENT,
            visibility=visibility,
        )
        return user

    def create_hub(
        self,
        *,
        owner=None,
        creator=None,
        hub_type=Hub.HubType.COLLEGE_CLUB,
        is_active=True,
        visibility=Hub.Visibility.PUBLIC,
    ):
        self.hub_number += 1
        owner = owner or self.manager
        creator = creator or owner
        return Hub.objects.create(
            name=f"Profile Events Club {self.hub_number}",
            slug=f"profile-events-club-{self.hub_number}",
            hub_type=hub_type,
            created_by=creator,
            owner=owner,
            is_active=is_active,
            visibility=visibility,
        )

    def add_membership(
        self,
        hub,
        user,
        role=HubMembership.Role.MEMBER,
        membership_status=HubMembership.Status.APPROVED,
    ):
        return HubMembership.objects.create(
            hub=hub,
            user=user,
            role=role,
            status=membership_status,
        )

    def create_event(
        self,
        hub,
        *,
        created_by=None,
        event_status=Event.Status.PUBLISHED,
        moderation_status=Event.ModerationStatus.APPROVED,
        starts_at=None,
        **overrides,
    ):
        self.event_number += 1
        starts_at = starts_at or self.starts_at + timedelta(
            minutes=self.event_number,
        )
        values = {
            "organising_hub": hub,
            "created_by": created_by or self.manager,
            "title": f"Profile Event {self.event_number}",
            "description": "An Event for profile tests.",
            "category": Event.Category.TECHNICAL,
            "starts_at": starts_at,
            "ends_at": starts_at + timedelta(hours=1),
            "format": Event.Format.ONLINE,
            "venue_name": "Online",
            "venue_address": "Do not expose this address",
            "city": "Test City",
            "online_join_url": "https://example.com/manager-only",
            "online_access_instructions": "Manager-only access instructions.",
            "organiser_contact_name": "Private Event Contact",
            "organiser_phone": "+10000000000",
            "status": event_status,
            "moderation_status": moderation_status,
            "review_notes": "Internal moderation note.",
        }
        values.update(overrides)
        if values["status"] == Event.Status.CANCELLED:
            values["lifecycle_status"] = Event.LifecycleStatus.CANCELLED
        elif values["status"] == Event.Status.ARCHIVED:
            values["lifecycle_status"] = Event.LifecycleStatus.ARCHIVED
        return Event.objects.create(**values)

    def create_registration(
        self,
        event,
        *,
        user=None,
        registration_status=EventRegistration.Status.REGISTERED,
    ):
        return EventRegistration.objects.create(
            event=event,
            user=user or self.target,
            status=registration_status,
        )

    def events_url(self, category, username=None):
        username = username or self.target.username
        return (
            f"/api/vibespace/profiles/{username}/events/"
            f"?category={category}"
        )

    def request_events(self, category, *, username=None, user=None, page=None):
        self.client.force_authenticate(user=user)
        url = self.events_url(category, username=username)
        if page is not None:
            url = f"{url}&page={page}"
        return self.client.get(url)

    def test_statistics_match_all_three_event_lists_and_club_counts(self):
        target_club = self.create_hub(owner=self.target, creator=self.target)
        self.add_membership(
            target_club,
            self.target,
            HubMembership.Role.OWNER,
        )
        organized = self.create_event(target_club, created_by=self.manager)
        individually_organized = self.create_event(
            None,
            created_by=self.target,
            organising_user=self.target,
        )
        joined_club = self.create_hub()
        self.add_membership(
            joined_club,
            self.target,
            HubMembership.Role.MEMBER,
        )
        pending_club = self.create_hub()
        self.add_membership(
            pending_club,
            self.target,
            HubMembership.Role.MEMBER,
            HubMembership.Status.PENDING,
        )
        rejected_club = self.create_hub()
        self.add_membership(
            rejected_club,
            self.target,
            HubMembership.Role.MEMBER,
            HubMembership.Status.REJECTED,
        )
        inactive_club = self.create_hub(
            creator=self.target,
            is_active=False,
        )
        self.add_membership(
            inactive_club,
            self.target,
            HubMembership.Role.OWNER,
        )
        nonpublic_club = self.create_hub(
            creator=self.target,
            visibility="private",
        )
        self.create_hub(creator=self.target)
        non_club_hub = self.create_hub(
            creator=self.target,
            hub_type=Hub.HubType.COMMUNITY,
        )
        self.add_membership(
            non_club_hub,
            self.target,
            HubMembership.Role.OWNER,
        )

        registered_hub = self.create_hub()
        registered_event = self.create_event(registered_hub)
        self.create_registration(registered_event)

        attended_hub = self.create_hub()
        attended_event = self.create_event(attended_hub)
        attended_registration = self.create_registration(attended_event)
        EventAttendance.objects.create(
            registration=attended_registration,
            verified_by=self.manager,
        )
        attended_registration.status = EventRegistration.Status.CANCELLED
        attended_registration.save(update_fields=["status"])

        self.create_event(
            self.create_hub(),
            created_by=self.target,
        )

        self.client.force_authenticate(user=self.target)
        overview = self.client.get(
            f"/api/accounts/profile/{self.target.username}/"
        )

        self.assertEqual(overview.status_code, status.HTTP_200_OK)
        statistics = overview.data["statistics"]
        self.assertEqual(statistics["events_registered"], 1)
        self.assertEqual(statistics["events_attended"], 1)
        self.assertEqual(statistics["events_organized"], 2)
        self.assertEqual(statistics["clubs_joined"], 2)
        self.assertEqual(statistics["clubs_created"], 2)

        self.client.force_authenticate(user=self.viewer)
        public_overview = self.client.get(
            f"/api/accounts/profile/{self.target.username}/"
        )
        self.assertEqual(public_overview.status_code, status.HTTP_200_OK)
        self.assertEqual(public_overview.data["statistics"], statistics)

        expected = {
            "registered": {str(registered_event.id)},
            "attended": {str(attended_event.id)},
            "organized": {str(organized.id), str(individually_organized.id)},
        }
        count_keys = {
            "registered": "events_registered",
            "attended": "events_attended",
            "organized": "events_organized",
        }
        for category, event_ids in expected.items():
            response = self.client.get(self.events_url(category))
            self.assertEqual(response.status_code, status.HTTP_200_OK)
            self.assertEqual(
                {item["id"] for item in response.data["results"]},
                event_ids,
            )
            self.assertEqual(
                response.data["count"],
                statistics[count_keys[category]],
            )

    def test_registered_excludes_cancelled_registrations_and_ineligible_events(self):
        hub = self.create_hub()
        registered = self.create_event(hub)
        cancelled_registration_event = self.create_event(hub)
        completed = self.create_event(
            hub,
            event_status=Event.Status.COMPLETED,
        )
        ineligible_events = [
            self.create_event(hub, event_status=Event.Status.DRAFT),
            self.create_event(
                hub,
                event_status=Event.Status.CANCELLED,
            ),
            self.create_event(
                hub,
                moderation_status=Event.ModerationStatus.PENDING,
            ),
            self.create_event(
                hub,
                moderation_status=Event.ModerationStatus.REJECTED,
            ),
        ]
        self.create_registration(registered)
        self.create_registration(
            cancelled_registration_event,
            registration_status=EventRegistration.Status.CANCELLED,
        )
        self.create_registration(completed)
        for event in ineligible_events:
            self.create_registration(event)

        response = self.request_events("registered")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 2)
        self.assertEqual(
            {item["id"] for item in response.data["results"]},
            {str(registered.id), str(completed.id)},
        )

    def test_attended_requires_attendance_and_survives_registration_cancellation(self):
        hub = self.create_hub()
        unverified = self.create_event(hub)
        verified = self.create_event(hub, event_status=Event.Status.COMPLETED)
        unverified_registration = self.create_registration(unverified)
        verified_registration = self.create_registration(verified)
        EventAttendance.objects.create(
            registration=verified_registration,
            verified_by=self.manager,
        )
        verified_registration.status = EventRegistration.Status.CANCELLED
        verified_registration.save(update_fields=["status"])

        response = self.request_events("attended")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(
            response.data["results"][0]["id"],
            str(verified.id),
        )
        self.assertNotEqual(
            response.data["results"][0]["id"],
            str(unverified_registration.event_id),
        )

    def test_organized_requires_current_approved_manager_membership(self):
        qualifying = []
        for index, role in enumerate((
            HubMembership.Role.OWNER,
            HubMembership.Role.ADMIN,
            HubMembership.Role.EDITOR,
        )):
            hub = self.create_hub()
            self.add_membership(hub, self.target, role)
            qualifying.append(self.create_event(
                hub,
                event_status=(
                    Event.Status.COMPLETED
                    if index == 2
                    else Event.Status.PUBLISHED
                ),
            ))

        excluded_hubs = [
            (HubMembership.Role.MEMBER, HubMembership.Status.APPROVED),
            (HubMembership.Role.ADMIN, HubMembership.Status.PENDING),
            (HubMembership.Role.EDITOR, HubMembership.Status.REJECTED),
        ]
        for role, membership_status in excluded_hubs:
            hub = self.create_hub()
            self.add_membership(
                hub,
                self.target,
                role,
                membership_status,
            )
            self.create_event(hub)

        former_manager_hub = self.create_hub()
        former_membership = self.add_membership(
            former_manager_hub,
            self.target,
            HubMembership.Role.ADMIN,
        )
        former_membership.role = HubMembership.Role.MEMBER
        former_membership.save(update_fields=["role"])
        self.create_event(former_manager_hub)

        creator_only_hub = self.create_hub()
        self.create_event(creator_only_hub, created_by=self.target)

        response = self.request_events("organized")

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data["count"], 3)
        self.assertEqual(
            {item["id"] for item in response.data["results"]},
            {str(event.id) for event in qualifying},
        )

    def test_all_categories_exclude_inactive_and_nonpublic_hubs(self):
        eligible_hub = self.create_hub()
        self.add_membership(
            eligible_hub,
            self.target,
            HubMembership.Role.OWNER,
        )
        eligible_event = self.create_event(eligible_hub)

        inactive_hub = self.create_hub(is_active=False)
        self.add_membership(
            inactive_hub,
            self.target,
            HubMembership.Role.OWNER,
        )
        inactive_event = self.create_event(inactive_hub)

        nonpublic_hub = self.create_hub(visibility="private")
        self.add_membership(
            nonpublic_hub,
            self.target,
            HubMembership.Role.OWNER,
        )
        nonpublic_event = self.create_event(nonpublic_hub)

        for event in (eligible_event, inactive_event, nonpublic_event):
            registration = self.create_registration(event)
            EventAttendance.objects.create(
                registration=registration,
                verified_by=self.manager,
            )

        for category in ("registered", "attended", "organized"):
            with self.subTest(category=category):
                response = self.request_events(category)
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                self.assertEqual(response.data["count"], 1)
                self.assertEqual(
                    response.data["results"][0]["id"],
                    str(eligible_event.id),
                )

    def test_owner_and_public_visitors_receive_same_eligible_event_list(self):
        hub = self.create_hub()
        self.add_membership(hub, self.target, HubMembership.Role.OWNER)
        event_ids = []
        for event_status in (
            Event.Status.PUBLISHED,
            Event.Status.COMPLETED,
            Event.Status.CANCELLED,
            Event.Status.DRAFT,
        ):
            event = self.create_event(hub, event_status=event_status)
            registration = self.create_registration(event)
            EventAttendance.objects.create(
                registration=registration,
                verified_by=self.manager,
            )
            event_ids.append(event)

        for category in ("registered", "attended", "organized"):
            with self.subTest(category=category):
                anonymous = self.request_events(category)
                owner = self.request_events(category, user=self.target)

                self.assertEqual(anonymous.status_code, status.HTTP_200_OK)
                self.assertEqual(owner.status_code, status.HTTP_200_OK)
                self.assertEqual(
                    [item["id"] for item in anonymous.data["results"]],
                    [item["id"] for item in owner.data["results"]],
                )
                self.assertEqual(
                    [item["id"] for item in owner.data["results"]],
                    [str(event_ids[0].id), str(event_ids[1].id)],
                )

    def test_private_profile_is_owner_only_and_invalid_category_is_bad_request(self):
        self.target.profile.visibility = Profile.Visibility.PRIVATE
        self.target.profile.save(update_fields=["visibility"])
        hub = self.create_hub()
        self.create_registration(self.create_event(hub))

        anonymous = self.request_events("registered")
        other_user = self.request_events(
            "registered",
            user=self.viewer,
        )
        owner = self.request_events("registered", user=self.target)
        invalid_category = self.request_events(
            "not-a-category",
            username=self.viewer.username,
        )

        self.assertEqual(anonymous.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(other_user.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(owner.status_code, status.HTTP_200_OK)
        self.assertEqual(invalid_category.status_code, status.HTTP_400_BAD_REQUEST)

    def test_profile_event_pagination_and_serialization_are_safe(self):
        hub = self.create_hub()
        events = [
            self.create_event(
                hub,
                created_by=self.manager,
                online_join_url="https://example.com/secret",
            )
            for _ in range(11)
        ]
        for event in events:
            self.create_registration(event)

        first_page = self.request_events("registered", page=1)
        second_page = self.request_events("registered", page=2)

        self.assertEqual(first_page.status_code, status.HTTP_200_OK)
        self.assertEqual(first_page.data["count"], 11)
        self.assertEqual(len(first_page.data["results"]), 10)
        self.assertEqual(first_page.data["next"], 2)
        self.assertIsNone(first_page.data["previous"])
        self.assertEqual(len(second_page.data["results"]), 1)
        self.assertIsNone(second_page.data["next"])
        self.assertEqual(second_page.data["previous"], 1)
        expected_ids = [
            str(event.id)
            for event in sorted(
                events,
                key=lambda event: (event.starts_at, str(event.id)),
            )
        ]
        self.assertEqual(
            [
                item["id"]
                for item in first_page.data["results"]
                + second_page.data["results"]
            ],
            expected_ids,
        )

        event_data = first_page.data["results"][0]
        self.assertEqual(
            set(event_data),
            {
                "id",
                "title",
                "category",
                "starts_at",
                "ends_at",
                "format",
                "venue_name",
                "city",
                "status",
                "organising_hub",
                "organiser_type",
                "organising_user_username",
            },
        )
        self.assertEqual(
            set(event_data["organising_hub"]),
            {"id", "name", "slug", "hub_type", "city"},
        )
        self.assertNotIn("online_join_url", event_data)
        self.assertNotIn("created_by", event_data)
        self.assertNotIn("created_by_username", event_data)
        self.assertNotIn("review_notes", event_data)
        self.assertNotIn("organiser_contact_name", event_data)
        self.assertNotIn("owner", event_data["organising_hub"])
        self.assertNotIn("contact_email", event_data["organising_hub"])
