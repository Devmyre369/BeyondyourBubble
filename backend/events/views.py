
import uuid
from decimal import Decimal, InvalidOperation

from django.db import IntegrityError, transaction
from django.db.models import BooleanField, Case, Exists, IntegerField, OuterRef, Q, Value, When
from django.utils.dateparse import parse_date
from django.utils import timezone

from rest_framework import generics, status
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated, IsAdminUser
from rest_framework.response import Response
from rest_framework.views import APIView

from hubs.models import Hub
from hubs.models import HubMembership

from .association import association_eligible_events
from .models import Event, EventRegistration, EventReport, EventReportAction
from .pagination import EventPagination
from .permissions import can_manage_event, can_submit_hub_event
from .serializers import (
    EventChoiceSerializer,
    EventDiscoverySerializer,
    ProfileEventSerializer,
    EventSubmissionSerializer,
    CommunityEventSubmissionSerializer,
    EventModerationQueueSerializer,
    EventModerationReviewSerializer,
    EventAttendanceCheckInSerializer,
    EventAttendanceDetailSerializer,
    EventAttendanceRosterSerializer,
    HubEventManagementSerializer,
    EventUpdateSerializer,
    EventReportSubmissionSerializer,
)
from .services.attendance_service import (
    get_attendance_event,
    record_event_attendance,
    validate_attendance_event,
)
from .services.event_service import update_event, cancel_event, request_community_cancellation, resubmit_event, create_community_event_submission
from .services.moderation_service import review_event
from .services.profile_events_service import get_profile_events_queryset
from .services.event_image_service import EventImageError, upload_event_cover_image
from vibespace.models import Moment
from vibespace.service.moment_image_service import MomentImageError, upload_moment_image, delete_moment_image


class EventDiscoveryListCreateView(generics.ListCreateAPIView):
    """
    GET: Discover approved and published events.
    POST: Submit an event through an eligible Hub.
    """

    permission_classes = [IsAuthenticated]
    pagination_class = EventPagination

    def create(self, request, *args, **kwargs):
        submission = self.get_serializer(data=request.data)
        submission.is_valid(raise_exception=True)
        event = submission.save()
        return Response(
            HubEventManagementSerializer(event).data,
            status=status.HTTP_201_CREATED,
        )

    def get_queryset(self):
        user = self.request.user

        if user.is_authenticated:
            member_hub_ids = list(
                HubMembership.objects.filter(
                    user=user,
                    status=HubMembership.Status.APPROVED,
                ).values_list("hub_id", flat=True)
            )
            visibility = (
                Q(
                    status=Event.Status.PUBLISHED,
                    moderation_status=Event.ModerationStatus.APPROVED,
                )
                | Q(
                    organising_hub_id__in=member_hub_ids,
                    moderation_status=Event.ModerationStatus.PENDING,
                )
                | Q(
                    organising_user=user,
                    moderation_status=Event.ModerationStatus.PENDING,
                )
            )
            if getattr(user, "is_staff", False):
                visibility |= Q(
                    moderation_status__in=[
                        Event.ModerationStatus.PENDING,
                        Event.ModerationStatus.REJECTED,
                    ]
                )
        else:
            visibility = Q(
                status=Event.Status.PUBLISHED,
                moderation_status=Event.ModerationStatus.APPROVED,
            )

        queryset = Event.objects.filter(
            Q(organising_hub__is_active=True)
            | Q(organising_hub__isnull=True, organising_user__is_active=True)
            | Q(organiser_kind=Event.OrganiserKind.EXTERNAL),
        ).filter(visibility).select_related(
            "organising_hub",
            "organising_user",
            "organising_user__profile",
            "created_by",
        )

        if user.is_authenticated:
            queryset = queryset.annotate(
                is_registered=Exists(EventRegistration.objects.filter(
                    event_id=OuterRef("pk"), user=user,
                    status=EventRegistration.Status.REGISTERED,
                )),
                can_manage_event=Case(
                    When(organising_user=user, then=Value(True)),
                    When(community_manager=user, then=Value(True)),
                    default=Exists(HubMembership.objects.filter(
                        hub_id=OuterRef("organising_hub_id"),
                        user=user,
                        status=HubMembership.Status.APPROVED,
                        role__in=(
                            HubMembership.Role.OWNER,
                            HubMembership.Role.ADMIN,
                            HubMembership.Role.EDITOR,
                        ),
                    )),
                    output_field=BooleanField(),
                ),
            )
        else:
            queryset = queryset.annotate(
                is_registered=Value(False, output_field=BooleanField()),
                can_manage_event=Value(False, output_field=BooleanField()),
            )

        search = self.request.query_params.get("search")
        category = self.request.query_params.get("category")
        city = self.request.query_params.get("city")
        event_format = self.request.query_params.get("format")
        hub_id = self.request.query_params.get("hub_id")
        upcoming = self.request.query_params.get("upcoming")
        date_values = {}

        for name in ("date_from", "date_to"):
            raw_value = self.request.query_params.get(name, "").strip()
            if not raw_value:
                date_values[name] = None
                continue

            try:
                parsed_value = parse_date(raw_value)
            except ValueError:
                parsed_value = None
            if parsed_value is None:
                raise ValidationError({
                    name: "Provide a valid date in YYYY-MM-DD format."
                })
            date_values[name] = parsed_value

        date_from = date_values["date_from"]
        date_to = date_values["date_to"]
        if date_from and date_to and date_from > date_to:
            raise ValidationError({
                "date_to": "The end date must be on or after the start date."
            })

        if hub_id:
            queryset = queryset.filter(organising_hub_id=hub_id)
        if upcoming in ("1", "true", "yes"):
            queryset = queryset.filter(starts_at__gte=timezone.now())

        if search:
            queryset = queryset.filter(
                Q(title__icontains=search)
                | Q(description__icontains=search)
                | Q(venue_name__icontains=search)
                | Q(venue_address__icontains=search)
                | Q(city__icontains=search)
                | Q(
                    organising_hub__college_or_parent_organisation__icontains=search
                )
            )

        if category:
            queryset = queryset.filter(category=category)

        if city:
            queryset = queryset.filter(city__icontains=city)

        if event_format:
            queryset = queryset.filter(format=event_format)

        if date_from:
            queryset = queryset.filter(
                Q(ends_at__date__gte=date_from)
                | Q(ends_at__isnull=True, starts_at__date__gte=date_from)
            )
        if date_to:
            queryset = queryset.filter(starts_at__date__lte=date_to)

        now = timezone.now()
        return queryset.annotate(
            date_group=Case(
                When(
                    starts_at__lte=now,
                    then=Case(
                        When(Q(ends_at__gte=now) | Q(ends_at__isnull=True), then=Value(0)),
                        default=Value(2),
                        output_field=IntegerField(),
                    ),
                ),
                When(starts_at__gt=now, then=Value(1)),
                When(starts_at__isnull=True, then=Value(1)),
                When(ends_at__lt=now, then=Value(2)),
                default=Value(3),
                output_field=IntegerField(),
            )
        ).order_by("date_group", "starts_at", "-created_at")

    def get_serializer_class(self):
        if self.request.method == "POST":
            return EventSubmissionSerializer

        return EventDiscoverySerializer

    def get_permissions(self):
        if self.request.method == "POST":
            return [IsAuthenticated()]
        return [IsAuthenticated()]


class EventMapView(EventDiscoveryListCreateView):
    """
    Return geocoded discovery events inside a map viewport.

    Reuses existing discovery visibility rules, filters,
    annotations and related-object loading.
    """

    pagination_class = None
    http_method_names = ["get", "head", "options"]

    MAX_MARKERS = 200

    def get_queryset(self):
        params = self.request.query_params
        bounds = {}
        date_values = {}

        for name in ("date_from", "date_to"):
            raw_value = params.get(name, "").strip()
            if not raw_value:
                date_values[name] = None
                continue

            try:
                parsed_value = parse_date(raw_value)
            except ValueError:
                parsed_value = None
            if parsed_value is None:
                raise ValidationError({
                    name: "Provide a valid date in YYYY-MM-DD format."
                })
            date_values[name] = parsed_value

        for name in ("south", "west", "north", "east"):
            raw_value = params.get(name)

            if raw_value is None or not raw_value.strip():
                raise ValidationError({
                    name: "This viewport parameter is required."
                })

            try:
                value = Decimal(raw_value)
            except (InvalidOperation, TypeError, ValueError):
                raise ValidationError({
                    name: "Provide a valid numeric coordinate."
                })

            if not value.is_finite():
                raise ValidationError({
                    name: "Coordinate must be a finite number."
                })

            bounds[name] = value

        south = bounds["south"]
        west = bounds["west"]
        north = bounds["north"]
        east = bounds["east"]

        if not -90 <= south <= 90:
            raise ValidationError({
                "south": "Latitude must be between -90 and 90."
            })

        if not -90 <= north <= 90:
            raise ValidationError({
                "north": "Latitude must be between -90 and 90."
            })

        if not -180 <= west <= 180:
            raise ValidationError({
                "west": "Longitude must be between -180 and 180."
            })

        if not -180 <= east <= 180:
            raise ValidationError({
                "east": "Longitude must be between -180 and 180."
            })

        if south >= north:
            raise ValidationError({
                "viewport": "South must be less than north."
            })

        if west == east:
            raise ValidationError({
                "viewport": (
                    "West and east must not be equal."
                )
            })

        date_from = date_values["date_from"]
        date_to = date_values["date_to"]
        if date_from and date_to and date_from > date_to:
            raise ValidationError({
                "date_to": "The end date must be on or after the start date."
            })

        queryset = super().get_queryset().filter(
            status=Event.Status.PUBLISHED,
            moderation_status=Event.ModerationStatus.APPROVED,
            lifecycle_status=Event.LifecycleStatus.ACTIVE,
            format__in=(Event.Format.OFFLINE, Event.Format.HYBRID),
            venue_latitude__isnull=False,
            venue_longitude__isnull=False,
            venue_latitude__gte=south,
            venue_latitude__lte=north,
        )

        if west < east:
            queryset = queryset.filter(
                venue_longitude__gte=west,
                venue_longitude__lte=east,
            )
        else:
            queryset = queryset.filter(
                Q(venue_longitude__gte=west)
                | Q(venue_longitude__lte=east)
            )

        if date_from:
            queryset = queryset.filter(starts_at__date__gte=date_from)
        if date_to:
            queryset = queryset.filter(starts_at__date__lte=date_to)

        return queryset

    def list(self, request, *args, **kwargs):
        queryset = self.get_queryset()

        events = list(queryset[:self.MAX_MARKERS + 1])
        truncated = len(events) > self.MAX_MARKERS
        events = events[:self.MAX_MARKERS]

        serializer = self.get_serializer(events, many=True)

        return Response({
            "count": len(events),
            "truncated": truncated,
            "results": serializer.data,
        })


class MyRegisteredEventsView(generics.ListAPIView):
    """
    List events the authenticated user is currently registered for.

    Includes completed events when the registration remains active.
    Excludes cancelled registrations and events unavailable for association.
    """

    serializer_class = EventDiscoverySerializer
    permission_classes = [IsAuthenticated]
    pagination_class = EventPagination

    def get_queryset(self):
        return get_profile_events_queryset(
            user=self.request.user,
            category="registered",
        ).annotate(
            is_registered=Value(True, output_field=BooleanField()),
        )


class CommunityEventSubmissionView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        try:
            submission_token = uuid.UUID(request.headers.get("Idempotency-Key", ""))
        except (ValueError, TypeError, AttributeError):
            raise ValidationError({"Idempotency-Key": "Provide a valid UUID idempotency key."})

        existing = Event.objects.filter(submission_token=submission_token).first()
        if existing:
            if existing.created_by_id != request.user.pk:
                raise PermissionDenied("This submission token belongs to another account.")
            moment = existing.moments.filter(
                event_relationship_kind=Moment.EventRelationshipKind.ANNOUNCEMENT
            ).first()
            if moment is None:
                raise ValidationError({"submission": "The prior submission is incomplete and needs staff review."})
            return self.response(existing, moment, created=False)

        serializer = CommunityEventSubmissionSerializer(data=request.data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        uploaded_file = request.FILES.get("image")
        if not uploaded_file:
            raise ValidationError({"image": "An announcement Moment image is required."})

        try:
            image_data = upload_moment_image(user_id=request.user.id, uploaded_file=uploaded_file)
        except MomentImageError as error:
            raise ValidationError({"image": str(error)}) from error

        try:
            event, moment, created = create_community_event_submission(
                user=request.user,
                validated_data=serializer.validated_data,
                image_data=image_data,
                submission_token=submission_token,
            )
        except IntegrityError:
            try:
                delete_moment_image(image_data["cloudinary_public_id"])
            except MomentImageError:
                pass
            existing = Event.objects.filter(submission_token=submission_token, created_by=request.user).first()
            if existing:
                moment = existing.moments.filter(event_relationship_kind=Moment.EventRelationshipKind.ANNOUNCEMENT).first()
                if moment:
                    return self.response(existing, moment, created=False)
            raise
        except Exception:
            try:
                delete_moment_image(image_data["cloudinary_public_id"])
            except MomentImageError:
                pass
            raise

        if not created:
            try:
                delete_moment_image(image_data["cloudinary_public_id"])
            except MomentImageError:
                pass

        return self.response(event, moment, created=created)

    @staticmethod
    def response(event, moment, *, created):
        return Response({
            "event": {
                "id": str(event.id),
                "status": event.status,
                "publication_state": event.publication_state,
                "moderation_status": event.moderation_status,
            },
            "moment": {
                "id": str(moment.id),
                "event_relationship_kind": moment.event_relationship_kind,
                "publicly_visible": event.publication_state == Event.PublicationState.PUBLISHED
                    and event.moderation_status == Event.ModerationStatus.APPROVED,
            },
            "created": created,
            "message": "Event and announcement Moment submitted for BYB moderation.",
        }, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)


class EventDiscoveryDetailView(generics.RetrieveAPIView):
    """
    Retrieve an approved and published event.
    """

    serializer_class = EventDiscoverySerializer
    permission_classes = [IsAuthenticated]
    lookup_field = "id"

    def get_queryset(self):
        queryset = Event.objects.filter(
            status=Event.Status.PUBLISHED,
            moderation_status=Event.ModerationStatus.APPROVED,
        ).filter(
            Q(organising_hub__is_active=True)
            | Q(organising_hub__isnull=True, organising_user__is_active=True)
            | Q(organiser_kind=Event.OrganiserKind.EXTERNAL),
        ).select_related(
            "organising_hub",
            "organising_user",
            "organising_user__profile",
            "created_by",
        )
        user = self.request.user
        if user.is_authenticated:
            return queryset.annotate(
                is_registered=Exists(EventRegistration.objects.filter(
                    event_id=OuterRef("pk"), user=user,
                    status=EventRegistration.Status.REGISTERED,
                )),
                can_manage_event=Case(
                    When(organising_user=user, then=Value(True)),
                    When(community_manager=user, then=Value(True)),
                    default=Exists(HubMembership.objects.filter(
                        hub_id=OuterRef("organising_hub_id"),
                        user=user,
                        status=HubMembership.Status.APPROVED,
                        role__in=(HubMembership.Role.OWNER, HubMembership.Role.ADMIN, HubMembership.Role.EDITOR),
                    )),
                    output_field=BooleanField(),
                ),
            )
        return queryset.annotate(
            is_registered=Value(False, output_field=BooleanField()),
            can_manage_event=Value(False, output_field=BooleanField()),
        )


class EventRegistrationView(APIView):
    permission_classes = [IsAuthenticated]

    def get_event(self, event_id):
        event = Event.objects.filter(
            id=event_id,
            status=Event.Status.PUBLISHED,
            moderation_status=Event.ModerationStatus.APPROVED,
        ).filter(
            Q(organising_hub__is_active=True)
            | Q(organising_hub__isnull=True, organising_user__is_active=True)
            | Q(organiser_kind=Event.OrganiserKind.EXTERNAL),
        ).first()
        if event is None:
            raise NotFound("Event not found.")
        if event.registration_mode != Event.RegistrationMode.INTERNAL:
            raise ValidationError({"registration_mode": "This Event does not use BYB registration."})
        return event

    def get(self, request, event_id):
        event = self.get_event(event_id)
        registered = EventRegistration.objects.filter(
            event=event, user=request.user,
            status=EventRegistration.Status.REGISTERED,
        ).exists()
        return Response({"event_id": str(event.id), "is_registered": registered})

    def post(self, request, event_id):
        event = self.get_event(event_id)
        if (
            not event.starts_at
            or event.starts_at <= timezone.now()
            or (event.ends_at and event.ends_at <= timezone.now())
        ):
            return Response({"detail": "Registration is closed for this event."}, status=status.HTTP_400_BAD_REQUEST)
        with transaction.atomic():
            registration, created = EventRegistration.objects.get_or_create(
                event=event, user=request.user,
                defaults={
                    "status": EventRegistration.Status.REGISTERED,
                    "user_username_snapshot": request.user.username,
                },
            )
            if not created and registration.status != EventRegistration.Status.REGISTERED:
                registration.status = EventRegistration.Status.REGISTERED
                registration.save(update_fields=["status", "updated_at"])
        return Response({"event_id": str(event.id), "is_registered": True}, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)

    def delete(self, request, event_id):
        event = self.get_event(event_id)
        EventRegistration.objects.filter(
            event=event, user=request.user,
            status=EventRegistration.Status.REGISTERED,
        ).update(status=EventRegistration.Status.CANCELLED, updated_at=timezone.now())
        return Response({"event_id": str(event.id), "is_registered": False})


class EventReportCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, event_id):
        event = Event.objects.filter(
            id=event_id,
            status=Event.Status.PUBLISHED,
            moderation_status=Event.ModerationStatus.APPROVED,
        ).filter(
            Q(organising_hub__is_active=True)
            | Q(organising_hub__isnull=True, organising_user__is_active=True)
            | Q(organiser_kind=Event.OrganiserKind.EXTERNAL),
        ).first()
        if event is None:
            raise NotFound("Event not found.")

        serializer = EventReportSubmissionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                report = EventReport.objects.create(
                    event=event,
                    reporter=request.user,
                    reporter_username_snapshot=request.user.username,
                    category=serializer.validated_data["category"],
                    explanation=serializer.validated_data.get("explanation", ""),
                )
                EventReportAction.objects.create(
                    report=report,
                    action=EventReportAction.Action.SUBMITTED,
                    actor=request.user,
                    actor_username_snapshot=request.user.username,
                    new_status=report.status,
                )
        except IntegrityError:
            return Response(
                {"detail": "You already have an active report for this Event."},
                status=status.HTTP_409_CONFLICT,
            )

        return Response(
            {"id": report.pk, "event_id": str(event.pk), "status": report.status},
            status=status.HTTP_201_CREATED,
        )


class EventChoiceListView(generics.ListAPIView):
    """
    Return public, approved Events available for VibeSpace association.
    """

    serializer_class = EventChoiceSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return association_eligible_events().order_by(
            "-starts_at",
            "-created_at",
        )


class HubEventManagementListView(generics.ListAPIView):
    """
    List all events belonging to a Hub.

    Only approved Hub owners, admins and editors can access it.
    Includes pending, rejected, published, cancelled and completed events.
    """

    serializer_class = HubEventManagementSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = EventPagination

    def get_queryset(self):
        hub_id = self.kwargs["hub_id"]

        try:
            hub = Hub.objects.get(
                id=hub_id,
                is_active=True,
            )
        except Hub.DoesNotExist:
            raise NotFound("Hub not found.")

        if not can_submit_hub_event(
            user=self.request.user,
            hub=hub,
        ):
            raise PermissionDenied(
                "Only approved Hub owners, administrators and editors "
                "can manage this Hub's events."
            )

        return Event.objects.filter(
            organising_hub=hub,
        ).select_related(
            "organising_hub",
            "created_by",
            "reviewed_by",
        ).prefetch_related(
            "moderation_history__reviewer",
        ).order_by("-created_at")


class IndividualEventManagementListView(generics.ListAPIView):
    """List Events for which the authenticated user is the individual organiser."""

    serializer_class = HubEventManagementSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = EventPagination

    def get_queryset(self):
        return Event.objects.filter(
            Q(organising_user=self.request.user, organising_hub__isnull=True)
            | Q(
                organiser_kind=Event.OrganiserKind.EXTERNAL,
                community_manager=self.request.user,
            ),
        ).select_related(
            "organising_user",
            "organising_user__profile",
            "created_by",
            "reviewed_by",
        ).prefetch_related(
            "moderation_history__reviewer",
        ).order_by("-created_at")


class EventManagementDetailView(APIView):
    """
    Retrieve or update an event belonging to a Hub.

    GET: Retrieve event management details.
    PUT: Full update.
    PATCH: Partial update.
    """

    permission_classes = [IsAuthenticated]

    def get_event(self, event_id, user):
        event = (
            Event.objects
            .select_related("organising_hub", "organising_user")
            .filter(id=event_id)
            .first()
        )

        if event is None:
            raise NotFound("Event not found.")

        if not can_manage_event(user=user, event=event):
            raise PermissionDenied(
                "You do not have permission to manage this Hub event."
            )

        return event

    def get(self, request, event_id):
        event = self.get_event(event_id, request.user)

        serializer = HubEventManagementSerializer(event)

        return Response(serializer.data)

    def put(self, request, event_id):
        return self.update(request, event_id, partial=False)

    def patch(self, request, event_id):
        return self.update(request, event_id, partial=True)

    def update(self, request, event_id, partial):
        event = self.get_event(event_id, request.user)

        serializer = EventUpdateSerializer(
            event,
            data=request.data,
            partial=partial,
        )
        serializer.is_valid(raise_exception=True)

        updated_event = update_event(
            event_id=event.id,
            user=request.user,
            validated_data=serializer.validated_data,
        )

        return Response(
            HubEventManagementSerializer(updated_event).data
        )


class EventAttendanceView(generics.ListAPIView):
    serializer_class = EventAttendanceRosterSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = EventPagination

    def get_queryset(self):
        event = get_attendance_event(
            event_id=self.kwargs["event_id"],
            user=self.request.user,
        )
        validate_attendance_event(event)
        return (
            EventRegistration.objects
            .filter(event=event)
            .filter(
                Q(status=EventRegistration.Status.REGISTERED)
                | Q(attendance__isnull=False)
            )
            .select_related(
                "user__profile",
                "attendance__verified_by__profile",
            )
            .order_by("created_at", "id")
        )

    def post(self, request, event_id):
        serializer = EventAttendanceCheckInSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        attendance = record_event_attendance(
            event_id=event_id,
            registration_id=serializer.validated_data["registration_id"],
            user=request.user,
        )
        return Response(
            EventAttendanceDetailSerializer(attendance).data,
            status=status.HTTP_201_CREATED,
        )


class EventManagementCancelView(APIView):
    """
    Cancel an upcoming published event belonging to a Hub.

    Only the actual Hub Owner can cancel an event.
    A cancellation reason is mandatory.
    Associated users are notified.
    """

    permission_classes = [IsAuthenticated]

    def post(self, request, event_id):
        event_obj = Event.objects.filter(id=event_id).first()
        if event_obj is None:
            raise NotFound("Event not found.")
        if event_obj.organiser_kind == Event.OrganiserKind.EXTERNAL:
            event_obj = request_community_cancellation(
                event_id=event_id,
                user=request.user,
                reason=request.data.get("reason", ""),
            )
            return Response({
                "success": True,
                "message": "Cancellation request submitted for BYB staff review.",
                "event_id": str(event_obj.id),
                "cancellation_requested_at": event_obj.cancellation_requested_at,
                "moderation_status": event_obj.moderation_status,
            }, status=status.HTTP_202_ACCEPTED)
        event, notifications_created = cancel_event(
            event_id=event_id,
            user=request.user,
            reason=request.data.get("reason", ""),
        )

        return Response({
            "success": True,
            "message": (
                "Event cancelled successfully. "
                "Associated users have been notified."
            ),
            "event_id": str(event.id),
            "status": event.status,
            "moderation_status": event.moderation_status,
            "cancellation_reason": event.cancellation_reason,
            "cancelled_at": event.cancelled_at,
            "notifications_created": notifications_created,
        }, status=status.HTTP_200_OK)


class EventModerationQueueView(generics.ListAPIView):
    """
    List events awaiting BYB staff moderation.
    """

    serializer_class = EventModerationQueueSerializer
    permission_classes = [IsAdminUser]
    pagination_class = EventPagination

    def get_queryset(self):
        queryset = Event.objects.filter(
            Q(moderation_status=Event.ModerationStatus.PENDING)
            | (
                Q(cancellation_requested_at__isnull=False)
                & ~Q(
                    status__in=[
                        Event.Status.CANCELLED,
                        Event.Status.COMPLETED,
                        Event.Status.ARCHIVED,
                    ]
                )
            ),
        ).filter(
            Q(organising_hub__is_active=True)
            | Q(organising_hub__isnull=True, organising_user__is_active=True)
            | Q(organiser_kind=Event.OrganiserKind.EXTERNAL),
        ).select_related(
            "organising_hub",
            "organising_user",
            "organising_user__profile",
            "created_by",
        )
        params = self.request.query_params
        search = params.get("search", "").strip()
        category = params.get("category")
        event_format = params.get("format")
        city = params.get("city", "").strip()
        hub_id = params.get("hub_id")
        hub = params.get("hub", "").strip()
        submitted_after = params.get("submitted_after")
        submitted_before = params.get("submitted_before")

        if search:
            queryset = queryset.filter(title__icontains=search)
        if category:
            queryset = queryset.filter(category=category)
        if event_format:
            queryset = queryset.filter(format=event_format)
        if city:
            queryset = queryset.filter(city__icontains=city)
        if hub_id:
            queryset = queryset.filter(organising_hub_id=hub_id)
        if hub:
            try:
                hub_uuid = uuid.UUID(hub)
            except ValueError:
                queryset = queryset.filter(
                    Q(organising_hub__name__icontains=hub)
                    | Q(organising_hub__slug__icontains=hub)
                )
            else:
                queryset = queryset.filter(organising_hub_id=hub_uuid)
        for param, lookup in ((submitted_after, "created_at__date__gte"), (submitted_before, "created_at__date__lte")):
            if param:
                parsed = parse_date(param)
                if not parsed:
                    raise ValidationError({"date": "Submission dates must use YYYY-MM-DD."})
                queryset = queryset.filter(**{lookup: parsed})
        return queryset.order_by("created_at")


class EventModerationReviewView(APIView):
    """
    Approve or reject a pending event.
    """

    permission_classes = [IsAdminUser]

    def post(self, request, event_id):
        serializer = EventModerationReviewSerializer(
            data=request.data
        )
        serializer.is_valid(raise_exception=True)

        event = review_event(
            event_id=event_id,
            reviewer=request.user,
            decision=serializer.validated_data["decision"],
            review_notes=serializer.validated_data.get(
                "review_notes",
                "",
            ),
            review_category=serializer.validated_data.get("review_category", ""),
        )

        decision = serializer.validated_data["decision"]
        messages = {
            "approve": "Event approved and published.",
            "reject": "Event rejected.",
            "changes_requested": "Changes requested from the organiser.",
            "suspend": "Event suspended.",
            "restore": "Event restored.",
            "approve_cancellation": "Event cancellation approved.",
        }

        return Response({
            "message": messages.get(decision, "Moderation decision saved."),
            "event_id": str(event.id),
            "status": event.status,
            "moderation_status": event.moderation_status,
            "review_notes": event.review_notes,
            "review_category": event.review_category,
            "reviewed_at": event.reviewed_at,
        })


class EventResubmissionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, event_id):
        event = resubmit_event(event_id=event_id, user=request.user)
        return Response({
            "event_id": str(event.id),
            "status": event.status,
            "publication_state": event.publication_state,
            "moderation_status": event.moderation_status,
        }, status=status.HTTP_200_OK)


class EventDuplicateSuggestionsView(APIView):
    permission_classes = [IsAdminUser]

    def get(self, request, event_id):
        event = Event.objects.filter(id=event_id).first()
        if event is None:
            raise NotFound("Event not found.")
        normalized_title = event.title.strip()
        match_filter = Q()
        if event.official_source_url:
            match_filter |= Q(official_source_url=event.official_source_url)
        if event.external_registration_url:
            match_filter |= Q(external_registration_url=event.external_registration_url)
        if normalized_title and event.starts_at:
            match_filter |= Q(
                title__iexact=normalized_title,
                starts_at__date=event.starts_at.date(),
            )
        if not match_filter:
            return Response([])
        candidates = (
            Event.objects.exclude(id=event.id)
            .filter(match_filter)
            .order_by("-created_at")[:20]
        )
        return Response([{
            "id": str(item.id),
            "title": item.title,
            "starts_at": item.starts_at,
            "venue_name": item.venue_name,
            "city": item.city,
            "official_source_url": item.official_source_url,
            "exact_source_match": bool(event.official_source_url and event.official_source_url == item.official_source_url),
            "exact_registration_match": bool(event.external_registration_url and event.external_registration_url == item.external_registration_url),
        } for item in candidates])


class EventDuplicateLinkView(APIView):
    permission_classes = [IsAdminUser]

    def post(self, request, event_id):
        event = Event.objects.filter(id=event_id).first()
        canonical = Event.objects.filter(id=request.data.get("canonical_event_id")).first()
        if event is None or canonical is None:
            raise NotFound("Event or canonical Event not found.")
        if event.id == canonical.id or canonical.duplicate_of_id == event.id:
            raise ValidationError({"canonical_event_id": "Duplicate links cannot point to themselves or create a direct cycle."})
        event.duplicate_of = canonical
        event.save(update_fields=["duplicate_of", "updated_at"])
        return Response({"event_id": str(event.id), "canonical_event_id": str(canonical.id)})


class EventCoverImageUploadView(APIView):
    """
    Upload a cover image for an existing event.

    POST /events/manage/<event_id>/cover-image/
    Accepts a multipart/form-data request with an "image" file field.
    Returns the updated managed event representation.
    """

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request, event_id):
        event = (
            Event.objects
            .select_related("organising_hub", "organising_user")
            .filter(id=event_id)
            .first()
        )

        if event is None:
            raise NotFound("Event not found.")

        if not can_manage_event(user=request.user, event=event):
            raise PermissionDenied(
                "You do not have permission to manage this Hub event."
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
            image_url = upload_event_cover_image(
                event_id=event.id,
                uploaded_file=uploaded_file,
            )
        except EventImageError as exc:
            return Response(
                {
                    "success": False,
                    "message": str(exc),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        event = update_event(
            event_id=event.id,
            user=request.user,
            validated_data={"cover_image_url": image_url},
        )

        return Response(
            {
                "success": True,
                "message": "Cover image uploaded successfully.",
                "cover_image_url": image_url,
                "event": HubEventManagementSerializer(event).data,
            },
            status=status.HTTP_200_OK,
        )
