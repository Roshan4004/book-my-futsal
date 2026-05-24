"""
Owner Dashboard API — split into two endpoints for fast UX.

Endpoints:
  GET /futsal/me/dashboard/summary/   — Fast: stats + profile + schedules
  GET /futsal/me/dashboard/activity/  — Heavier: today's slots, recent bookings, reviews
                                        ?date=YYYY-MM-DD for slot day navigation

Both tagged as "Owner Dashboard" in Swagger.
"""

from datetime import date, timedelta, datetime
from django.db import transaction
from django.db.models import Avg, Sum, Q, Prefetch
from django.template.loader import render_to_string
from django.utils import timezone
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import extend_schema, OpenApiParameter
from drf_spectacular.types import OpenApiTypes

from accounts.permissions import IsOwner
from accounts.exceptions import CustomDetailedError
from futsal.models import Futsal, WeeklySchedule
from slots_booking.models import SlotInstance, Booking, Review
from slots_booking.utilities.notification_service import notify
from accounts.utilities.django_email_helpers import send_email_django_async
from slots_booking.utilities.elapsed_marker import mark_elapsed_slots
from slots_booking.utilities.booking_finalizer import finalize_elapsed_bookings

from futsal.serializers.dashboard_serializers import (
    DashboardFutsalCompactSerializer,
    DashboardStatsSerializer,
    ScheduleCompactSerializer,
    SlotWithBookingSerializer,
    RecentBookingSerializer,
    RecentReviewSerializer,
    DashboardSummaryResponseSerializer,
    DashboardActivityResponseSerializer,
)


def _get_owner_futsal(user):
    """Get the Futsal record for the current owner."""
    try:
        return Futsal.objects.get(owner=user)
    except Futsal.DoesNotExist:
        raise CustomDetailedError(
            message='No futsal found for your account.',
            error_reason='no_futsal',
            status_code=status.HTTP_404_NOT_FOUND,
        )


def _format_notification_time(time_value):
    """Format a time value for human-readable notifications."""
    return time_value.strftime('%I:%M %p').lstrip('0')


def _format_slot_range(slot_date, start_time, end_time):
    """Format a slot date/time range for notifications and email content."""
    return (
        f"{slot_date.strftime('%b %d, %Y')} "
        f"{_format_notification_time(start_time)} - {_format_notification_time(end_time)}"
    )


def _is_slot_upcoming(slot, now):
    """Return True if the slot is still upcoming from the owner's current local time."""
    if slot.date > now.date():
        return True
    if slot.date < now.date():
        return False
    return slot.start_time > now.time()


class OwnerDashboardViewSet(viewsets.ViewSet):
    """
    Owner Dashboard API.

    Two endpoints optimized for progressive loading:
    - summary/ loads instantly (stats + profile)
    - activity/ loads after (slots, bookings, reviews)
    """

    serializer_class = DashboardSummaryResponseSerializer  # Default for spectacular

    # ─────────────────────────────────────────────────────────
    # API 1: Summary (fast — stats + profile + schedules)
    # ─────────────────────────────────────────────────────────

    @extend_schema(
        summary="Dashboard Summary",
        description=(
            "Returns the owner's futsal profile, aggregated stats, and weekly schedule.\n"
            "This is the fast endpoint — call it first for instant rendering.\n\n"
            "Stats include: today's bookings, total bookings, pending (action required),\n"
            "average rating, total reviews, monthly revenue, total revenue,\n"
            "today's open/total slots."
        ),
        responses={200: DashboardSummaryResponseSerializer},
        tags=['Owner Dashboard'],
    )
    @action(detail=False, methods=['get'], url_path='summary', permission_classes=[IsAuthenticated, IsOwner])
    def summary(self, request):
        futsal = _get_owner_futsal(request.user)
        today = date.today()
        now = timezone.now()

        # ── Stats (all simple indexed queries) ──────────────────
        booking_qs = Booking.objects.filter(futsal=futsal)

        todays_bookings = booking_qs.filter(
            booking_date=today,
            status__in=['booked', 'pending', 'payment_requested'],
        ).count()

        total_bookings = booking_qs.filter(
            status__in=['booked', 'completed'],
        ).count()

        pending_bookings = booking_qs.filter(status='pending').count()

        review_agg = Review.objects.filter(futsal=futsal).aggregate(
            avg=Avg('rating'),
            count=Sum(1),  # faster than .count() when combined with aggregate
        )
        avg_rating = round(review_agg['avg'], 1) if review_agg['avg'] else None
        total_reviews = review_agg['count'] or 0

        revenue_this_month = booking_qs.filter(
            status='completed',
            booking_date__year=today.year,
            booking_date__month=today.month,
        ).aggregate(total=Sum('final_price'))['total'] or 0

        revenue_total = booking_qs.filter(
            status='completed',
        ).aggregate(total=Sum('final_price'))['total'] or 0

        # Expected revenue from upcoming confirmed bookings
        revenue_expected = booking_qs.filter(
            status='booked',
        ).aggregate(total=Sum('final_price'))['total'] or 0

        # Today's slot/booking finalization (mark elapsed first)
        finalize_elapsed_bookings(futsal.pk, today)
        mark_elapsed_slots(futsal.pk, today)
        slot_qs = SlotInstance.objects.filter(futsal=futsal, date=today)
        todays_total = slot_qs.count()
        todays_open = slot_qs.filter(state='open').count()

        stats = {
            'todays_bookings': todays_bookings,
            'total_bookings': total_bookings,
            'pending_bookings': pending_bookings,
            'avg_rating': avg_rating,
            'total_reviews': total_reviews,
            'revenue_this_month': revenue_this_month,
            'revenue_total': revenue_total,
            'revenue_expected': revenue_expected,
            'todays_open_slots': todays_open,
            'todays_total_slots': todays_total,
        }

        # ── Schedules ──────────────────────────────────────────
        schedules = WeeklySchedule.objects.filter(futsal=futsal).order_by('day_of_week')

        return Response({
            'success': True,
            'message': 'Dashboard summary loaded.',
            'data': {
                'futsal': DashboardFutsalCompactSerializer(futsal).data,
                'stats': stats,
                'schedules': ScheduleCompactSerializer(schedules, many=True).data,
            }
        })

    # ─────────────────────────────────────────────────────────
    # API 2: Activity (heavier — slots + bookings + reviews)
    # ─────────────────────────────────────────────────────────

    @extend_schema(
        summary="Dashboard Activity",
        description=(
            "Returns today's slot timeline (with booking info), recent bookings, "
            "and recent reviews.\n\n"
            "Use `?date=YYYY-MM-DD` to navigate the slot timeline to a different day.\n"
            "Defaults to today. If today has no slots, it will return an empty list "
            "(frontend can auto-request tomorrow)."
        ),
        parameters=[
            OpenApiParameter(
                name='date',
                type=OpenApiTypes.DATE,
                location=OpenApiParameter.QUERY,
                description='Date for the slot timeline (YYYY-MM-DD). Defaults to today.',
                required=False,
            ),
        ],
        responses={200: DashboardActivityResponseSerializer},
        tags=['Owner Dashboard'],
    )
    @action(detail=False, methods=['get'], url_path='activity', permission_classes=[IsAuthenticated, IsOwner])
    def activity(self, request):
        futsal = _get_owner_futsal(request.user)
        today = date.today()

        # ── Parse date for slot timeline ────────────────────────
        date_str = request.query_params.get('date')
        if date_str:
            try:
                query_date = date.fromisoformat(date_str)
            except ValueError:
                raise CustomDetailedError(
                    message='Invalid date format. Use YYYY-MM-DD.',
                    error_reason='invalid_date',
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
        else:
            query_date = today

        # ── Finalize bookings, then mark elapsed slots ─────
        finalize_elapsed_bookings(futsal.pk, query_date)
        mark_elapsed_slots(futsal.pk, query_date)
        slots = list(
            SlotInstance.objects.filter(
                futsal=futsal,
                date=query_date,
            ).order_by('start_time')
        )

        # Prefetch active bookings for these slots (1 extra query, not N+1)
        slot_ids = [s.pk for s in slots]
        active_bookings = {}
        if slot_ids:
            bookings_for_slots = Booking.objects.filter(
                slot_id__in=slot_ids,
                status__in=['pending', 'payment_requested', 'booked'],
            ).select_related('customer')

            for b in bookings_for_slots:
                active_bookings[b.slot_id] = b

        # Attach booking to each slot
        for slot in slots:
            slot._active_booking = active_bookings.get(slot.pk)

        open_count = sum(1 for s in slots if s.state == 'open')

        # ── Recent bookings (latest 4) ─────────────────────────
        recent_bookings = Booking.objects.filter(
            futsal=futsal,
        ).select_related('slot', 'customer').order_by('-created_at')[:4]

        # ── Recent reviews (latest 5) ──────────────────────────
        recent_reviews = Review.objects.filter(
            futsal=futsal,
        ).select_related('customer').order_by('-created_at')[:5]

        return Response({
            'success': True,
            'message': f'Activity data loaded for {query_date}.',
            'data': {
                'date': query_date.isoformat(),
                'slots': SlotWithBookingSerializer(slots, many=True).data,
                'slots_total': len(slots),
                'slots_open': open_count,
                'recent_bookings': RecentBookingSerializer(recent_bookings, many=True).data,
                'recent_reviews': RecentReviewSerializer(recent_reviews, many=True).data,
            }
        })

    # ─────────────────────────────────────────────────────────
    # API 3: Slots only (for day navigation arrows)
    # ─────────────────────────────────────────────────────────

    @extend_schema(
        summary="Dashboard Slots (Day Nav)",
        description="Lightweight endpoint returning only slots for a given date. Used by the day navigation arrows.",
        parameters=[
            OpenApiParameter(
                name='date', type=OpenApiTypes.DATE, location=OpenApiParameter.QUERY,
                description='Date (YYYY-MM-DD). Defaults to today.', required=False,
            ),
        ],
        tags=['Owner Dashboard'],
    )
    @action(detail=False, methods=['get'], url_path='slots', permission_classes=[IsAuthenticated, IsOwner])
    def slots_for_date(self, request):
        futsal = _get_owner_futsal(request.user)
        today = date.today()

        date_str = request.query_params.get('date')
        if date_str:
            try:
                query_date = date.fromisoformat(date_str)
            except ValueError:
                raise CustomDetailedError(
                    message='Invalid date format. Use YYYY-MM-DD.',
                    error_reason='invalid_date',
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
        else:
            query_date = today

        finalize_elapsed_bookings(futsal.pk, query_date)
        mark_elapsed_slots(futsal.pk, query_date)
        slots = list(SlotInstance.objects.filter(futsal=futsal, date=query_date).order_by('start_time'))

        slot_ids = [s.pk for s in slots]
        active_bookings = {}
        if slot_ids:
            for b in Booking.objects.filter(slot_id__in=slot_ids, status__in=['pending', 'payment_requested', 'booked']).select_related('customer'):
                active_bookings[b.slot_id] = b

        for slot in slots:
            slot._active_booking = active_bookings.get(slot.pk)

        return Response({
            'success': True,
            'message': f'Slots for {query_date}.',
            'data': {
                'date': query_date.isoformat(),
                'slots': SlotWithBookingSerializer(slots, many=True).data,
                'slots_total': len(slots),
                'slots_open': sum(1 for s in slots if s.state == 'open'),
            }
        })

    # ─────────────────────────────────────────────────────────
    # API 4: Slot quick actions (block / unblock)
    # ─────────────────────────────────────────────────────────

    @extend_schema(
        summary="Block or Unblock a Slot",
        description=(
            "Quick action to block an open slot or unblock a blocked slot.\n"
            "Only works on slots owned by this owner.\n\n"
            "- open → blocked (with optional reason)\n"
            "- blocked → open (clears reason)"
        ),
        tags=['Owner Dashboard'],
    )
    @action(detail=False, methods=['post'], url_path='slot-action', permission_classes=[IsAuthenticated, IsOwner])
    def slot_action(self, request):
        futsal = _get_owner_futsal(request.user)

        slot_id = request.data.get('slot_id')
        action_type = request.data.get('action')  # 'block' or 'unblock'
        reason = request.data.get('reason', '')

        if not slot_id or action_type not in ('block', 'unblock'):
            raise CustomDetailedError(
                message='slot_id and action (block/unblock) are required.',
                error_reason='invalid_input',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        try:
            slot = SlotInstance.objects.get(pk=slot_id, futsal=futsal)
        except SlotInstance.DoesNotExist:
            raise CustomDetailedError(
                message='Slot not found.',
                error_reason='slot_not_found',
                status_code=status.HTTP_404_NOT_FOUND,
            )

        if action_type == 'block':
            if slot.state != 'open':
                raise CustomDetailedError(
                    message=f'Cannot block a slot that is {slot.state}.',
                    error_reason='invalid_state',
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            slot.state = 'blocked'
            slot.blocked_reason = reason or 'Blocked by owner'
            slot.save(update_fields=['state', 'blocked_reason', 'updated_at'])
            msg = 'Slot blocked successfully.'
        else:
            if slot.state != 'blocked':
                raise CustomDetailedError(
                    message=f'Cannot unblock a slot that is {slot.state}.',
                    error_reason='invalid_state',
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            slot.state = 'open'
            slot.blocked_reason = ''
            slot.save(update_fields=['state', 'blocked_reason', 'updated_at'])
            msg = 'Slot unblocked successfully.'

        return Response({
            'success': True,
            'message': msg,
            'data': {
                'id': str(slot.pk),
                'state': slot.state,
                'blocked_reason': slot.blocked_reason,
            }
        })

    # ─────────────────────────────────────────────────────────
    # API 5: Delay an upcoming slot sequence
    # ─────────────────────────────────────────────────────────

    @extend_schema(
        summary="Delay upcoming slots from a starting slot",
        description=(
            "Delays the selected upcoming slot and every later slot on the same day by up to 30 minutes.\n"
            "A slot can only be delayed once. Booked and pending bookings affected by the shift will receive notifications."
        ),
        tags=['Owner Dashboard'],
    )
    @action(detail=False, methods=['post'], url_path='slot-delay', permission_classes=[IsAuthenticated, IsOwner])
    def slot_delay(self, request):
        futsal = _get_owner_futsal(request.user)

        slot_id = request.data.get('slot_id')
        delay_minutes_raw = request.data.get('delay_minutes')

        if not slot_id or delay_minutes_raw is None:
            raise CustomDetailedError(
                message='slot_id and delay_minutes are required.',
                error_reason='invalid_input',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        try:
            delay_minutes = int(delay_minutes_raw)
        except (TypeError, ValueError):
            raise CustomDetailedError(
                message='delay_minutes must be a number.',
                error_reason='invalid_input',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        if delay_minutes < 1 or delay_minutes > 30:
            raise CustomDetailedError(
                message='Delay must be between 1 and 30 minutes.',
                error_reason='invalid_input',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        now = timezone.localtime(timezone.now())

        with transaction.atomic():
            try:
                selected_slot = SlotInstance.objects.select_for_update().get(pk=slot_id, futsal=futsal)
            except SlotInstance.DoesNotExist:
                raise CustomDetailedError(
                    message='Slot not found.',
                    error_reason='slot_not_found',
                    status_code=status.HTTP_404_NOT_FOUND,
                )

            if selected_slot.delay_minutes > 0:
                raise CustomDetailedError(
                    message='This slot has already been delayed once.',
                    error_reason='already_delayed',
                    status_code=status.HTTP_400_BAD_REQUEST,
                )

            if not _is_slot_upcoming(selected_slot, now):
                raise CustomDetailedError(
                    message='Only upcoming slots can be delayed.',
                    error_reason='past_slot',
                    status_code=status.HTTP_400_BAD_REQUEST,
                )

            affected_slots = list(
                SlotInstance.objects.select_for_update()
                .filter(
                    futsal=futsal,
                    date=selected_slot.date,
                    start_time__gte=selected_slot.start_time,
                )
                .order_by('start_time')
            )

            if not affected_slots:
                raise CustomDetailedError(
                    message='No slots found to delay.',
                    error_reason='slot_not_found',
                    status_code=status.HTTP_404_NOT_FOUND,
                )

            # Only the initiating slot may not have been delayed before.
            # We allow later slots to have been shifted previously (they may have been
            # moved as a consequence of another owner's action). Prevent re-delaying
            # the same initiating slot only.
            if selected_slot.delay_minutes > 0:
                raise CustomDetailedError(
                    message='This slot has already been delayed once.',
                    error_reason='already_delayed',
                    status_code=status.HTTP_400_BAD_REQUEST,
                )

            old_times = {
                str(slot.pk): {
                    'start_time': slot.start_time,
                    'end_time': slot.end_time,
                }
                for slot in affected_slots
            }

            delta = timedelta(minutes=delay_minutes)
            for slot in affected_slots:
                shifted_start = datetime.combine(selected_slot.date, slot.start_time) + delta
                shifted_end = datetime.combine(selected_slot.date, slot.end_time) + delta

                if shifted_start.date() != selected_slot.date or shifted_end.date() != selected_slot.date:
                    raise CustomDetailedError(
                        message='This delay would push one or more slots into the next day.',
                        error_reason='invalid_input',
                        status_code=status.HTTP_400_BAD_REQUEST,
                    )

                slot.start_time = shifted_start.time()
                slot.end_time = shifted_end.time()
                # Mark delay_minutes only on the initiating slot. Later slots are
                # shifted in time but are not considered the initiating delayed slot.
                if slot.pk == selected_slot.pk:
                    slot.delay_minutes = delay_minutes
                    slot.save(update_fields=['start_time', 'end_time', 'delay_minutes', 'updated_at'])
                else:
                    slot.save(update_fields=['start_time', 'end_time', 'updated_at'])

            affected_bookings = list(
                Booking.objects.filter(
                    slot_id__in=[slot.pk for slot in affected_slots],
                    status__in=['pending', 'payment_requested', 'booked'],
                )
                .select_related('customer', 'slot')
                .order_by('created_at')
            )

            notified_customers = 0
            for booking in affected_bookings:
                if not booking.customer:
                    continue

                original = old_times.get(str(booking.slot_id))
                if not original:
                    continue

                # Calculate cumulative delay for this booking
                cumulative_delay = 0
                for prior_slot in affected_slots:
                    if prior_slot.pk == booking.slot_id:
                        break
                    cumulative_delay += int(prior_slot.delay_minutes or 0)
                
                # Add the current shift delay
                cumulative_delay += delay_minutes
                
                # Populate booking.delay_minutes with the cumulative delay
                booking.delay_minutes = cumulative_delay
                booking.save(update_fields=['delay_minutes'])

                new_start = booking.slot.start_time
                new_end = booking.slot.end_time
                old_range = _format_slot_range(selected_slot.date, original['start_time'], original['end_time'])
                new_range = _format_slot_range(selected_slot.date, new_start, new_end)
                delay_label = f'+{delay_minutes} minutes'
                message = (
                    f'Your booking at {futsal.name} has been updated. '
                    f'Original time: {old_range}. New time: {new_range}. '
                    f'Delay applied: {delay_label}.'
                )

                notify(
                    user=booking.customer,
                    notification_type='general',
                    title='Booking time updated',
                    message=message,
                    category='warning',
                    booking=booking,
                    push=True,
                )
                notified_customers += 1

            def _send_delay_emails():
                for booking in affected_bookings:
                    if not booking.customer or not booking.customer.email:
                        continue

                    original = old_times.get(str(booking.slot_id))
                    if not original:
                        continue

                    old_range = _format_slot_range(selected_slot.date, original['start_time'], original['end_time'])
                    new_range = _format_slot_range(selected_slot.date, booking.slot.start_time, booking.slot.end_time)
                    html = render_to_string('slots_booking/delay_booking_notification.html', {
                        'customer_name': booking.customer.full_name or 'Customer',
                        'futsal_name': futsal.name,
                        'booking_date': selected_slot.date,
                        'old_range': old_range,
                        'new_range': new_range,
                        'delay_minutes': delay_minutes,
                        'booking': booking,
                    })
                    subject = f'Booking updated: {futsal.name} on {selected_slot.date.strftime("%b %d, %Y")}'
                    send_email_django_async(subject, html, booking.customer.email)

            transaction.on_commit(_send_delay_emails)

        return Response({
            'success': True,
            'message': f'Slots delayed by {delay_minutes} minutes.',
            'data': {
                'delay_minutes': delay_minutes,
                'updated_slots': len(affected_slots),
                'notified_customers': notified_customers,
            }
        }, status=status.HTTP_200_OK)

    # ─────────────────────────────────────────────────────────
    # API 6: Bulk block open upcoming slots
    # ─────────────────────────────────────────────────────────

    @extend_schema(
        summary="Bulk block multiple slots",
        description="Blocks multiple open upcoming slots in a single request.",
        tags=['Owner Dashboard'],
    )
    @action(detail=False, methods=['post'], url_path='slot-bulk-block', permission_classes=[IsAuthenticated, IsOwner])
    def slot_bulk_block(self, request):
        futsal = _get_owner_futsal(request.user)

        slot_ids = request.data.get('slot_ids') or []
        reason = (request.data.get('reason') or 'Blocked by owner').strip() or 'Blocked by owner'

        if not isinstance(slot_ids, list) or not slot_ids:
            raise CustomDetailedError(
                message='slot_ids must be a non-empty list.',
                error_reason='invalid_input',
                status_code=status.HTTP_400_BAD_REQUEST,
            )

        now = timezone.localtime(timezone.now())

        with transaction.atomic():
            slots = list(
                SlotInstance.objects.select_for_update()
                .filter(pk__in=slot_ids, futsal=futsal)
            )

            found_ids = {str(slot.pk) for slot in slots}
            missing_ids = [str(slot_id) for slot_id in slot_ids if str(slot_id) not in found_ids]
            if missing_ids:
                raise CustomDetailedError(
                    message='One or more slots were not found.',
                    error_reason='slot_not_found',
                    status_code=status.HTTP_404_NOT_FOUND,
                )

            for slot in slots:
                if not _is_slot_upcoming(slot, now):
                    raise CustomDetailedError(
                        message='Only upcoming slots can be blocked.',
                        error_reason='past_slot',
                        status_code=status.HTTP_400_BAD_REQUEST,
                    )
                if slot.state != 'open':
                    raise CustomDetailedError(
                        message='Bulk block only works on open slots.',
                        error_reason='invalid_state',
                        status_code=status.HTTP_400_BAD_REQUEST,
                    )

            for slot in slots:
                slot.state = 'blocked'
                slot.blocked_reason = reason
                slot.save(update_fields=['state', 'blocked_reason', 'updated_at'])

        return Response({
            'success': True,
            'message': f'Blocked {len(slots)} slot(s).',
            'data': {
                'blocked_count': len(slots),
                'blocked_reason': reason,
            }
        }, status=status.HTTP_200_OK)

