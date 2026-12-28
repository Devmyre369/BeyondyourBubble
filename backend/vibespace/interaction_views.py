
from django.db.models import F, Q
from django.shortcuts import get_object_or_404

from rest_framework import generics, status
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.models import Notification, Profile
from accounts.services.notification_service import create_notification

from .models import Vibe, Moment, Comment, Revibe, SavedContent, Like, Share
from .visibility import publicly_visible_moments
from .serializers import (
    CommentSerializer,
    RevibeSerializer,
    SavedContentSerializer,
)


def get_visible_vibe(user, vibe_id):
    queryset = Vibe.objects.select_related(
        "author",
        "author__profile",
        "event",
    )

    if user.is_authenticated:
        queryset = queryset.filter(
            Q(author=user)
            | Q(
                author__profile__visibility=Profile.Visibility.PUBLIC,
                author__is_active=True,
                author__email_verified=True,
            )
        )
    else:
        queryset = queryset.filter(
            author__profile__visibility=Profile.Visibility.PUBLIC,
            author__is_active=True,
            author__email_verified=True,
        )

    return get_object_or_404(queryset, id=vibe_id)


def get_visible_moment(user, moment_id):
    queryset = publicly_visible_moments(Moment.objects.select_related(
        "author",
        "author__profile",
        "event",
    ))

    if user.is_authenticated:
        queryset = queryset.filter(
            Q(author=user)
            | Q(
                author__profile__visibility=Profile.Visibility.PUBLIC,
                author__is_active=True,
                author__email_verified=True,
            )
        )
    else:
        queryset = queryset.filter(
            author__profile__visibility=Profile.Visibility.PUBLIC,
            author__is_active=True,
            author__email_verified=True,
        )

    return get_object_or_404(queryset, id=moment_id)


class ContentCommentListCreateView(APIView):
    """
    List comments on a visible Vibe or Moment and allow authenticated
    users to publish comments.
    """

    def get_permissions(self):
        if self.request.method == "POST":
            return [IsAuthenticated()]
        return [AllowAny()]

    def get_content(self):
        content_type = self.kwargs["content_type"]
        content_id = self.kwargs["content_id"]

        if content_type == "vibe":
            return "vibe", get_visible_vibe(self.request.user, content_id)

        if content_type == "moment":
            return "moment", get_visible_moment(self.request.user, content_id)

        raise NotFound("Invalid content type.")

    def get(self, request, *args, **kwargs):
        content_type, content = self.get_content()

        if content_type == "vibe":
            comments = Comment.objects.filter(vibe=content)
        else:
            comments = Comment.objects.filter(moment=content)

        comments = comments.select_related("author").order_by("created_at")

        return Response(CommentSerializer(comments, many=True).data)

    def post(self, request, *args, **kwargs):
        content_type, content = self.get_content()

        serializer = CommentSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        parent_id = serializer.validated_data.pop("parent_id", None)
        parent = None
        if parent_id:
            parent = get_object_or_404(Comment, id=parent_id)
            same_content = (
                parent.vibe_id == content.id if content_type == "vibe"
                else parent.moment_id == content.id
            )
            if not same_content:
                raise ValidationError({"parent_id": "The reply target must belong to this post."})
            if parent.parent_id:
                raise ValidationError({"parent_id": "Replies can only be added to a comment."})
            if content_type == "vibe":
                get_visible_vibe(request.user, parent.vibe_id)
            else:
                get_visible_moment(request.user, parent.moment_id)

        if content_type == "vibe":
            comment = serializer.save(
                author=request.user,
                vibe=content,
                moment=None,
                parent=parent,
            )
        else:
            comment = serializer.save(
                author=request.user,
                moment=content,
                vibe=None,
                parent=parent,
            )

        create_notification(
            request.user,
            content.author,
            Notification.Verb.COMMENT,
            **{content_type: content},
        )
        if parent and parent.author_id != content.author_id:
            create_notification(
                request.user,
                parent.author,
                Notification.Verb.COMMENT,
                **{content_type: content},
            )

        return Response(
            {
                "success": True,
                "message": "Comment published successfully.",
                "comment": CommentSerializer(comment).data,
            },
            status=status.HTTP_201_CREATED,
        )


class CommentDetailView(generics.RetrieveUpdateDestroyAPIView):
    serializer_class = CommentSerializer

    queryset = Comment.objects.select_related(
        "author",
        "vibe__author",
        "vibe__author__profile",
        "moment__author",
        "moment__author__profile",
    )

    lookup_field = "id"
    lookup_url_kwarg = "comment_id"

    def get_permissions(self):
        if self.request.method in ("PUT", "PATCH", "DELETE"):
            return [IsAuthenticated()]
        return [AllowAny()]

    def get_object(self):
        comment = get_object_or_404(
            self.get_queryset(),
            id=self.kwargs["comment_id"],
        )

        if comment.vibe_id:
            get_visible_vibe(self.request.user, comment.vibe_id)
        else:
            get_visible_moment(self.request.user, comment.moment_id)

        if self.request.method in ("PUT", "PATCH", "DELETE"):
            if comment.author_id != self.request.user.id:
                raise PermissionDenied(
                    "Only the comment author can edit or delete this comment."
                )

        return comment


class ContentRevibeView(APIView):
    """
    Retrieve, create, update, or remove the current user's Revibe
    of a Vibe or Moment.
    """

    permission_classes = [IsAuthenticated]

    def get_content(self):
        content_type = self.kwargs["content_type"]
        content_id = self.kwargs["content_id"]

        if content_type == "vibe":
            return "vibe", get_visible_vibe(self.request.user, content_id)

        if content_type == "moment":
            return "moment", get_visible_moment(self.request.user, content_id)

        raise NotFound("Invalid content type.")

    def get(self, request, *args, **kwargs):
        content_type, content = self.get_content()

        filters = {"author": request.user}

        if content_type == "vibe":
            filters["vibe"] = content
        else:
            filters["moment"] = content

        revibe = Revibe.objects.filter(**filters).first()

        if not revibe:
            return Response(None, status=status.HTTP_200_OK)

        return Response(RevibeSerializer(revibe).data)

    def post(self, request, *args, **kwargs):
        content_type, content = self.get_content()

        if content_type == "vibe":
            existing = Revibe.objects.filter(
                author=request.user,
                vibe=content,
            ).first()
        else:
            existing = Revibe.objects.filter(
                author=request.user,
                moment=content,
            ).first()

        serializer = RevibeSerializer(
            existing,
            data=request.data,
            partial=existing is not None,
        )

        serializer.is_valid(raise_exception=True)

        if existing:
            revibe = serializer.save()
            message = "Revibe updated successfully."
            response_status = status.HTTP_200_OK
        else:
            if content_type == "vibe":
                revibe = serializer.save(
                    author=request.user,
                    vibe=content,
                    moment=None,
                )
            else:
                revibe = serializer.save(
                    author=request.user,
                    vibe=None,
                    moment=content,
                )

            create_notification(
                request.user,
                content.author,
                Notification.Verb.REVIBE,
                **{content_type: content},
            )
            message = "Revibe published successfully."
            response_status = status.HTTP_201_CREATED

        return Response(
            {
                "success": True,
                "message": message,
                "revibe": RevibeSerializer(revibe).data,
            },
            status=response_status,
        )

    def delete(self, request, *args, **kwargs):
        content_type, content = self.get_content()

        if content_type == "vibe":
            revibe = Revibe.objects.filter(
                author=request.user,
                vibe=content,
            ).first()
        else:
            revibe = Revibe.objects.filter(
                author=request.user,
                moment=content,
            ).first()

        if not revibe:
            return Response(
                {
                    "success": False,
                    "message": "You have not Revibed this content.",
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        revibe.delete()

        return Response(
            {
                "success": True,
                "message": "Revibe removed successfully.",
            },
            status=status.HTTP_200_OK,
        )


class ContentLikeView(APIView):
    permission_classes = [IsAuthenticated]

    def get_content(self):
        content_type = self.kwargs["content_type"]
        content_id = self.kwargs["content_id"]

        if content_type == "vibe":
            return "vibe", get_visible_vibe(self.request.user, content_id)

        if content_type == "moment":
            return "moment", get_visible_moment(self.request.user, content_id)

        raise NotFound("Invalid content type.")

    def get_like_queryset(self, content_type, content):
        filters = {"vibe": content} if content_type == "vibe" else {"moment": content}
        return Like.objects.filter(**filters)

    def get(self, request, *args, **kwargs):
        content_type, content = self.get_content()
        likes = self.get_like_queryset(content_type, content)

        return Response({
            "liked": likes.filter(user=request.user).exists(),
            "like_count": likes.count(),
        })

    def post(self, request, *args, **kwargs):
        content_type, content = self.get_content()
        target = (
            {"vibe": content, "moment": None}
            if content_type == "vibe"
            else {"vibe": None, "moment": content}
        )
        _, created = Like.objects.get_or_create(
            user=request.user,
            **target,
        )
        if created:
            create_notification(
                request.user,
                content.author,
                Notification.Verb.LIKE,
                **{content_type: content},
            )
        likes = self.get_like_queryset(content_type, content)

        return Response(
            {
                "liked": True,
                "like_count": likes.count(),
            },
            status=(
                status.HTTP_201_CREATED
                if created
                else status.HTTP_200_OK
            ),
        )

    def delete(self, request, *args, **kwargs):
        content_type, content = self.get_content()
        likes = self.get_like_queryset(content_type, content)
        likes.filter(user=request.user).delete()

        return Response({
            "liked": False,
            "like_count": likes.count(),
        })


class ContentShareView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, *args, **kwargs):
        content_type = self.kwargs["content_type"]
        content_id = self.kwargs["content_id"]

        if content_type == "vibe":
            content = get_visible_vibe(request.user, content_id)
            shares = Share.objects.filter(vibe=content)
            Share.objects.create(
                user=request.user,
                vibe=content,
                moment=None,
            )
        elif content_type == "moment":
            content = get_visible_moment(request.user, content_id)
            shares = Share.objects.filter(moment=content)
            Share.objects.create(
                user=request.user,
                vibe=None,
                moment=content,
            )
        else:
            raise NotFound("Invalid content type.")

        create_notification(
            request.user,
            content.author,
            Notification.Verb.SHARE,
            **{content_type: content},
        )

        return Response(
            {"share_count": shares.count()},
            status=status.HTTP_201_CREATED,
        )


class ContentHitView(APIView):
    permission_classes = [AllowAny]
    throttle_scope = "vibespace_hit"

    def post(self, request, *args, **kwargs):
        content_type = self.kwargs["content_type"]
        content_id = self.kwargs["content_id"]

        if content_type == "vibe":
            content = get_visible_vibe(request.user, content_id)
            queryset = Vibe.objects.filter(pk=content.pk)
        elif content_type == "moment":
            content = get_visible_moment(request.user, content_id)
            queryset = Moment.objects.filter(pk=content.pk)
        else:
            raise NotFound("Invalid content type.")

        if not request.user.is_authenticated or content.author_id != request.user.pk:
            updated = queryset.update(hit_count=F("hit_count") + 1)
            if not updated:
                raise NotFound("Content not found.")
            content.refresh_from_db(fields=["hit_count"])

        return Response({"hit_count": content.hit_count})


class SavedContentListCreateView(generics.ListCreateAPIView):
    serializer_class = SavedContentSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        user = self.request.user

        return (
            SavedContent.objects.filter(user=user)
            .filter(
                Q(
                    vibe__isnull=False,
                    vibe__author__profile__visibility=Profile.Visibility.PUBLIC,
                )
                | Q(vibe__author=user)
                | Q(
                    moment__isnull=False,
                    moment__author__profile__visibility=Profile.Visibility.PUBLIC,
                )
                | Q(moment__author=user)
            )
            .select_related(
                "vibe",
                "vibe__author",
                "moment",
                "moment__author",
            )
        )

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        vibe = serializer.validated_data.get("vibe")
        moment = serializer.validated_data.get("moment")

        if vibe is not None:
            get_visible_vibe(request.user, vibe.id)
        elif moment is not None:
            get_visible_moment(request.user, moment.id)
        else:
            return Response(
                {
                    "success": False,
                    "message": "Select a Vibe or Moment to save.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        saved_content, created = SavedContent.objects.get_or_create(
            user=request.user,
            vibe=vibe,
            moment=moment,
        )
        if created:
            content = vibe if vibe is not None else moment
            content_type = "vibe" if vibe is not None else "moment"
            create_notification(
                request.user,
                content.author,
                Notification.Verb.SAVE,
                **{content_type: content},
            )

        return Response(
            {
                "success": True,
                "message": (
                    "Content saved successfully."
                    if created
                    else "This content is already saved."
                ),
                "saved_content": SavedContentSerializer(saved_content).data,
            },
            status=(
                status.HTTP_201_CREATED
                if created
                else status.HTTP_200_OK
            ),
        )


class SavedContentDetailView(generics.DestroyAPIView):
    serializer_class = SavedContentSerializer
    permission_classes = [IsAuthenticated]

    lookup_field = "id"
    lookup_url_kwarg = "saved_id"

    def get_queryset(self):
        return SavedContent.objects.filter(user=self.request.user)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        instance.delete()

        return Response(
            {
                "success": True,
                "message": "Saved content removed successfully.",
            },
            status=status.HTTP_200_OK,
        )
