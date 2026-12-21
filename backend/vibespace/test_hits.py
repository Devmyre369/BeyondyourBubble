from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
import re
from threading import Barrier
from unittest import skipIf
from unittest.mock import patch

from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import close_old_connections, connection
from django.test import TransactionTestCase
from django.test.utils import CaptureQueriesContext
from PIL import Image
from rest_framework import status
from rest_framework.test import APIClient

from accounts.models import Profile, User
from vibespace.models import Moment, SavedContent, Vibe


class VibeSpaceHitAPITests(TransactionTestCase):

    def setUp(self):
        self.author = self.create_user("hit_author")
        self.viewer = self.create_user("hit_viewer")
        self.private_author = self.create_user("private_hit_author")
        self.create_profile(self.author, Profile.Visibility.PUBLIC)
        self.create_profile(self.viewer, Profile.Visibility.PUBLIC)
        self.create_profile(self.private_author, Profile.Visibility.PRIVATE)

        self.vibe = Vibe.objects.create(
            author=self.author,
            text="A public Vibe for Hit tests.",
        )
        self.moment = Moment.objects.create(
            author=self.author,
            image_url="https://example.com/hit-test.png",
            caption="A public Moment for Hit tests.",
        )
        self.private_vibe = Vibe.objects.create(
            author=self.private_author,
            text="A private Vibe.",
        )
        self.private_moment = Moment.objects.create(
            author=self.private_author,
            image_url="https://example.com/private-hit-test.png",
            caption="A private Moment.",
        )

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

    def hit_url(self, content_type, content_id):
        return f"/api/vibespace/{content_type}/{content_id}/hit/"

    def create_test_image(self):
        buffer = BytesIO()
        Image.new("RGB", (10, 10), "green").save(buffer, format="PNG")
        return SimpleUploadedFile(
            "hit-test.png",
            buffer.getvalue(),
            content_type="image/png",
        )

    def test_new_vibes_and_moments_start_with_zero_hits(self):
        self.assertEqual(self.vibe.hit_count, 0)
        self.assertEqual(self.moment.hit_count, 0)

    def test_hit_counts_are_exposed_across_post_retrieval_apis(self):
        Vibe.objects.filter(pk=self.vibe.pk).update(hit_count=3)
        Moment.objects.filter(pk=self.moment.pk).update(hit_count=5)

        client = APIClient()
        client.force_authenticate(user=self.viewer)

        vibe_detail = client.get(
            f"/api/vibespace/vibes/{self.vibe.id}/"
        )
        moment_detail = client.get(
            f"/api/vibespace/moments/{self.moment.id}/"
        )
        vibe_list = client.get("/api/vibespace/vibes/")
        moment_list = client.get("/api/vibespace/moments/")
        feed = client.get("/api/vibespace/feed/")
        profile_posts = client.get(
            "/api/vibespace/profiles/hit_author/posts/?page=1"
        )
        SavedContent.objects.create(user=self.viewer, vibe=self.vibe)
        SavedContent.objects.create(user=self.viewer, moment=self.moment)
        saved_feed = client.get("/api/vibespace/saved/feed/")
        search = client.get(
            "/api/search/?q=Hit%20tests&category=posts"
        )

        self.assertEqual(vibe_detail.data["hit_count"], 3)
        self.assertEqual(moment_detail.data["hit_count"], 5)
        self.assertEqual(vibe_list.data[0]["hit_count"], 3)
        self.assertEqual(moment_list.data[0]["hit_count"], 5)

        expected = {
            ("vibe", str(self.vibe.id)): 3,
            ("moment", str(self.moment.id)): 5,
        }
        for response in (feed, profile_posts, saved_feed):
            self.assertEqual(response.status_code, status.HTTP_200_OK)
            actual = {
                (item["content_type"], str(item["id"])): item["hit_count"]
                for item in response.data["results"]
            }
            self.assertEqual(actual, expected)

        self.assertEqual(search.status_code, status.HTTP_200_OK)
        search_counts = {
            (item["content_type"], str(item["id"])): item["hit_count"]
            for item in search.data["results"]["posts"]
        }
        self.assertEqual(search_counts, expected)

    def test_post_increments_each_content_type_and_repeated_posts_count_again(self):
        client = APIClient()
        client.force_authenticate(user=self.viewer)

        for content_type, content in (
            ("vibe", self.vibe),
            ("moment", self.moment),
        ):
            with self.subTest(content_type=content_type):
                url = self.hit_url(content_type, content.id)
                for expected_count in (1, 2):
                    response = client.post(url)
                    self.assertEqual(response.status_code, status.HTTP_200_OK)
                    self.assertEqual(response.data, {"hit_count": expected_count})
                    content.refresh_from_db()
                    self.assertEqual(content.hit_count, expected_count)

    def test_authenticated_authors_do_not_count_their_own_views(self):
        client = APIClient()
        client.force_authenticate(user=self.author)

        for content_type, content in (
            ("vibe", self.vibe),
            ("moment", self.moment),
        ):
            with self.subTest(content_type=content_type):
                response = client.post(self.hit_url(content_type, content.id))
                self.assertEqual(response.status_code, status.HTTP_200_OK)
                self.assertEqual(response.data, {"hit_count": 0})
                content.refresh_from_db()
                self.assertEqual(content.hit_count, 0)

    def test_anonymous_viewers_can_record_hits_on_public_content(self):
        client = APIClient()

        vibe_response = client.post(self.hit_url("vibe", self.vibe.id))
        moment_response = client.post(
            self.hit_url("moment", self.moment.id)
        )

        self.assertEqual(vibe_response.status_code, status.HTTP_200_OK)
        self.assertEqual(vibe_response.data, {"hit_count": 1})
        self.assertEqual(moment_response.status_code, status.HTTP_200_OK)
        self.assertEqual(moment_response.data, {"hit_count": 1})
        self.vibe.refresh_from_db()
        self.moment.refresh_from_db()
        self.assertEqual(self.vibe.hit_count, 1)
        self.assertEqual(self.moment.hit_count, 1)

    def test_nonowners_cannot_record_hits_on_private_profile_content(self):
        client = APIClient()

        for content_type, content in (
            ("vibe", self.private_vibe),
            ("moment", self.private_moment),
        ):
            with self.subTest(content_type=content_type, viewer="anonymous"):
                response = client.post(self.hit_url(content_type, content.id))
                self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

        client.force_authenticate(user=self.viewer)
        for content_type, content in (
            ("vibe", self.private_vibe),
            ("moment", self.private_moment),
        ):
            with self.subTest(content_type=content_type, viewer="other user"):
                response = client.post(self.hit_url(content_type, content.id))
                self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
                content.refresh_from_db()
                self.assertEqual(content.hit_count, 0)

    def test_get_requests_do_not_increment_hits(self):
        client = APIClient()
        client.force_authenticate(user=self.viewer)

        for content_type, content in (
            ("vibe", self.vibe),
            ("moment", self.moment),
        ):
            with self.subTest(content_type=content_type):
                response = client.get(self.hit_url(content_type, content.id))
                self.assertEqual(
                    response.status_code,
                    status.HTTP_405_METHOD_NOT_ALLOWED,
                )
                content.refresh_from_db()
                self.assertEqual(content.hit_count, 0)

        client.get("/api/vibespace/vibes/")
        client.get("/api/vibespace/moments/")
        self.vibe.refresh_from_db()
        self.moment.refresh_from_db()
        self.assertEqual(self.vibe.hit_count, 0)
        self.assertEqual(self.moment.hit_count, 0)

    def test_hit_increment_is_a_database_side_atomic_update(self):
        client = APIClient()
        client.force_authenticate(user=self.viewer)

        with CaptureQueriesContext(connection) as queries:
            response = client.post(self.hit_url("vibe", self.vibe.id))

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        updates = [
            query["sql"]
            for query in queries
            if query["sql"].lstrip().upper().startswith("UPDATE")
            and "hit_count" in query["sql"]
        ]
        self.assertTrue(updates)
        self.assertRegex(
            updates[0],
            re.compile(r'"hit_count"\s*=\s*\([^)]*hit_count[^)]*\+\s*1', re.I),
        )
        self.vibe.refresh_from_db()
        self.assertEqual(self.vibe.hit_count, 1)

    def test_create_and_update_requests_cannot_set_hit_count(self):
        client = APIClient()
        client.force_authenticate(user=self.author)

        vibe_response = client.post(
            "/api/vibespace/vibes/",
            {"text": "Serializer read-only test", "hit_count": 99},
            format="json",
        )
        self.assertEqual(vibe_response.status_code, status.HTTP_201_CREATED)
        vibe = Vibe.objects.get(id=vibe_response.data["id"])
        self.assertEqual(vibe.hit_count, 0)

        with patch("vibespace.views.upload_moment_image") as upload:
            upload.return_value = {
                "image_url": "https://example.com/new-hit-test.png",
                "cloudinary_public_id": "byb/test/new-hit-test",
            }
            moment_response = client.post(
                "/api/vibespace/moments/",
                {
                    "caption": "Serializer read-only test",
                    "hit_count": 99,
                    "image": self.create_test_image(),
                },
                format="multipart",
            )
        self.assertEqual(moment_response.status_code, status.HTTP_201_CREATED)
        moment = Moment.objects.get(id=moment_response.data["moment"]["id"])
        self.assertEqual(moment.hit_count, 0)

        vibe_update = client.patch(
            f"/api/vibespace/vibes/{vibe.id}/",
            {"hit_count": 101},
            format="json",
        )
        moment_update = client.patch(
            f"/api/vibespace/moments/{moment.id}/",
            {"hit_count": 101},
            format="json",
        )
        self.assertEqual(vibe_update.status_code, status.HTTP_200_OK)
        self.assertEqual(moment_update.status_code, status.HTTP_200_OK)
        vibe.refresh_from_db()
        moment.refresh_from_db()
        self.assertEqual(vibe.hit_count, 0)
        self.assertEqual(moment.hit_count, 0)

    @skipIf(
        connection.vendor == "sqlite",
        "SQLite shared in-memory test databases lock concurrent writers.",
    )
    def test_concurrent_posts_use_atomic_increments(self):
        number_of_requests = 4
        start = Barrier(number_of_requests)

        def record_hit(_):
            close_old_connections()
            client = APIClient()
            client.force_authenticate(user=self.viewer)
            start.wait()
            response = client.post(self.hit_url("vibe", self.vibe.id))
            close_old_connections()
            return response.status_code

        with ThreadPoolExecutor(max_workers=number_of_requests) as executor:
            results = list(executor.map(record_hit, range(number_of_requests)))

        self.assertEqual(results, [status.HTTP_200_OK] * number_of_requests)
        self.vibe.refresh_from_db()
        self.assertEqual(self.vibe.hit_count, number_of_requests)
