
from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.http import Http404
from django.shortcuts import get_object_or_404

from rest_framework import status
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.token_blacklist.models import (
    BlacklistedToken,
    OutstandingToken,
)

from accounts.models import Profile, UserSettings

from accounts.serializers import (
    SignupSerializer,
    LoginSerializer,
    PasswordResetRequestSerializer,
    PasswordResetConfirmSerializer,
    ProfileSerializer,
    UserSettingsSerializer,
)

from accounts.services.signup_service import (
    start_signup,
    verify_signup,
)

from accounts.services.password_reset_service import (
    request_password_reset,
    confirm_password_reset,
)

from accounts.services.profile_image_service import (
    ProfileImageError,
    upload_profile_image,
    delete_profile_image,
)

from accounts.services.follow_service import (
    get_profile_statistics,
    is_following,
)


User = get_user_model()


# ==================================================
# AUTHENTICATION RESPONSE
# ==================================================

def generate_auth_response(user, message):
    refresh = RefreshToken.for_user(user)

    return {
        "success": True,
        "message": message,
        "user": {
            "id": str(user.id),
            "username": user.username,
            "email": user.email,
            "email_verified": user.email_verified,
            "is_staff": user.is_staff,
        },
        "tokens": {
            "access": str(refresh.access_token),
            "refresh": str(refresh),
        },
    }


# ==================================================
# AUTHENTICATION VIEWS
# ==================================================

class SignupView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = "signup"

    def post(self, request):
        serializer = SignupSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            result = start_signup(
                username=serializer.validated_data["username"],
                email=serializer.validated_data["email"],
                password=serializer.validated_data["password"],
            )

            return Response(
                {
                    "success": True,
                    "message": result["message"],
                    "email": result["email"],
                },
                status=status.HTTP_200_OK,
            )

        except IntegrityError:
            return Response(
                {
                    "success": False,
                    "message": "This username or email is already in use.",
                },
                status=status.HTTP_409_CONFLICT,
            )


class VerifySignupView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = "signup_verify"

    def post(self, request):
        email = request.data.get("email", "").strip().lower()
        otp = request.data.get("otp", "")

        if not email or not otp:
            return Response(
                {
                    "success": False,
                    "message": "Email and OTP are required.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not isinstance(otp, str):
            return Response(
                {
                    "success": False,
                    "message": "OTP must be a six-digit string.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            user = verify_signup(
                email=email,
                submitted_otp=otp,
            )

            return Response(
                generate_auth_response(
                    user,
                    "Your BYB account has been created successfully.",
                ),
                status=status.HTTP_201_CREATED,
            )

        except IntegrityError:
            return Response(
                {
                    "success": False,
                    "message": "An account with this username or email already exists.",
                },
                status=status.HTTP_409_CONFLICT,
            )


class LoginView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = "login"

    def post(self, request):
        serializer = LoginSerializer(
            data=request.data,
            context={"request": request},
        )

        serializer.is_valid(raise_exception=True)
        user = serializer.validated_data["user"]

        return Response(
            generate_auth_response(user, "Login successful."),
            status=status.HTTP_200_OK,
        )


class LogoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get("refresh")

        if not isinstance(refresh_token, str) or not refresh_token:
            return Response(
                {
                    "success": False,
                    "message": "A valid refresh token is required.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            token = RefreshToken(refresh_token)

            if str(token["user_id"]) != str(request.user.pk):
                return Response(
                    {
                        "success": False,
                        "message": "Invalid refresh token.",
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )

            token.blacklist()

        except (TokenError, KeyError, TypeError):
            return Response(
                {
                    "success": False,
                    "message": "Invalid or expired refresh token.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response(
            {
                "success": True,
                "message": "Logout successful.",
            },
            status=status.HTTP_200_OK,
        )


class PasswordResetRequestView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = "password_reset"

    def post(self, request):
        serializer = PasswordResetRequestSerializer(
            data=request.data
        )
        serializer.is_valid(raise_exception=True)

        request_password_reset(
            email=serializer.validated_data["email"]
        )

        return Response(
            {
                "success": True,
                "message": (
                    "If an eligible account exists for this email, "
                    "a password reset OTP will be sent."
                ),
            },
            status=status.HTTP_200_OK,
        )


class PasswordResetConfirmView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_scope = "password_reset_confirm"

    def post(self, request):
        serializer = PasswordResetConfirmSerializer(
            data=request.data
        )
        serializer.is_valid(raise_exception=True)

        data = serializer.validated_data

        confirm_password_reset(
            email=data["email"],
            otp=data["otp"],
            new_password=data["new_password"],
        )

        return Response(
            {
                "success": True,
                "message": (
                    "Password reset successful. "
                    "Please log in with your new password."
                ),
            },
            status=status.HTTP_200_OK,
        )


# ==================================================
# MY PROFILE / VIBESPACE
# ==================================================

class MyProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        profile = get_object_or_404(
            Profile.objects.select_related("user"),
            user=request.user,
        )

        serializer = ProfileSerializer(profile)

        return Response(
            {
                "success": True,
                "profile": serializer.data,
                "statistics": get_profile_statistics(request.user),
                "is_following": False,
            },
            status=status.HTTP_200_OK,
        )

    def post(self, request):
        if Profile.objects.filter(user=request.user).exists():
            return Response(
                {
                    "success": False,
                    "message": "Your profile already exists. Use PATCH to update it.",
                },
                status=status.HTTP_409_CONFLICT,
            )

        serializer = ProfileSerializer(data=request.data)

        serializer.is_valid(raise_exception=True)

        try:
            with transaction.atomic():
                profile = serializer.save(user=request.user)

                request.user.onboarding_completed = True
                request.user.save(update_fields=["onboarding_completed"])

            return Response(
                {
                    "success": True,
                    "message": "Your BYB profile has been created successfully.",
                    "profile": ProfileSerializer(profile).data,
                },
                status=status.HTTP_201_CREATED,
            )

        except IntegrityError:
            return Response(
                {
                    "success": False,
                    "message": "A profile with conflicting information already exists.",
                },
                status=status.HTTP_409_CONFLICT,
            )

    def patch(self, request):
        profile = get_object_or_404(
            Profile.objects.select_related("user"),
            user=request.user,
        )

        serializer = ProfileSerializer(
            profile,
            data=request.data,
            partial=True,
        )

        serializer.is_valid(raise_exception=True)
        profile = serializer.save()

        return Response(
            {
                "success": True,
                "message": "Your BYB profile has been updated successfully.",
                "profile": serializer.data,
            },
            status=status.HTTP_200_OK,
        )


# ==================================================
# PUBLIC USER PROFILE
# ==================================================

class PublicProfileView(APIView):
    permission_classes = [AllowAny]

    def get(self, request, username):
        user = get_object_or_404(
            User.objects.filter(
                username__iexact=username,
                is_active=True,
                email_verified=True,
            )
        )

        profile = get_object_or_404(
            Profile.objects.select_related("user"),
            user=user,
        )

        is_owner = (
            request.user.is_authenticated
            and request.user.pk == user.pk
        )

        if (
            profile.visibility != Profile.Visibility.PUBLIC
            and not is_owner
        ):
            raise Http404

        serializer = ProfileSerializer(profile)

        return Response(
            {
                "success": True,
                "profile": serializer.data,
                "statistics": get_profile_statistics(user),
                "is_following": is_following(request.user, user),
            },
            status=status.HTTP_200_OK,
        )


# ==================================================
# PROFILE IMAGE UPLOAD / DELETE
# ==================================================

class ProfileImageView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    ALLOWED_IMAGE_TYPES = {
        "profile_picture",
        "cover_image",
    }

    def post(self, request, image_type):
        if image_type not in self.ALLOWED_IMAGE_TYPES:
            return Response(
                {
                    "success": False,
                    "message": "Invalid image type.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        profile = get_object_or_404(
            Profile.objects.select_related("user"),
            user=request.user,
        )

        uploaded_file = request.FILES.get("image")

        if not uploaded_file:
            return Response(
                {
                    "success": False,
                    "message": "Please select an image to upload.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            image_url = upload_profile_image(
                user_id=request.user.id,
                image_type=image_type,
                uploaded_file=uploaded_file,
            )

            setattr(profile, image_type, image_url)
            profile.save(update_fields=[image_type, "updated_at"])

            return Response(
                {
                    "success": True,
                    "message": "Image uploaded successfully.",
                    "image_type": image_type,
                    "image_url": image_url,
                    "profile": ProfileSerializer(profile).data,
                },
                status=status.HTTP_200_OK,
            )

        except ProfileImageError as error:
            return Response(
                {
                    "success": False,
                    "message": str(error),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

    def delete(self, request, image_type):
        if image_type not in self.ALLOWED_IMAGE_TYPES:
            return Response(
                {
                    "success": False,
                    "message": "Invalid image type.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        profile = get_object_or_404(
            Profile.objects.select_related("user"),
            user=request.user,
        )

        current_image = getattr(profile, image_type)

        if not current_image:
            return Response(
                {
                    "success": False,
                    "message": "No image is currently set.",
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        try:
            result = delete_profile_image(
                user_id=request.user.id,
                image_type=image_type,
            )

            if result.get("result") not in {"ok", "not found"}:
                return Response(
                    {
                        "success": False,
                        "message": "Cloudinary could not delete the image.",
                    },
                    status=status.HTTP_502_BAD_GATEWAY,
                )

            setattr(profile, image_type, "")
            profile.save(update_fields=[image_type, "updated_at"])

            return Response(
                {
                    "success": True,
                    "message": "Image removed successfully.",
                    "profile": ProfileSerializer(profile).data,
                },
                status=status.HTTP_200_OK,
            )

        except ProfileImageError as error:
            return Response(
                {
                    "success": False,
                    "message": str(error),
                },
                status=status.HTTP_502_BAD_GATEWAY,
            )


# ==================================================
# USER SETTINGS VIEWS
# ==================================================

class UserSettingsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        settings_obj, _ = UserSettings.objects.get_or_create(
            user=request.user
        )

        serializer = UserSettingsSerializer(settings_obj)

        return Response(
            {
                "success": True,
                "settings": serializer.data,
            },
            status=status.HTTP_200_OK,
        )

    def patch(self, request):
        settings_obj, _ = UserSettings.objects.get_or_create(
            user=request.user
        )

        serializer = UserSettingsSerializer(
            settings_obj,
            data=request.data,
            partial=True,
        )

        serializer.is_valid(raise_exception=True)
        serializer.save()

        return Response(
            {
                "success": True,
                "settings": serializer.data,
            },
            status=status.HTTP_200_OK,
        )


# ==================================================
# CHANGE PASSWORD
# ==================================================

class ChangePasswordView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        current_password = request.data.get("current_password", "")
        new_password = request.data.get("new_password", "")
        confirm_password = request.data.get("confirm_password", "")

        if not request.user.check_password(current_password):
            return Response(
                {
                    "success": False,
                    "message": "Current password is incorrect.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if new_password != confirm_password:
            return Response(
                {
                    "success": False,
                    "message": "New passwords do not match.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        from django.contrib.auth.password_validation import validate_password
        from django.core.exceptions import ValidationError as DjangoValidationError

        try:
            validate_password(new_password, user=request.user)
        except DjangoValidationError as error:
            return Response(
                {
                    "success": False,
                    "message": list(error.messages),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Update the password and revoke all refresh tokens atomically.
        with transaction.atomic():
            request.user.set_password(new_password)
            request.user.save(update_fields=["password"])

            outstanding_tokens = OutstandingToken.objects.filter(
                user=request.user
            )

            for outstanding_token in outstanding_tokens:
                BlacklistedToken.objects.get_or_create(
                    token=outstanding_token
                )

        return Response(
            {
                "success": True,
                "message": (
                    "Password changed successfully. "
                    "Please log in again on your other devices."
                ),
            },
            status=status.HTTP_200_OK,
        )


# ==================================================
# DELETE ACCOUNT
# ==================================================

class DeleteAccountView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        password = request.data.get("password", "")
        confirmation = request.data.get("confirmation", "")

        if confirmation != "DELETE":
            return Response(
                {
                    "success": False,
                    "message": "Type DELETE to confirm account deletion.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not request.user.check_password(password):
            return Response(
                {
                    "success": False,
                    "message": "Password is incorrect.",
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Block deletion if the user owns hubs/events to avoid
        # cascading destruction of shared resources.
        from hubs.models import Hub
        from events.models import Event

        if Hub.objects.filter(owner=request.user).exists():
            return Response(
                {
                    "success": False,
                    "message": (
                        "You own one or more Hubs. Transfer or delete "
                        "them before deleting your account."
                    ),
                },
                status=status.HTTP_409_CONFLICT,
            )

        if Event.objects.filter(
            Q(created_by=request.user) | Q(organising_user=request.user)
        ).exists():
            return Response(
                {
                    "success": False,
                    "message": (
                        "You have created events. Remove them before "
                        "deleting your account."
                    ),
                },
                status=status.HTTP_409_CONFLICT,
            )

        user = request.user
        user.delete()

        return Response(
            {
                "success": True,
                "message": "Account deleted.",
            },
            status=status.HTTP_200_OK,
        )
