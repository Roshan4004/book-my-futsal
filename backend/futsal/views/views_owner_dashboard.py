"""
Owner Dashboard API — split into two endpoints for fast UX.

Endpoints:
  GET /futsal/me/dashboard/summary/   — Fast: stats + profile + schedules
  GET /futsal/me/dashboard/activity/  — Heavier: today's slots, recent bookings, reviews
                                        ?date=YYYY-MM-DD for slot day navigation

Both tagged as "Owner Dashboard" in Swagger.
"""

from datetime import date, timedelta
from django.db.models import Avg, Sum, Q, Prefetch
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

