from django.db import IntegrityError, transaction
from django.utils import timezone

from rest_framework import status
from rest_framework.exceptions import APIException, NotFound, PermissionDenied, ValidationError

from events.models import Event, EventAttendance, EventRegistration
from events.permissions import can_manage_event


class AttendanceConflict(APIException):
    status_code = status.HTTP_409_CONFLICT
    default_detail = "Attendance has already been recorded for this registration."
    default_code = "attendance_already_recorded"


def get_attendance_event(*, event_id, user, for_update=False):
    if for_update:
        # Event state transitions also lock this row; do not join-lock the Hub.
        queryset = Event.objects.select_for_update()
    else:
        queryset = Event.objects.select_related("organising_hub", "organising_user")

    event = queryset.filter(id=event_id).first()
    if event is None:
        raise NotFound("Event not found.")

    if event.organising_hub_id and not event.organising_hub.is_active:
        raise NotFound("Event not found.")
    if event.organising_user_id and not event.organising_user.is_active:
        raise NotFound("Event not found.")

    if not can_manage_event(user=user, event=event):
        raise PermissionDenied(
            "Only an authorised Event organiser can manage attendance."
        )

    return event


def validate_attendance_event(event):
    if (
        event.status != Event.Status.PUBLISHED
        or event.moderation_status != Event.ModerationStatus.APPROVED
    ):
        raise ValidationError({
            "event": "Attendance is only available for published, approved Events."
        })


@transaction.atomic
def record_event_attendance(*, event_id, registration_id, user):
    event = get_attendance_event(
        event_id=event_id,
        user=user,
    )

    registration = (
        EventRegistration.objects
        .select_for_update(of=("self",))
        .select_related("user")
        .filter(id=registration_id, event_id=event.id)
        .first()
    )
    if registration is None:
        raise NotFound("Registration not found.")

    if EventAttendance.objects.filter(registration=registration).exists():
        raise AttendanceConflict()

    if registration.status != EventRegistration.Status.REGISTERED:
        raise ValidationError({
            "registration": "Only currently registered attendees can be checked in."
        })

    event = get_attendance_event(
        event_id=event_id,
        user=user,
        for_update=True,
    )
    validate_attendance_event(event)

    now = timezone.now()
    if (
        event.starts_at is None
        or event.ends_at is None
        or now < event.starts_at
        or now > event.ends_at
    ):
        raise ValidationError({
            "event": "Check-in is only available during the scheduled Event time."
        })

    try:
        with transaction.atomic():
            return EventAttendance.objects.create(
                registration=registration,
                verified_by=user,
                verification_method=(
                    EventAttendance.VerificationMethod.MANAGER_MANUAL
                ),
            )
    except IntegrityError:
        if EventAttendance.objects.filter(registration=registration).exists():
            raise AttendanceConflict()
        raise
