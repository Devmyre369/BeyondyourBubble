
import re
from urllib.parse import urlparse
from collections.abc import Mapping

from rest_framework import serializers
from django.utils import timezone

from accounts.models import Profile
from hubs.models import Hub

from .models import (
    Event,
    EventAttendance,
    EventModerationReview,
    EventRegistration,
    EventReport,
)
from .permissions import can_create_individual_event
def _validate_event_coordinates(attrs, instance=None):
    """
    Validate optional event coordinates.

    Existing events without coordinates remain valid.
    Updates may omit either field when retaining its existing value.
    Both coordinates must be supplied together or cleared together.
    """
    latitude = (
        attrs["venue_latitude"]
        if "venue_latitude" in attrs
        else getattr(instance, "venue_latitude", None)
    )

    longitude = (
        attrs["venue_longitude"]
        if "venue_longitude" in attrs
        else getattr(instance, "venue_longitude", None)
    )

    if (latitude is None) != (longitude is None):
        raise serializers.ValidationError({
            "venue_latitude": (
                "Latitude and longitude must both be provided or both be empty."
            )
        })

    if latitude is not None and not -90 <= latitude <= 90:
        raise serializers.ValidationError({
            "venue_latitude": "Latitude must be between -90 and 90."
        })

    if longitude is not None and not -180 <= longitude <= 180:
        raise serializers.ValidationError({
            "venue_longitude": "Longitude must be between -180 and 180."
        })

    return attrs



class EventModerationHistorySerializer(serializers.ModelSerializer):
    reviewer_username = serializers.CharField(
        source="reviewer.username",
        read_only=True,
        allow_null=True,
    )

    class Meta:
        model = EventModerationReview
        fields = [
            "id",
            "decision",
            "review_category",
            "review_notes",
            "reviewed_at",
            "reviewer_username",
        ]
        read_only_fields = fields


class EventChoiceSerializer(serializers.ModelSerializer):
    """
    Events available for association with VibeSpace content.
    """

    class Meta:
        model = Event
        fields = [
            "id",
            "title",
            "starts_at",
            "venue_name",
            "city",
            "status",
        ]
        read_only_fields = fields


class ProfileEventCategoryQuerySerializer(serializers.Serializer):
    category = serializers.ChoiceField(
        choices=("registered", "attended", "organized"),
    )


class ProfileEventHubSerializer(serializers.ModelSerializer):
    class Meta:
        model = Hub
        fields = ["id", "name", "slug", "hub_type", "city"]
        read_only_fields = fields


class ProfileEventSerializer(serializers.ModelSerializer):
    organising_hub = ProfileEventHubSerializer(read_only=True)
    organiser_type = serializers.SerializerMethodField()
    organising_user_username = serializers.SerializerMethodField()

    class Meta:
        model = Event
        fields = [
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
        ]
        read_only_fields = fields

    def get_organiser_type(self, instance):
        return "club" if instance.organising_hub_id else "individual"

    def get_organising_user_username(self, instance):
        user = instance.organising_user
        profile = getattr(user, "profile", None) if user else None
        if not user or not user.is_active or not user.email_verified or not profile:
            return None

        if profile.visibility != Profile.Visibility.PUBLIC:
            request = self.context.get("request")
            if not request or not request.user.is_authenticated or request.user.pk != user.pk:
                return None

        return user.username


class EventSubmissionSerializer(serializers.ModelSerializer):
    """
    Validates event submissions made on behalf of a BYB Hub.

    Organiser contact details are collected for private BYB moderation
    and are never returned in the submission response.
    """

    hub_id = serializers.UUIDField(write_only=True, required=False)
    organiser_type = serializers.ChoiceField(
        choices=("individual",), write_only=True, required=False,
    )

    organiser_contact_name = serializers.CharField(
        max_length=150,
        required=True,
        trim_whitespace=True,
    )

    organiser_designation = serializers.CharField(
        max_length=100,
        required=True,
        trim_whitespace=True,
    )

    organiser_phone = serializers.CharField(
        max_length=20,
        required=True,
        trim_whitespace=True,
    )

    organiser_whatsapp = serializers.CharField(
        max_length=20,
        required=False,
        allow_blank=True,
        default="",
        trim_whitespace=True,
    )

    organiser_email = serializers.EmailField(
        required=False,
        allow_blank=True,
        default="",
    )

    organiser_contact_consent = serializers.BooleanField(
        required=True,
    )

    class Meta:
        model = Event
        fields = [
            "id",
            "hub_id",
            "organiser_type",
            "title",
            "description",
            "category",
            "cover_image_url",
            "starts_at",
            "ends_at",
            "format",
            "venue_name",
            "venue_address",
            "city",
            "venue_latitude",
            "venue_longitude",
            "online_join_url",
            "online_access_instructions",
            "organiser_contact_name",
            "organiser_designation",
            "organiser_phone",
            "organiser_whatsapp",
            "organiser_email",
            "organiser_contact_consent",
        ]
        read_only_fields = ["id"]
        extra_kwargs = {
            "organiser_contact_name": {"write_only": True},
            "organiser_designation": {"write_only": True},
            "organiser_phone": {"write_only": True},
            "organiser_whatsapp": {"write_only": True},
            "organiser_email": {"write_only": True},
            "organiser_contact_consent": {"write_only": True},
        }

    @staticmethod
    def validate_phone_number(value):
        """
        Accepts international phone numbers with common formatting.

        The number must contain between 7 and 15 digits.
        """
        digits = re.sub(r"\D", "", value)

        if not 7 <= len(digits) <= 15:
            raise serializers.ValidationError(
                "Enter a valid phone number containing 7 to 15 digits."
            )

        if not re.fullmatch(r"\+?[0-9\s().-]+", value):
            raise serializers.ValidationError(
                "Use only digits, spaces, +, parentheses, dots or hyphens."
            )

        if "+" in value and not value.startswith("+"):
            raise serializers.ValidationError(
                "The + country-code prefix must appear at the beginning."
            )

        return value

    def validate_organiser_phone(self, value):
        return self.validate_phone_number(value)

    def validate_organiser_whatsapp(self, value):
        if not value:
            return value

        return self.validate_phone_number(value)

    def validate_hub_id(self, value):
        try:
            hub = Hub.objects.get(
                id=value,
                is_active=True,
            )
        except Hub.DoesNotExist:
            raise serializers.ValidationError(
                "The selected Hub does not exist or is inactive."
            )

        self.context["organising_hub"] = hub
        return value

    def validate(self, attrs):
        is_hub_event = "hub_id" in attrs
        is_individual_event = attrs.get("organiser_type") == "individual"

        if is_hub_event == is_individual_event:
            raise serializers.ValidationError({
                "organiser_type": "Choose exactly one organiser: a Club or yourself.",
            })

        user = self.context["request"].user

        if is_individual_event and not can_create_individual_event(user=user):
            raise serializers.ValidationError({
                "organiser_type": (
                    "Individual Event hosting requires an active account, "
                    "verified email, and completed onboarding."
                ),
            })

        starts_at = attrs.get("starts_at")
        ends_at = attrs.get("ends_at")
        event_format = attrs.get("format")

        if not starts_at:
            raise serializers.ValidationError({
                "starts_at": "Event start date and time are required."
            })

        if not ends_at:
            raise serializers.ValidationError({
                "ends_at": "Event end date and time are required."
            })

        if ends_at <= starts_at:
            raise serializers.ValidationError({
                "ends_at": "Event end must be after its start."
            })

        if starts_at <= timezone.now():
            raise serializers.ValidationError({
                "starts_at": "New events must start in the future."
            })

        # Organiser contact verification requirements.
        if not attrs.get("organiser_contact_name", "").strip():
            raise serializers.ValidationError({
                "organiser_contact_name": "Organiser contact name is required."
            })

        if not attrs.get("organiser_designation", "").strip():
            raise serializers.ValidationError({
                "organiser_designation": "Organiser designation is required."
            })

        if not attrs.get("organiser_phone", "").strip():
            raise serializers.ValidationError({
                "organiser_phone": "Organiser phone number is required."
            })

        if attrs.get("organiser_contact_consent") is not True:
            raise serializers.ValidationError({
                "organiser_contact_consent": (
                    "Consent is required for BYB to contact the organiser "
                    "to verify the event."
                )
            })

        venue_name = attrs.get("venue_name", "").strip()
        venue_address = attrs.get("venue_address", "").strip()
        city = attrs.get("city", "").strip()
        online_join_url = attrs.get("online_join_url", "").strip()

        if event_format in [
            Event.Format.OFFLINE,
            Event.Format.HYBRID,
        ]:
            missing_fields = {}

            if not venue_name:
                missing_fields["venue_name"] = (
                    "Venue name is required for offline and hybrid events."
                )

            if not venue_address:
                missing_fields["venue_address"] = (
                    "Venue address is required for offline and hybrid events."
                )

            if not city:
                missing_fields["city"] = (
                    "City is required for offline and hybrid events."
                )

            if missing_fields:
                raise serializers.ValidationError(missing_fields)

        if event_format in [
            Event.Format.ONLINE,
            Event.Format.HYBRID,
        ]:
            if not online_join_url:
                raise serializers.ValidationError({
                    "online_join_url": (
                        "An online joining URL is required "
                        "for online and hybrid events."
                    )
                })

        _validate_event_coordinates(attrs)

        return attrs
    def create(self, validated_data):
        from events.services.event_service import create_event

        validated_data.pop("hub_id", None)
        validated_data.pop("organiser_type", None)

        return create_event(
            hub=self.context.get("organising_hub"),
            user=self.context["request"].user,
            validated_data=validated_data,
        )


class CommunityEventSubmissionSerializer(serializers.Serializer):
    title = serializers.CharField(max_length=200)
    description = serializers.CharField(required=False, allow_blank=True)
    category = serializers.ChoiceField(
        choices=Event.Category.choices,
        default=Event.Category.OTHER,
    )
    starts_at = serializers.DateTimeField()
    ends_at = serializers.DateTimeField()
    format = serializers.ChoiceField(choices=Event.Format.choices)
    venue_name = serializers.CharField(max_length=200, required=False, allow_blank=True)
    venue_address = serializers.CharField(required=False, allow_blank=True)
    city = serializers.CharField(max_length=100, required=False, allow_blank=True)
    venue_latitude = serializers.DecimalField(
        max_digits=9, decimal_places=6, required=False, allow_null=True,
    )
    venue_longitude = serializers.DecimalField(
        max_digits=9, decimal_places=6, required=False, allow_null=True,
    )
    online_join_url = serializers.URLField(max_length=500, required=False, allow_blank=True)
    external_organiser_name = serializers.CharField(max_length=200)
    external_organiser_url = serializers.URLField(max_length=500, required=False, allow_blank=True)
    official_source_url = serializers.URLField(max_length=500)
    registration_mode = serializers.ChoiceField(choices=Event.RegistrationMode.choices)
    external_registration_url = serializers.URLField(max_length=500, required=False, allow_blank=True)
    share_submitter_attribution = serializers.BooleanField(default=False)
    caption = serializers.CharField(max_length=500, required=False, allow_blank=True)

    def validate(self, attrs):
        user = self.context["request"].user

        if not (
            user.is_authenticated
            and user.is_active
            and user.email_verified
            and user.onboarding_completed
        ):
            raise serializers.ValidationError(
                "Community Event submission requires an active account, verified email, and completed onboarding."
            )

        if attrs["ends_at"] <= attrs["starts_at"] or attrs["starts_at"] <= timezone.now():
            raise serializers.ValidationError({
                "starts_at": "Choose a future start and an end after the start."
            })

        if attrs["registration_mode"] == Event.RegistrationMode.EXTERNAL:
            if not attrs.get("external_registration_url"):
                raise serializers.ValidationError({
                    "external_registration_url": "External registration requires an official URL."
                })
        elif attrs.get("external_registration_url"):
            raise serializers.ValidationError({
                "external_registration_url": "Only external registration mode accepts this URL."
            })

        for field in (
            "official_source_url",
            "external_organiser_url",
            "external_registration_url",
        ):
            value = attrs.get(field)
            if value and urlparse(value).scheme.lower() not in {"http", "https"}:
                raise serializers.ValidationError({
                    field: "Use an HTTP or HTTPS URL."
                })

        if attrs["format"] in (Event.Format.OFFLINE, Event.Format.HYBRID):
            if not all(
                attrs.get(field, "").strip()
                for field in ("venue_name", "venue_address", "city")
            ):
                raise serializers.ValidationError(
                    "Venue name, address, and city are required for offline or hybrid Events."
                )

        if attrs["format"] in (Event.Format.ONLINE, Event.Format.HYBRID):
            if not attrs.get("online_join_url"):
                raise serializers.ValidationError({
                    "online_join_url": "An online joining URL is required."
                })

        _validate_event_coordinates(attrs)

        return attrs


class EventDiscoverySerializer(serializers.ModelSerializer):
    """
    Public representation of an approved event.

    Organiser contact details are deliberately excluded.
    Online joining details are only visible to eligible participants,
    Hub event managers, and BYB staff.
    """

    organising_hub_name = serializers.CharField(
        source="organising_hub.name",
        read_only=True,
        allow_null=True,
    )
    organising_hub_logo = serializers.SerializerMethodField()

    organising_user = serializers.PrimaryKeyRelatedField(
        read_only=True,
        allow_null=True,
    )
    organising_user_username = serializers.SerializerMethodField()
    organising_user_profile_picture = serializers.SerializerMethodField()

    created_by_username = serializers.CharField(
        source="created_by.username",
        read_only=True,
    )
    submitted_by_username = serializers.SerializerMethodField()
    organiser_type = serializers.CharField(
        source="organiser_kind",
        read_only=True,
    )

    is_registered = serializers.BooleanField(read_only=True)

    class Meta:
        model = Event
        fields = [
            "id",
            "title",
            "description",
            "category",
            "cover_image_url",
            "starts_at",
            "ends_at",
            "format",
            "venue_name",
            "venue_address",
            "city",
            "venue_latitude",
            "venue_longitude",
            "online_join_url",
            "online_access_instructions",
            "status",
            "is_registered",
            "organising_hub",
            "organising_hub_name",
            "organising_hub_logo",
            "organiser_type",
            "organising_user",
            "organising_user_username",
            "organising_user_profile_picture",
            "created_by_username",
            "organiser_kind",
            "submission_source",
            "external_organiser_name",
            "external_organiser_url",
            "official_source_url",
            "share_submitter_attribution",
            "submitted_by_username",
            "registration_mode",
            "external_registration_url",
            "created_at",
        ]
        read_only_fields = fields

    def get_organising_hub_logo(self, instance):
        hub = instance.organising_hub
        if hub is None or not hub.logo:
            return None
        return hub.logo

    def get_submitted_by_username(self, instance):
        if not instance.share_submitter_attribution:
            return None
        return instance.created_by.username

    def get_organising_user_username(self, instance):
        user = instance.organising_user

        if user is None or not user.is_active or not user.email_verified:
            return None

        profile = getattr(user, "profile", None)
        if profile is None or profile.visibility != Profile.Visibility.PUBLIC:
            return None

        return user.username

    def get_organising_user_profile_picture(self, instance):
        user = instance.organising_user

        if user is None or not user.is_active or not user.email_verified:
            return None

        profile = getattr(user, "profile", None)
        if profile is None or profile.visibility != Profile.Visibility.PUBLIC:
            return None

        return profile.profile_picture or None

    def to_representation(self, instance):
        data = super().to_representation(instance)

        request = self.context.get("request")
        user = getattr(request, "user", None)

        private_access = bool(
            getattr(instance, "is_registered", False)
            or getattr(instance, "can_manage_event", False)
            or (user and user.is_authenticated and user.is_staff)
        )

        if not private_access:
            data.pop("online_join_url", None)
            data.pop("online_access_instructions", None)

        if instance.registration_mode != Event.RegistrationMode.EXTERNAL:
            data.pop("external_registration_url", None)

        if not instance.share_submitter_attribution:
            data.pop("created_by_username", None)

        return data


class HubEventManagementSerializer(serializers.ModelSerializer):
    """
    Event details visible to eligible managers of its organising Hub.

    Organiser contact details remain restricted to BYB staff.
    """

    organising_hub_name = serializers.CharField(
        source="organising_hub.name",
        read_only=True,
        allow_null=True,
    )

    organiser_type = serializers.SerializerMethodField()
    organising_user = serializers.PrimaryKeyRelatedField(read_only=True, allow_null=True)
    organising_user_username = serializers.CharField(
        source="organising_user.username", read_only=True, allow_null=True,
    )

    created_by_username = serializers.CharField(
        source="created_by.username",
        read_only=True,
    )

    reviewed_by_username = serializers.CharField(
        source="reviewed_by.username",
        read_only=True,
        allow_null=True,
    )

    moderation_history = EventModerationHistorySerializer(
        many=True,
        read_only=True,
    )

    class Meta:
        model = Event
        fields = [
            "id",
            "title",
            "description",
            "category",
            "cover_image_url",
            "starts_at",
            "ends_at",
            "format",
            "venue_name",
            "venue_address",
            "city",
            "venue_latitude",
            "venue_longitude",
            "online_join_url",
            "online_access_instructions",
            "status",
            "moderation_status",
            "organising_hub",
            "organising_hub_name",
            "organiser_type",
            "organising_user",
            "organising_user_username",
            "created_by",
            "created_by_username",
            "reviewed_by",
            "reviewed_by_username",
            "review_notes",
            "review_category",
            "reviewed_at",
            "created_at",
            "updated_at",
            "moderation_history",
            "organiser_kind",
            "submission_source",
            "external_organiser_name",
            "external_organiser_url",
            "official_source_url",
            "registration_mode",
            "external_registration_url",
            "community_manager",
            "share_submitter_attribution",
            "cancellation_requested_at",
            "cancellation_request_reason",
        ]
        read_only_fields = fields

    def get_organiser_type(self, instance):
        return instance.organiser_kind


class EventAttendanceCheckInSerializer(serializers.Serializer):
    registration_id = serializers.IntegerField(min_value=1)

    def to_internal_value(self, data):
        if isinstance(data, Mapping):
            unknown_fields = set(data.keys()) - set(self.fields.keys())
            if unknown_fields:
                raise serializers.ValidationError({
                    field: ["This field may not be modified."]
                    for field in sorted(unknown_fields)
                })

        return super().to_internal_value(data)


class AttendanceUserIdentitySerializer(serializers.Serializer):
    id = serializers.CharField(read_only=True)
    username = serializers.CharField(read_only=True)

    def _public_profile(self, user):
        if user is None:
            return None

        if not user.is_active or not user.email_verified:
            return None

        profile = getattr(user, "profile", None)
        if profile is None or profile.visibility != Profile.Visibility.PUBLIC:
            return None

        return profile

    def to_representation(self, instance):
        if instance is None:
            return None

        if self._public_profile(instance) is None:
            return {
                "id": None,
                "username": None,
            }

        return super().to_representation(instance)


class EventAttendanceMetadataSerializer(serializers.ModelSerializer):
    verified_by = AttendanceUserIdentitySerializer(
        read_only=True,
        allow_null=True,
    )

    class Meta:
        model = EventAttendance
        fields = [
            "id",
            "verification_method",
            "verified_at",
            "verified_by",
        ]
        read_only_fields = fields


class EventAttendanceDetailSerializer(EventAttendanceMetadataSerializer):
    registration_id = serializers.IntegerField(read_only=True)
    event_id = serializers.UUIDField(
        source="registration.event_id",
        read_only=True,
    )
    attendee = AttendanceUserIdentitySerializer(
        source="registration.user",
        read_only=True,
        allow_null=True,
    )

    class Meta(EventAttendanceMetadataSerializer.Meta):
        fields = [
            "id",
            "registration_id",
            "event_id",
            "attendee",
            "verification_method",
            "verified_at",
            "verified_by",
        ]
        read_only_fields = fields


class EventAttendanceRosterSerializer(serializers.ModelSerializer):
    registration_id = serializers.IntegerField(source="pk", read_only=True)
    registration_status = serializers.CharField(
        source="status",
        read_only=True,
    )
    attendee = AttendanceUserIdentitySerializer(
        source="user",
        read_only=True,
        allow_null=True,
    )
    is_verified = serializers.SerializerMethodField()
    attendance = serializers.SerializerMethodField()

    class Meta:
        model = EventRegistration
        fields = [
            "registration_id",
            "registration_status",
            "attendee",
            "is_verified",
            "attendance",
        ]
        read_only_fields = fields

    def _get_attendance(self, registration):
        try:
            return registration.attendance
        except EventAttendance.DoesNotExist:
            return None

    def get_is_verified(self, registration):
        return self._get_attendance(registration) is not None

    def get_attendance(self, registration):
        attendance = self._get_attendance(registration)
        if attendance is None:
            return None

        return EventAttendanceMetadataSerializer(attendance).data


class EventUpdateSerializer(serializers.ModelSerializer):
    """
    Validates editable event information.

    Hub ownership, creator identity and moderation fields
    cannot be changed through this serializer.
    """

    class Meta:
        model = Event
        fields = [
            "title",
            "description",
            "category",
            "cover_image_url",
            "starts_at",
            "ends_at",
            "format",
            "venue_name",
            "venue_address",
            "city",
            "venue_latitude",
            "venue_longitude",
            "online_join_url",
            "online_access_instructions",
            "external_organiser_name",
            "external_organiser_url",
            "official_source_url",
            "registration_mode",
            "external_registration_url",
        ]

    def validate(self, attrs):
        instance = self.instance

        starts_at = attrs.get(
            "starts_at",
            instance.starts_at if instance else None,
        )

        ends_at = attrs.get(
            "ends_at",
            instance.ends_at if instance else None,
        )

        event_format = attrs.get(
            "format",
            instance.format if instance else Event.Format.OFFLINE,
        )

        venue_name = attrs.get(
            "venue_name",
            instance.venue_name if instance else "",
        ).strip()

        venue_address = attrs.get(
            "venue_address",
            instance.venue_address if instance else "",
        ).strip()

        city = attrs.get(
            "city",
            instance.city if instance else "",
        ).strip()

        online_join_url = attrs.get(
            "online_join_url",
            instance.online_join_url if instance else "",
        ).strip()

        if not starts_at:
            raise serializers.ValidationError({
                "starts_at": "Event start date and time are required."
            })

        if not ends_at:
            raise serializers.ValidationError({
                "ends_at": "Event end date and time are required."
            })

        if ends_at <= starts_at:
            raise serializers.ValidationError({
                "ends_at": "Event end must be after its start."
            })

        if (
            instance
            and "starts_at" in attrs
            and starts_at.replace(microsecond=0)
            != instance.starts_at.replace(microsecond=0)
            and starts_at <= timezone.now()
        ):
            raise serializers.ValidationError({
                "starts_at": "A rescheduled event must start in the future."
            })

        if event_format in [
            Event.Format.OFFLINE,
            Event.Format.HYBRID,
        ]:
            missing_fields = {}

            if not venue_name:
                missing_fields["venue_name"] = (
                    "Venue name is required for offline and hybrid events."
                )

            if not venue_address:
                missing_fields["venue_address"] = (
                    "Venue address is required for offline and hybrid events."
                )

            if not city:
                missing_fields["city"] = (
                    "City is required for offline and hybrid events."
                )

            if missing_fields:
                raise serializers.ValidationError(missing_fields)

        if event_format in [
            Event.Format.ONLINE,
            Event.Format.HYBRID,
        ]:
            if not online_join_url:
                raise serializers.ValidationError({
                    "online_join_url": (
                        "An online joining URL is required "
                        "for online and hybrid events."
                    )
                })

        _validate_event_coordinates(attrs, instance)

        return attrs


class EventModerationQueueSerializer(serializers.ModelSerializer):
    """
    Event details shown to authorised BYB staff in the moderation queue.

    This is the only event serializer that exposes organiser contact data.
    The moderation endpoint must remain staff-protected.
    """

    organising_hub_name = serializers.CharField(
        source="organising_hub.name",
        read_only=True,
        allow_null=True,
    )

    organiser_type = serializers.SerializerMethodField()
    organising_user = serializers.PrimaryKeyRelatedField(read_only=True, allow_null=True)
    organising_user_username = serializers.CharField(
        source="organising_user.username", read_only=True, allow_null=True,
    )

    created_by_username = serializers.CharField(
        source="created_by.username",
        read_only=True,
    )

    moderation_history = EventModerationHistorySerializer(
        many=True,
        read_only=True,
    )

    class Meta:
        model = Event
        fields = [
            "id",
            "title",
            "description",
            "category",
            "cover_image_url",
            "starts_at",
            "ends_at",
            "format",
            "venue_name",
            "venue_address",
            "city",
            "venue_latitude",
            "venue_longitude",
            "online_join_url",
            "online_access_instructions",
            "organising_hub",
            "organising_hub_name",
            "organiser_type",
            "organising_user",
            "organising_user_username",
            "created_by",
            "created_by_username",
            "created_at",
            "review_category",
            "review_notes",
            "moderation_history",
            "organiser_kind",
            "submission_source",
            "external_organiser_name",
            "external_organiser_url",
            "official_source_url",
            "registration_mode",
            "external_registration_url",
            "community_manager",
            "share_submitter_attribution",
            "cancellation_requested_at",
            "cancellation_request_reason",

            # Private organiser contact information.
            "organiser_contact_name",
            "organiser_designation",
            "organiser_phone",
            "organiser_whatsapp",
            "organiser_email",
            "organiser_contact_consent",
        ]
        read_only_fields = fields

    def get_organiser_type(self, instance):
        return instance.organiser_kind


class EventModerationReviewSerializer(serializers.Serializer):
    """
    Validates a staff member's moderation decision.
    """

    decision = serializers.ChoiceField(
        choices=[
            ("approve", "Approve"),
            ("reject", "Reject"),
            ("changes_requested", "Request changes"),
            ("suspend", "Suspend"),
            ("approve_cancellation", "Approve cancellation"),
            ("restore", "Restore suspended Event"),
        ]
    )

    review_notes = serializers.CharField(
        required=False,
        allow_blank=True,
        max_length=5000,
    )

    review_category = serializers.ChoiceField(
        choices=Event.RejectionCategory.choices,
        required=False,
        allow_blank=True,
    )

    def validate(self, attrs):
        if (
            attrs["decision"] in (
                "reject",
                "changes_requested",
                "approve_cancellation",
                "suspend",
            )
            and not attrs.get("review_notes", "").strip()
        ):
            raise serializers.ValidationError({
                "review_notes": (
                    "Please provide a reason when rejecting an event."
                )
            })

        if (
            attrs["decision"] == "reject"
            and not attrs.get("review_category")
        ):
            raise serializers.ValidationError({
                "review_category": "Choose a rejection category."
            })

        if (
            attrs["decision"] == "approve"
            and attrs.get("review_category")
        ):
            raise serializers.ValidationError({
                "review_category": (
                    "Rejection categories are only valid for rejections."
                )
            })

        return attrs


class EventReportSubmissionSerializer(serializers.ModelSerializer):
    class Meta:
        model = EventReport
        fields = ["category", "explanation"]
        extra_kwargs = {
            "explanation": {
                "required": False,
                "allow_blank": True,
                "max_length": 5000,
            },
        }
