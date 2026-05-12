from datetime import datetime, timedelta

from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from drf_spectacular.utils import extend_schema, OpenApiParameter, OpenApiTypes, extend_schema_view

from slots_booking.models import Booking, SlotInstance
from slots_booking.serializers.booking_serializers import (
    BookingDetailSerializer, BookingListSerializer, BookingCreateSerializer,
    ManualBookingCreateSerializer, PaymentRequestSerializer, PaymentSubmitSerializer,
    BookingRejectSerializer, CustomerCancelSerializer, BookingDetailResponseSerializer,
    BookingListResponseSerializer
)
from slots_booking.utilities.booking_helpers import (
    create_booking_atomic, create_manual_booking, cancel_booking,
    accept_booking, request_payment, verify_payment, reject_booking,
    check_and_expire_booking
)
from slots_booking.models import PaymentRecord


def _calculate_effective_delay_minutes(slot):
    """Return the total delay affecting a slot by accumulating earlier delayed slots on the same day."""
    if not slot:
        return 0

    prior_slots = SlotInstance.objects.filter(
        futsal=slot.futsal,
        date=slot.date,
        start_time__lte=slot.start_time,
    ).order_by('start_time')

    cumulative = 0
    for current_slot in prior_slots:
        cumulative += int(current_slot.delay_minutes or 0)
        if current_slot.pk == slot.pk:
            return cumulative
    return cumulative


def _get_slot_cancellation_deadline(booking):
    slot_start = datetime.combine(booking.booking_date, booking.slot.start_time)
    if timezone.is_naive(slot_start):
        slot_start = timezone.make_aware(slot_start, timezone.get_current_timezone())
    return slot_start - timedelta(hours=1)


def _can_cancel_booked_booking(booking):
    if booking.status != 'booked':
        return True
    return timezone.localtime(timezone.now()) <= _get_slot_cancellation_deadline(booking)


def _build_delay_response(booking):
    slot = booking.slot
    actual_delay_minutes = _calculate_effective_delay_minutes(slot)
    if booking.created_at and slot.updated_at and booking.created_at > slot.updated_at:
        actual_delay_minutes = 0
    return {
        'slot_id': str(slot.id),
        'actual_delay_minutes': actual_delay_minutes,
        'has_delay': actual_delay_minutes > 0,
    }


@extend_schema_view(
    create=extend_schema(tags=['Bookings (Customer)']),
    my_bookings=extend_schema(tags=['Bookings (Customer)']),
    retrieve=extend_schema(tags=['Bookings (Customer)']),
    cancel=extend_schema(tags=['Bookings (Customer)']),
    submit_payment=extend_schema(tags=['Bookings (Customer)']),
)
class CustomerBookingViewSet(viewsets.GenericViewSet):
    """
    API for customers to create, list, cancel, and submit payments for their bookings.
    """
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = BookingDetailSerializer
    queryset = Booking.objects.none()
    
    def get_queryset(self):
        # We only return bookings for the logged-in customer.
        # This prevents customers from seeing other users' bookings.
        return Booking.objects.filter(customer=self.request.user).select_related(
            'slot', 'futsal', 'payment_record'
        ).prefetch_related('review__customer', 'review__reply')
    
    @extend_schema(
        summary="Create a booking",
        description="Books an open slot. Atomically checks availability and locks it.",
        request=BookingCreateSerializer,
        responses={201: BookingDetailResponseSerializer}
    )
    def create(self, request):
        """Book an open slot."""
        serializer = BookingCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        
        booking = create_booking_atomic(
            customer=request.user,
            slot_id=serializer.validated_data['slot_id']
        )
        
        return Response({
            'success': True,
            'message': 'Booking created successfully.',
            'data': BookingDetailSerializer(booking).data
        }, status=status.HTTP_201_CREATED)
    
    @extend_schema(
        summary="List my bookings",
        description=(
            "Lists all bookings made by the current user with full filtering, "
            "ordering and pagination.\n\n"
            "**Filters:** status, futsal_id, date_from, date_to\n"
            "**Sort:** -created_at (default), created_at, -booking_date, booking_date, "
            "-final_price, final_price\n"
            "**Pagination:** page (default 1), page_size (default 20, max 50)"
        ),
        parameters=[
            OpenApiParameter('status', OpenApiTypes.STR, description='Filter by status'),
            OpenApiParameter('futsal_id', OpenApiTypes.UUID, description='Filter by futsal'),
            OpenApiParameter('date_from', OpenApiTypes.DATE, description='Booking date from (YYYY-MM-DD)'),
            OpenApiParameter('date_to', OpenApiTypes.DATE, description='Booking date to (YYYY-MM-DD)'),
            OpenApiParameter('upcoming', OpenApiTypes.BOOL, description='If true, only show future bookings'),
            OpenApiParameter('ordering', OpenApiTypes.STR, description='Sort field'),
            OpenApiParameter('page', OpenApiTypes.INT, description='Page number'),
            OpenApiParameter('page_size', OpenApiTypes.INT, description='Items per page (max 50)'),
        ],
        responses={200: BookingListResponseSerializer}
    )
    @action(detail=False, methods=['get'], url_path='my-bookings')
    def my_bookings(self, request):
        """List current user's bookings with filters and pagination."""
        from datetime import date as date_cls

        queryset = self.get_queryset()

        # Efficient expiry check: only on payment_requested (avoids iterating all)
        for booking in queryset.filter(status='payment_requested'):
            check_and_expire_booking(booking)

        # Re-fetch after potential status updates
        queryset = self.get_queryset()

        # ── Filters ───────────────────────────────────
        status_filter = request.query_params.get('status')
        if status_filter:
            queryset = queryset.filter(status=status_filter)

        futsal_id = request.query_params.get('futsal_id')
        if futsal_id:
            queryset = queryset.filter(futsal_id=futsal_id)

        date_from = request.query_params.get('date_from')
        if date_from:
            queryset = queryset.filter(booking_date__gte=date_from)

        date_to = request.query_params.get('date_to')
        if date_to:
            queryset = queryset.filter(booking_date__lte=date_to)

        upcoming = request.query_params.get('upcoming', '').lower() in ('true', '1')
        if upcoming:
            queryset = queryset.filter(booking_date__gte=date_cls.today())

        # ── Ordering ──────────────────────────────────
        ordering = request.query_params.get('ordering', '-created_at')
        allowed = ['created_at', '-created_at', 'booking_date', '-booking_date', 'final_price', '-final_price']
        queryset = queryset.order_by(ordering if ordering in allowed else '-created_at')

        # ── Counts ────────────────────────────────────
        total = queryset.count()

        # ── Pagination ────────────────────────────────
        try:
            page = max(1, int(request.query_params.get('page', 1)))
        except (ValueError, TypeError):
            page = 1
        try:
            page_size = min(50, max(1, int(request.query_params.get('page_size', 20))))
        except (ValueError, TypeError):
            page_size = 20

        start = (page - 1) * page_size
        page_qs = queryset[start:start + page_size]

        bookings = BookingListSerializer(page_qs, many=True).data

        return Response({
            'success': True,
            'message': f'{total} booking(s) found.',
            'data': {
                'bookings': bookings,
                'total': total,
                'page': page,
                'page_size': page_size,
                'total_pages': (total + page_size - 1) // page_size if total else 1,
            }
        })

    @extend_schema(
        summary="Get booking delay info (Customer)",
        description="Returns cumulative delay for one or more slot IDs without touching booking rows.",
        request=None,
        responses={200: BookingDetailResponseSerializer}
    )
    @action(detail=False, methods=['post'], url_path='delay-info-batch')
    def delay_info_batch(self, request):
        slot_ids = request.data.get('slot_ids') or []
        if not isinstance(slot_ids, list) or not slot_ids:
            return Response({
                'success': False,
                'message': 'slot_ids must be a non-empty list.',
            }, status=status.HTTP_400_BAD_REQUEST)

        booking_slots = list(
            self.get_queryset().filter(slot_id__in=slot_ids).select_related('slot')
        )
        delay_map = {}
        for booking in booking_slots:
            delay_map[str(booking.slot_id)] = _build_delay_response(booking)['actual_delay_minutes']

        return Response({
            'success': True,
            'message': 'Delay info fetched.',
            'data': {
                'delays': delay_map,
            }
        })

    @extend_schema(
        summary="Get booking delay info (Customer)",
        description="Returns the cumulative delay affecting a booking's slot without changing booking data.",
        parameters=[
            OpenApiParameter('slot_id', OpenApiTypes.UUID, location=OpenApiParameter.QUERY, description='Slot UUID', required=True),
        ],
        responses={200: BookingDetailResponseSerializer}
    )
    @action(detail=False, methods=['get'], url_path='delay-info')
    def delay_info(self, request):
        slot_id = request.query_params.get('slot_id')
        if not slot_id:
            return Response({
                'success': False,
                'message': 'slot_id is required.',
            }, status=status.HTTP_400_BAD_REQUEST)

        booking = get_object_or_404(
            self.get_queryset().select_related('slot'),
            slot_id=slot_id,
        )

        return Response({
            'success': True,
            'message': 'Delay info fetched.',
            'data': _build_delay_response(booking),
        })

    @extend_schema(
        summary="Get booking details",
        description="Get full details of a specific booking including payment info.",
        responses={200: BookingDetailResponseSerializer}
    )
    def retrieve(self, request, pk=None):
        """Get details of a specific booking."""
        booking = self.get_object()
        check_and_expire_booking(booking)
        booking.refresh_from_db()
        
        return Response({
            'success': True,
            'message': 'Booking details fetched.',
            'data': BookingDetailSerializer(booking).data
        })
        
    @extend_schema(
        summary="Cancel my booking",
        description="Cancel a booking if it is in pending, payment_requested, or booked state.",
        request=CustomerCancelSerializer,
        responses={200: BookingDetailResponseSerializer}
    )
    @action(detail=True, methods=['post'])
    def cancel(self, request, pk=None):
        """Cancel a pending, payment_requested, or booked booking."""
        booking = self.get_object()
        if booking.status not in ('pending', 'payment_requested', 'booked'):
            return Response({
                'success': False,
                'message': f'Cannot cancel a booking that is already {booking.status}.'
            }, status=status.HTTP_400_BAD_REQUEST)

        # Only enforce 1-hour cutoff for booked bookings
        if booking.status == 'booked' and not _can_cancel_booked_booking(booking):
            return Response({
                'success': False,
                'message': 'Booking cancellations are only allowed until 1 hour before the slot starts.'
            }, status=status.HTTP_400_BAD_REQUEST)
            
        serializer = CustomerCancelSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        
        cancel_booking(
            booking=booking,
            cancelled_by='customer',
            reason=serializer.validated_data.get('reason', '')
        )
        
        return Response({
            'success': True,
            'message': 'Booking cancelled successfully.',
            'data': BookingDetailSerializer(booking).data
        })
        
    @extend_schema(
        summary="Submit payment proof",
        description="Submit payment record for a booking in payment_requested state.",
        request=PaymentSubmitSerializer,
        responses={200: BookingDetailResponseSerializer}
    )
    @action(detail=True, methods=['post'], url_path='submit-payment')
    def submit_payment(self, request, pk=None):
        """Submit payment proof."""
        booking = self.get_object()
        
        # Check expiry first
        if check_and_expire_booking(booking):
            return Response({
                'success': False,
                'message': 'Cannot submit payment. The payment window has expired and the booking was cancelled.'
            }, status=status.HTTP_400_BAD_REQUEST)
        
        if booking.status != 'payment_requested':
            return Response({
                'success': False,
                'message': f'Cannot submit payment for a booking in {booking.status} state.'
            }, status=status.HTTP_400_BAD_REQUEST)
            
        if hasattr(booking, 'payment_record'):
            return Response({
                'success': False,
                'message': 'Payment has already been submitted for this booking.'
            }, status=status.HTTP_400_BAD_REQUEST)
            
        serializer = PaymentSubmitSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        
        PaymentRecord.objects.create(
            booking=booking,
            amount_paid=serializer.validated_data['amount_paid'],
            transaction_reference=serializer.validated_data.get('transaction_reference', ''),
            billing_note=serializer.validated_data.get('billing_note', ''),
            screenshot_file_id=serializer.validated_data.get('screenshot_file_id', ''),
            payment_requested_amount=booking.payment_min_amount
        )
        
        # Notify owner
        from slots_booking.utilities.notification_helpers import notify_booking_event
        notify_booking_event(booking, 'payment_submitted')
        
        # Touch booking updated_at so SSE detects the change
        booking.save(update_fields=['updated_at'])
        
        # Refetch to include payment record
        booking.refresh_from_db()
        
        return Response({
            'success': True,
            'message': 'Payment submitted successfully. Awaiting owner verification.',
            'data': BookingDetailSerializer(booking).data
        })


@extend_schema_view(
    owner_list=extend_schema(tags=['Bookings (Owner)']),
    retrieve=extend_schema(tags=['Bookings (Owner)']),
    accept=extend_schema(tags=['Bookings (Owner)']),
    request_payment_action=extend_schema(tags=['Bookings (Owner)']),
    verify_payment_action=extend_schema(tags=['Bookings (Owner)']),
    reject=extend_schema(tags=['Bookings (Owner)']),
    manual=extend_schema(tags=['Bookings (Owner)']),
)
class OwnerBookingViewSet(viewsets.GenericViewSet):
    """
    API for owners to manage bookings for their futsal.
    """
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = BookingDetailSerializer
    queryset = Booking.objects.none()
    
    def get_queryset(self):
        # Only return bookings for the futsal owned by this user
        if not hasattr(self.request.user, 'futsal'):
            return Booking.objects.none()
            
        return Booking.objects.filter(futsal__owner=self.request.user).select_related(
            'slot', 'customer', 'payment_record'
        ).prefetch_related('review__customer', 'review__reply')
    
    def check_futsal_ownership(self):
        if not self.request.user.is_owner() or not hasattr(self.request.user, 'futsal'):
            from accounts.exceptions import CustomDetailedError
            raise CustomDetailedError(
                message='You must be an owner with a registered futsal.',
                error_reason='futsal_required',
                status_code=status.HTTP_403_FORBIDDEN
            )
            
    @extend_schema(
        summary="List futsal bookings",
        description=(
            "Lists bookings for the owner's futsal with powerful filtering.\n"
            "Supports: status, date range, customer search, ordering, pagination."
        ),
        parameters=[
            OpenApiParameter('status', OpenApiTypes.STR, description='Filter by status: pending, booked, completed, cancelled, payment_requested'),
            OpenApiParameter('date_from', OpenApiTypes.DATE, description='Start date (YYYY-MM-DD)'),
            OpenApiParameter('date_to', OpenApiTypes.DATE, description='End date (YYYY-MM-DD)'),
            OpenApiParameter('search', OpenApiTypes.STR, description='Search by customer name'),
            OpenApiParameter('ordering', OpenApiTypes.STR, description='Order by: -created_at (default), created_at, -booking_date, booking_date, -final_price, final_price'),
            OpenApiParameter('page', OpenApiTypes.INT, description='Page number (default: 1)'),
            OpenApiParameter('page_size', OpenApiTypes.INT, description='Items per page (default: 20, max: 50)'),
        ],
        responses={200: BookingListResponseSerializer}
    )
    @action(detail=False, methods=['get'], url_path='list')
    def owner_list(self, request):
        """List all bookings for owner's futsal with filters."""
        self.check_futsal_ownership()
        futsal = request.user.futsal

        # Lazy finalize bookings for today
        from datetime import date as date_cls
        from slots_booking.utilities.booking_finalizer import finalize_elapsed_bookings
        finalize_elapsed_bookings(futsal.pk, date_cls.today())

        queryset = self.get_queryset()

        # ── Filters ───────────────────────────────────
        status_filter = request.query_params.get('status')
        if status_filter:
            queryset = queryset.filter(status=status_filter)

        date_from = request.query_params.get('date_from')
        if date_from:
            queryset = queryset.filter(booking_date__gte=date_from)

        date_to = request.query_params.get('date_to')
        if date_to:
            queryset = queryset.filter(booking_date__lte=date_to)

        search = request.query_params.get('search', '').strip()
        if search:
            from django.db.models import Q
            queryset = queryset.filter(
                Q(customer__full_name__icontains=search) |
                Q(customer__email__icontains=search) |
                Q(customer__phone_number__icontains=search)
            )

        # ── Ordering ──────────────────────────────────
        ordering = request.query_params.get('ordering', '-created_at')
        allowed = ['created_at', '-created_at', 'booking_date', '-booking_date', 'final_price', '-final_price']
        if ordering in allowed:
            queryset = queryset.order_by(ordering)
        else:
            queryset = queryset.order_by('-created_at')

        # ── Counts (before pagination) ────────────────
        total = queryset.count()

        # ── Pagination ────────────────────────────────
        try:
            page = max(1, int(request.query_params.get('page', 1)))
        except (ValueError, TypeError):
            page = 1
        try:
            page_size = min(50, max(1, int(request.query_params.get('page_size', 20))))
        except (ValueError, TypeError):
            page_size = 20

        start = (page - 1) * page_size
        end = start + page_size
        page_qs = queryset[start:end]

        bookings = BookingListSerializer(page_qs, many=True).data

        return Response({
            'success': True,
            'message': f'{total} booking(s) found.',
            'data': {
                'bookings': bookings,
                'total': total,
                'page': page,
                'page_size': page_size,
                'total_pages': (total + page_size - 1) // page_size if total else 1,
            }
        })

    @extend_schema(
        summary="Get booking delay info (Owner)",
        description="Returns cumulative delay for one or more slot IDs without touching booking rows.",
        request=None,
        responses={200: BookingDetailResponseSerializer}
    )
    @action(detail=False, methods=['post'], url_path='delay-info-batch')
    def delay_info_batch(self, request):
        self.check_futsal_ownership()
        slot_ids = request.data.get('slot_ids') or []
        if not isinstance(slot_ids, list) or not slot_ids:
            return Response({
                'success': False,
                'message': 'slot_ids must be a non-empty list.',
            }, status=status.HTTP_400_BAD_REQUEST)

        booking_slots = list(
            self.get_queryset().filter(slot_id__in=slot_ids).select_related('slot')
        )
        delay_map = {}
        for booking in booking_slots:
            delay_map[str(booking.slot_id)] = _build_delay_response(booking)['actual_delay_minutes']

        return Response({
            'success': True,
            'message': 'Delay info fetched.',
            'data': {
                'delays': delay_map,
            }
        })

    @extend_schema(
        summary="Get booking delay info (Owner)",
        description="Returns the cumulative delay affecting a booking's slot without changing booking data.",
        parameters=[
            OpenApiParameter('slot_id', OpenApiTypes.UUID, location=OpenApiParameter.QUERY, description='Slot UUID', required=True),
        ],
        responses={200: BookingDetailResponseSerializer}
    )
    @action(detail=False, methods=['get'], url_path='delay-info')
    def delay_info(self, request):
        self.check_futsal_ownership()
        slot_id = request.query_params.get('slot_id')
        if not slot_id:
            return Response({
                'success': False,
                'message': 'slot_id is required.',
            }, status=status.HTTP_400_BAD_REQUEST)

        booking = get_object_or_404(
            self.get_queryset().select_related('slot'),
            slot_id=slot_id,
        )

        return Response({
            'success': True,
            'message': 'Delay info fetched.',
            'data': _build_delay_response(booking),
        })

    @extend_schema(
        summary="Get booking details (Owner)",
        description="Get full details of a specific booking.",
        responses={200: BookingDetailResponseSerializer}
    )
    def retrieve(self, request, pk=None):
        """Get details of a specific booking."""
        self.check_futsal_ownership()
        futsal = request.user.futsal

        # Lazy finalize elapsed bookings for the booking's date
        from datetime import date as date_cls
        from slots_booking.utilities.booking_finalizer import finalize_elapsed_bookings
        booking = self.get_object()
        finalize_elapsed_bookings(futsal.pk, booking.booking_date)

        # Also check payment expiry
        check_and_expire_booking(booking)
        booking.refresh_from_db()
        
        return Response({
            'success': True,
            'message': 'Booking details fetched.',
            'data': BookingDetailSerializer(booking).data
        })

    @extend_schema(
        summary="Accept booking",
        description="Accepts a pending booking directly.",
        responses={200: BookingDetailResponseSerializer}
    )
    @action(detail=True, methods=['patch'])
    def accept(self, request, pk=None):
        """Accept a pending booking."""
        self.check_futsal_ownership()
        booking = self.get_object()
        
        accept_booking(booking)
        
        return Response({
            'success': True,
            'message': 'Booking accepted successfully.',
            'data': BookingDetailSerializer(booking).data
        })

    @extend_schema(
        summary="Request payment",
        description="Sets booking to payment_requested and requires a minimum amount.",
        request=PaymentRequestSerializer,
        responses={200: BookingDetailResponseSerializer}
    )
    @action(detail=True, methods=['patch'], url_path='request-payment')
    def request_payment_action(self, request, pk=None):
        """Request payment for a booking."""
        self.check_futsal_ownership()
        booking = self.get_object()
        
        serializer = PaymentRequestSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        
        request_payment(booking, amount=serializer.validated_data['amount'])
        
        return Response({
            'success': True,
            'message': 'Payment requested successfully.',
            'data': BookingDetailSerializer(booking).data
        })

    @extend_schema(
        summary="Verify payment",
        description="Verify a submitted payment and confirm the booking.",
        responses={200: BookingDetailResponseSerializer}
    )
    @action(detail=True, methods=['patch'], url_path='verify-payment')
    def verify_payment_action(self, request, pk=None):
        """Verify payment and accept booking."""
        self.check_futsal_ownership()
        booking = self.get_object()
        
        verify_payment(booking, verified_by_user=request.user)
        
        return Response({
            'success': True,
            'message': 'Payment verified and booking accepted.',
            'data': BookingDetailSerializer(booking).data
        })

    @extend_schema(
        summary="Reject booking",
        description="Reject a pending or payment_requested booking.",
        request=BookingRejectSerializer,
        responses={200: BookingDetailResponseSerializer}
    )
    @action(detail=True, methods=['patch'])
    def reject(self, request, pk=None):
        """Reject a booking."""
        self.check_futsal_ownership()
        booking = self.get_object()
        
        serializer = BookingRejectSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        
        reject_booking(booking, reason=serializer.validated_data.get('reason', ''))
        
        return Response({
            'success': True,
            'message': 'Booking rejected.',
            'data': BookingDetailSerializer(booking).data
        })

    @extend_schema(
        summary="Cancel booked/pending booking",
        description="Owner cancels a pending or booked booking with a required reason.",
        request=BookingRejectSerializer,
        responses={200: BookingDetailResponseSerializer}
    )
    @action(detail=True, methods=['post'], url_path='cancel')
    def cancel_booking_action(self, request, pk=None):
        self.check_futsal_ownership()
        booking = self.get_object()

        if booking.status not in ('pending', 'booked'):
            return Response({
                'success': False,
                'message': f'Cannot cancel a booking that is already {booking.status}.'
            }, status=status.HTTP_400_BAD_REQUEST)

        if not _can_cancel_booked_booking(booking):
            return Response({
                'success': False,
                'message': 'Booking cancellations are only allowed until 1 hour before the slot starts.'
            }, status=status.HTTP_400_BAD_REQUEST)

        serializer = BookingRejectSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        reason = serializer.validated_data.get('reason', '').strip()
        if not reason:
            return Response({
                'success': False,
                'message': 'Cancellation reason is required.'
            }, status=status.HTTP_400_BAD_REQUEST)

        cancel_booking(booking, cancelled_by='owner', reason=reason)

        return Response({
            'success': True,
            'message': 'Booking cancelled successfully.',
            'data': BookingDetailSerializer(booking).data
        })

    @extend_schema(
        summary="Create manual booking",
        description="Create a booking for a walk-in customer (goes straight to booked).",
        request=ManualBookingCreateSerializer,
        responses={201: BookingDetailResponseSerializer}
    )
    @action(detail=False, methods=['post'], url_path='manual')
    def manual(self, request):
        """Create a manual booking (walk-in)."""
        self.check_futsal_ownership()
        
        serializer = ManualBookingCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        
        booking = create_manual_booking(
            owner=request.user,
            slot_id=serializer.validated_data['slot_id']
        )
        
        return Response({
            'success': True,
            'message': 'Manual booking created.',
            'data': BookingDetailSerializer(booking).data
        }, status=status.HTTP_201_CREATED)
