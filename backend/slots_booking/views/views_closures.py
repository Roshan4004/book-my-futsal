from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import extend_schema, OpenApiParameter
from drf_spectacular.types import OpenApiTypes

from futsal.models import Futsal
from accounts.permissions import IsOwner
from accounts.exceptions import CustomDetailedError
from slots_booking.models import Closure
from slots_booking.serializers.closure_serializers import (
    ClosureSerializer,
    ClosureCreateSerializer,
    ClosureListResponseSerializer,
    ClosureCreateResponseSerializer,
    ClosureDeleteResponseSerializer,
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


class ClosureViewSet(viewsets.ViewSet):
    """
    Closure management for futsal owners.
    
    Allows owners to block specific times or entire days — recurring or one-time.
    Closures affect slot generation: overlapping slots are marked as 'blocked'.
    
    Endpoints:
    - GET    /slots/closures/list/            — List all closures
    - POST   /slots/closures/create/          — Create a closure
    - DELETE /slots/closures/{id}/            — Delete a closure
    - PATCH  /slots/closures/{id}/toggle/     — Toggle active/inactive
    """
    
    serializer_class = ClosureSerializer  # Default for drf-spectacular
    
    @extend_schema(
        responses={200: ClosureListResponseSerializer},
        description=(
            "List all closures for the owner's futsal.\n"
            "Includes both recurring (weekly) and one-time closures.\n"
            "Inactive closures are included — filter by is_active on the frontend."
        ),
        tags=['Closures — Owner'],
    )
    @action(detail=False, methods=['get'], url_path='list', permission_classes=[IsAuthenticated, IsOwner])
    def list_closures(self, request):
        """List all closures for the owner's futsal."""
        futsal = _get_owner_futsal(request.user)
        closures = Closure.objects.filter(futsal=futsal)
        
        return Response(
            {
                'success': True,
                'message': f'{closures.count()} closure(s) found',
                'data': {
                    'closures': ClosureSerializer(closures, many=True).data,
                    'total': closures.count(),
                }
            },
            status=status.HTTP_200_OK,
        )
    
    @extend_schema(
        request=ClosureCreateSerializer,
        responses={
            201: ClosureCreateResponseSerializer,
            400: ClosureDeleteResponseSerializer,
        },
        description=(
            "Create a new closure for the owner's futsal.\n\n"
            "**Recurring closure** (repeats every week):\n"
            "```json\n"
            '{"is_recurring": true, "day_of_week": 6, "start_time": "14:00", "end_time": "16:00", "reason": "Maintenance"}\n'
            "```\n\n"
            "**One-time full day closure**:\n"
            "```json\n"
            '{"is_recurring": false, "closure_date": "2026-05-15", "reason": "Tournament"}\n'
            "```\n\n"
            "**One-time partial closure**:\n"
            "```json\n"
            '{"is_recurring": false, "closure_date": "2026-05-10", "start_time": "10:00", "end_time": "12:00"}\n'
            "```"
        ),
        tags=['Closures — Owner'],
    )
    @action(detail=False, methods=['post'], url_path='create', permission_classes=[IsAuthenticated, IsOwner])
    def create_closure(self, request):
        """Create a closure for the owner's futsal."""
        futsal = _get_owner_futsal(request.user)
        
        serializer = ClosureCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {
                    'success': False,
                    'message': 'Invalid closure data.',
                    'data': {'errors': serializer.errors}
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        
        closure = serializer.save(futsal=futsal)
        
        return Response(
            {
                'success': True,
                'message': 'Closure created successfully.',
                'data': {
                    'closure': ClosureSerializer(closure).data,
                }
            },
            status=status.HTTP_201_CREATED,
        )
    
    @extend_schema(
        parameters=[
            OpenApiParameter(
                name='id',
                type=OpenApiTypes.UUID,
                location=OpenApiParameter.PATH,
                description='UUID of the closure to delete',
            ),
        ],
        responses={
            200: ClosureDeleteResponseSerializer,
            404: ClosureDeleteResponseSerializer,
        },
        description="Delete a closure permanently. Only the owner can delete their own closures.",
        tags=['Closures — Owner'],
    )
    @action(detail=True, methods=['delete'], url_path='', permission_classes=[IsAuthenticated, IsOwner])
    def delete_closure(self, request, pk=None):
        """Delete a closure by ID."""
        futsal = _get_owner_futsal(request.user)
        
        try:
            closure = Closure.objects.get(id=pk, futsal=futsal)
        except Closure.DoesNotExist:
            raise CustomDetailedError(
                message='Closure not found.',
                error_reason='closure_not_found',
                status_code=status.HTTP_404_NOT_FOUND,
            )
        
        closure.delete()
        
        return Response(
            {
                'success': True,
                'message': 'Closure deleted successfully.',
            },
            status=status.HTTP_200_OK,
        )
    
    @extend_schema(
        parameters=[
            OpenApiParameter(
                name='id',
                type=OpenApiTypes.UUID,
                location=OpenApiParameter.PATH,
                description='UUID of the closure to toggle',
            ),
        ],
        responses={
            200: ClosureCreateResponseSerializer,
            404: ClosureDeleteResponseSerializer,
        },
        description="Toggle a closure's is_active status. Inactive closures are ignored during slot generation.",
        tags=['Closures — Owner'],
    )
    @action(detail=True, methods=['patch'], url_path='toggle', permission_classes=[IsAuthenticated, IsOwner])
    def toggle_closure(self, request, pk=None):
        """Toggle a closure's active status."""
        futsal = _get_owner_futsal(request.user)
        
        try:
            closure = Closure.objects.get(id=pk, futsal=futsal)
        except Closure.DoesNotExist:
            raise CustomDetailedError(
                message='Closure not found.',
                error_reason='closure_not_found',
                status_code=status.HTTP_404_NOT_FOUND,
            )
        
        closure.is_active = not closure.is_active
        closure.save(update_fields=['is_active'])
        
        state = 'activated' if closure.is_active else 'deactivated'
        
        return Response(
            {
                'success': True,
                'message': f'Closure {state} successfully.',
                'data': {
                    'closure': ClosureSerializer(closure).data,
                }
            },
            status=status.HTTP_200_OK,
        )
