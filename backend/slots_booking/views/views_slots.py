from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated, AllowAny
from drf_spectacular.utils import extend_schema, OpenApiParameter
from drf_spectacular.types import OpenApiTypes
from datetime import date, timedelta

from futsal.models import Futsal
from accounts.permissions import IsOwner
from accounts.exceptions import CustomDetailedError
from slots_booking.models import SlotInstance
from slots_booking.utilities.elapsed_marker import mark_elapsed_slots
from slots_booking.utilities.booking_finalizer import finalize_elapsed_bookings
from slots_booking.serializers.slot_serializers import (
    SlotInstanceSerializer,
    SlotInstanceCompactSerializer,
    SlotListResponseSerializer,
    OwnerSlotListResponseSerializer,
)


def _get_owner_futsal(user):
    """Get the authenticated owner's futsal or raise 404."""
    try:
        return Futsal.objects.get(owner=user)
    except Futsal.DoesNotExist:
        raise CustomDetailedError(
            message='No futsal found for your account.',
            error_reason='no_futsal',
            status_code=status.HTTP_404_NOT_FOUND,
        )


class PublicSlotViewSet(viewsets.ViewSet):
    """
    Public slot listing for customers.
    
    Endpoints:
    - GET /slots/public/{id}/available/?date=YYYY-MM-DD  — List available slots for a date
    """
    
    permission_classes = [AllowAny]
    
    @extend_schema(
        parameters=[
            OpenApiParameter(
                name='id',
                type=OpenApiTypes.UUID,
                location=OpenApiParameter.PATH,
                description='UUID of the futsal venue',
            ),
            OpenApiParameter(
                name='date',
                type=OpenApiTypes.DATE,
                location=OpenApiParameter.QUERY,
                description='Date to list slots for (YYYY-MM-DD). Defaults to tomorrow. Slots are only available from tomorrow onwards.',
                required=False,
            ),
        ],
        responses={200: SlotListResponseSerializer},
        description=(
            "List available booking slots for a specific futsal on a given date.\n\n"
            "Returns all slots (open, pending, booked, blocked, elapsed) so the frontend can\n"
            "show availability. Only 'open' slots are bookable.\n\n"
            "Slots are generated for the next 7 days starting from tomorrow."
        ),
        tags=['Slots — Public'],
    )
    @action(detail=True, methods=['get'], url_path='available')
    def available_slots(self, request, pk=None):
        """List slots for a futsal on a specific date."""
        # Validate futsal exists and is active
        try:
            futsal = Futsal.objects.get(
                pk=pk,
                publish_status='active',
                is_onboarding_complete=True,
            )
        except Futsal.DoesNotExist:
            raise CustomDetailedError(
                message='Futsal not found or not yet active.',
                error_reason='futsal_not_found',
                status_code=status.HTTP_404_NOT_FOUND,
            )
        
        # Parse date (default: tomorrow — slots are generated from tomorrow onwards)
        tomorrow = date.today() + timedelta(days=1)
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
            query_date = tomorrow
        
        # Don't allow querying past dates or today (no slots for today)
        if query_date < tomorrow:
            raise CustomDetailedError(
                message='Slots are available from tomorrow onwards.',
                error_reason='past_date',
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        
        # Don't allow too far in the future (7 days from tomorrow)
        max_date = tomorrow + timedelta(days=6)
        if query_date > max_date:
            raise CustomDetailedError(
                message=f'Slots available up to {max_date.isoformat()}.',
                error_reason='future_date',
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        
        slots = SlotInstance.objects.filter(
            futsal=futsal,
            date=query_date,
        ).order_by('start_time')
        
        open_count = slots.filter(state='open').count()
        
        return Response(
            {
                'success': True,
                'message': f'{slots.count()} slots found, {open_count} available',
                'data': {
                    'date': query_date.isoformat(),
                    'futsal_id': str(futsal.pk),
                    'futsal_name': futsal.name,
                    'slots': SlotInstanceCompactSerializer(slots, many=True).data,
                    'total_slots': slots.count(),
                    'open_slots': open_count,
                }
            },
            status=status.HTTP_200_OK,
        )


class OwnerSlotViewSet(viewsets.ViewSet):
    """
    Owner slot management.
    
    Endpoints:
    - GET /slots/owner/my-slots/?date=YYYY-MM-DD  — List own futsal's slots for a date
    """
    
    serializer_class = SlotInstanceSerializer  # Default for drf-spectacular
    
    @extend_schema(
        parameters=[
            OpenApiParameter(
                name='date',
                type=OpenApiTypes.DATE,
                location=OpenApiParameter.QUERY,
                description='Date to list slots for (YYYY-MM-DD). Defaults to tomorrow.',
                required=False,
            ),
        ],
        responses={200: OwnerSlotListResponseSerializer},
        description=(
            "List the owner's futsal slots for a specific date.\n"
            "Shows all states including blocked and booked slots.\n"
            "Defaults to tomorrow. Slots are generated from tomorrow onwards."
        ),
        tags=['Slots — Owner'],
    )
    @action(detail=False, methods=['get'], url_path='my-slots', permission_classes=[IsAuthenticated, IsOwner])
    def my_slots(self, request):
        """List the owner's futsal slots for a date."""
        futsal = _get_owner_futsal(request.user)
        
        # Parse date (default: tomorrow)
        tomorrow = date.today() + timedelta(days=1)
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
            query_date = tomorrow
        
        finalize_elapsed_bookings(futsal.pk, query_date)
        mark_elapsed_slots(futsal.pk, query_date)
        slots = SlotInstance.objects.filter(
            futsal=futsal,
            date=query_date,
        ).order_by('start_time')
        
        return Response(
            {
                'success': True,
                'message': f'{slots.count()} slots for {query_date}',
                'data': {
                    'date': query_date.isoformat(),
                    'slots': SlotInstanceSerializer(slots, many=True).data,
                    'total_slots': slots.count(),
                }
            },
            status=status.HTTP_200_OK,
        )

