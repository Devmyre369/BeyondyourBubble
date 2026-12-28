
from rest_framework import serializers

from events.association import (
    association_event_title,
    association_eligible_events,
)
from hubs.models import Hub
from .models import (
    Vibe,
    Moment,
    Comment,
    Revibe,
    SavedContent,
)


class InteractionCountSerializerMixin:
    def get_count(self, obj, annotation, related_name):
        count = getattr(obj, annotation, None)
        if count is not None:
            return count
        return getattr(obj, related_name).count()

    def get_like_count(self, obj):
        return self.get_count(obj, "like_count", "likes")

    def get_comment_count(self, obj):
        return self.get_count(obj, "comment_count", "comments")

    def get_revibe_count(self, obj):
        return self.get_count(obj, "revibe_count", "revibes")

    def get_save_count(self, obj):
        return self.get_count(obj, "save_count", "saved_by")

    def get_share_count(self, obj):
        return self.get_count(obj, "share_count", "shares")


class EventAssociationValidationMixin:

    @staticmethod
    def eligible_event_queryset():
        return association_eligible_events()

    def validate_event(self, event):
        if event is None:
            return None

        request = self.context.get("request")

        if request is None or not request.user.is_authenticated:
            raise serializers.ValidationError(
                "Authentication is required to associate content with an event."
            )

        return event

    def validate_hub(self, hub):
        if hub is None:
            return None

        request = self.context.get("request")

        if request is None or not request.user.is_authenticated:
            raise serializers.ValidationError(
                "Authentication is required to associate content with a Hub."
            )

        if hub.hub_type != Hub.HubType.COLLEGE_CLUB:
            raise serializers.ValidationError(
                "Only College Club Hubs can be directly associated."
            )

        if not hub.is_active:
            raise serializers.ValidationError(
                "Inactive Hubs cannot be directly associated."
            )

        if hub.visibility != Hub.Visibility.PUBLIC:
            raise serializers.ValidationError(
                "Only publicly accessible Hubs can be directly associated."
            )

        return hub

    def get_event_title(self, obj):
        return association_event_title(obj.event)

    def validate(self, attrs):
        event_was_supplied = "event" in attrs
        hub_was_supplied = "hub" in attrs
        event = attrs.get("event")
        hub = attrs.get("hub")

        if event is not None and hub is not None:
            raise serializers.ValidationError({
                "hub": "Select either an Event or a Hub, not both."
            })

        if event_was_supplied and hub_was_supplied:
            if event is not None:
                attrs["hub"] = None
            elif hub is not None:
                attrs["event"] = None
            return attrs

        if event_was_supplied and event is None:
            if self.instance is not None:
                attrs.pop("event")
        elif event_was_supplied:
            attrs["hub"] = None

        if hub_was_supplied and hub is None:
            if self.instance is not None:
                attrs.pop("hub")
        elif hub_was_supplied:
            attrs["event"] = None

        return attrs


class AuthorProfileSerializerMixin:
    def get_author_profile_picture(self, obj):
        profile = getattr(obj.author, "profile", None)
        return profile.profile_picture if profile else ""

    def get_author_byb_signature(self, obj):
        profile = getattr(obj.author, "profile", None)
        return profile.byb_signature if profile else None


class VibeSerializer(
    EventAssociationValidationMixin,
    InteractionCountSerializerMixin,
    AuthorProfileSerializerMixin,
    serializers.ModelSerializer
):
    author_first_name = serializers.CharField(
        source="author.first_name",
        read_only=True,
    )
    author_last_name = serializers.CharField(
        source="author.last_name",
        read_only=True,
    )
    author_profile_picture = serializers.SerializerMethodField()
    author_byb_signature = serializers.SerializerMethodField()
    is_following = serializers.BooleanField(
        source="viewer_follows_author",
        read_only=True,
        default=False,
    )
    like_count = serializers.SerializerMethodField()
    comment_count = serializers.SerializerMethodField()
    revibe_count = serializers.SerializerMethodField()
    save_count = serializers.SerializerMethodField()
    share_count = serializers.SerializerMethodField()
    hit_count = serializers.IntegerField(read_only=True)

    author_username = serializers.CharField(
        source="author.username",
        read_only=True
    )

    event_title = serializers.SerializerMethodField()
    event_relationship_kind = serializers.SerializerMethodField()

    def get_event_relationship_kind(self, obj):
        return None

    event = serializers.PrimaryKeyRelatedField(
        queryset=EventAssociationValidationMixin.eligible_event_queryset(),
        required=False,
        allow_null=True
    )

    hub = serializers.PrimaryKeyRelatedField(
        queryset=Hub.objects.all(),
        required=False,
        allow_null=True,
    )

    text = serializers.CharField(
        max_length=2000,
        trim_whitespace=True,
        allow_blank=False
    )

    class Meta:
        model = Vibe
        fields = [
            "id",
            "author_username",
            "author_first_name",
            "author_last_name",
            "author_profile_picture",
            "author_byb_signature",
            "is_following",
            "event",
            "hub",
            "event_title",
            "event_relationship_kind",
            "text",
            "like_count",
            "comment_count",
            "revibe_count",
            "save_count",
            "share_count",
            "hit_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "author_username",
            "author_first_name",
            "author_last_name",
            "author_profile_picture",
            "author_byb_signature",
            "is_following",
            "event_title",
            "like_count",
            "comment_count",
            "revibe_count",
            "save_count",
            "share_count",
            "hit_count",
            "created_at",
            "updated_at",
        ]


class MomentSerializer(
    EventAssociationValidationMixin,
    InteractionCountSerializerMixin,
    AuthorProfileSerializerMixin,
    serializers.ModelSerializer
):
    author_first_name = serializers.CharField(
        source="author.first_name",
        read_only=True,
    )
    author_last_name = serializers.CharField(
        source="author.last_name",
        read_only=True,
    )
    author_profile_picture = serializers.SerializerMethodField()
    author_byb_signature = serializers.SerializerMethodField()
    is_following = serializers.BooleanField(
        source="viewer_follows_author",
        read_only=True,
        default=False,
    )
    like_count = serializers.SerializerMethodField()
    comment_count = serializers.SerializerMethodField()
    revibe_count = serializers.SerializerMethodField()
    save_count = serializers.SerializerMethodField()
    share_count = serializers.SerializerMethodField()
    hit_count = serializers.IntegerField(read_only=True)

    author_username = serializers.CharField(
        source="author.username",
        read_only=True
    )

    event_title = serializers.SerializerMethodField()
    event_relationship_kind = serializers.CharField(read_only=True)

    event = serializers.PrimaryKeyRelatedField(
        queryset=EventAssociationValidationMixin.eligible_event_queryset(),
        required=False,
        allow_null=True
    )

    hub = serializers.PrimaryKeyRelatedField(
        queryset=Hub.objects.all(),
        required=False,
        allow_null=True,
    )

    caption = serializers.CharField(
        max_length=500,
        required=False,
        allow_blank=True,
        trim_whitespace=True
    )

    image_url = serializers.URLField(read_only=True)

    class Meta:
        model = Moment
        fields = [
            "id",
            "author_username",
            "author_first_name",
            "author_last_name",
            "author_profile_picture",
            "author_byb_signature",
            "is_following",
            "event",
            "hub",
            "event_title",
            "event_relationship_kind",
            "image_url",
            "caption",
            "like_count",
            "comment_count",
            "revibe_count",
            "save_count",
            "share_count",
            "hit_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "author_username",
            "author_first_name",
            "author_last_name",
            "author_profile_picture",
            "author_byb_signature",
            "is_following",
            "event_title",
            "image_url",
            "like_count",
            "comment_count",
            "revibe_count",
            "save_count",
            "share_count",
            "hit_count",
            "created_at",
            "updated_at",
        ]


# ==================================================
# COMMENT SERIALIZER
# ==================================================

class CommentSerializer(serializers.ModelSerializer):

    author_username = serializers.CharField(
        source="author.username",
        read_only=True
    )

    text = serializers.CharField(
        max_length=1000,
        trim_whitespace=True,
        allow_blank=False
    )

    parent_id = serializers.UUIDField(required=False, allow_null=True, write_only=True)
    reply_to = serializers.UUIDField(source="parent_id", read_only=True)

    class Meta:
        model = Comment
        fields = [
            "id",
            "author_username",
            "parent_id",
            "reply_to",
            "text",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "author_username",
            "reply_to",
            "created_at",
            "updated_at",
        ]


# ==================================================
# REVIBE SERIALIZER
# ==================================================

class RevibeSerializer(serializers.ModelSerializer):

    author_username = serializers.CharField(
        source="author.username",
        read_only=True
    )

    vibe = serializers.PrimaryKeyRelatedField(read_only=True)
    moment = serializers.PrimaryKeyRelatedField(read_only=True)

    quote_text = serializers.CharField(
        max_length=1000,
        required=False,
        allow_blank=True,
        trim_whitespace=True
    )

    class Meta:
        model = Revibe
        fields = [
            "id",
            "author_username",
            "vibe",
            "moment",
            "revibe_type",
            "quote_text",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "author_username",
            "vibe",
            "moment",
            "created_at",
        ]

    def validate(self, attrs):
        revibe_type = attrs.get(
            "revibe_type",
            getattr(
                self.instance,
                "revibe_type",
                Revibe.RevibeType.DIRECT
            )
        )

        quote_text = attrs.get(
            "quote_text",
            getattr(self.instance, "quote_text", "")
        )

        if revibe_type == Revibe.RevibeType.DIRECT and quote_text:
            raise serializers.ValidationError({
                "quote_text": "Direct Revibes cannot contain additional text."
            })

        if revibe_type == Revibe.RevibeType.QUOTE and not quote_text.strip():
            raise serializers.ValidationError({
                "quote_text": "Quote Revibes must contain additional text."
            })

        return attrs


# ==================================================
# SAVED CONTENT SERIALIZER
# ==================================================

class SavedContentSerializer(serializers.ModelSerializer):

    vibe = serializers.PrimaryKeyRelatedField(
        queryset=Vibe.objects.all(),
        required=False,
        allow_null=True
    )

    moment = serializers.PrimaryKeyRelatedField(
        queryset=Moment.objects.all(),
        required=False,
        allow_null=True
    )

    class Meta:
        model = SavedContent
        fields = [
            "id",
            "vibe",
            "moment",
            "created_at",
        ]
        read_only_fields = [
            "id",
            "created_at",
        ]

    def validate(self, attrs):
        vibe = attrs.get("vibe")
        moment = attrs.get("moment")

        if (vibe is None) == (moment is None):
            raise serializers.ValidationError(
                "Select exactly one Vibe or Moment to save."
            )

        return attrs
