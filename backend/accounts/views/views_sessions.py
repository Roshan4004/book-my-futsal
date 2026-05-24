from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import extend_schema, OpenApiParameter
from drf_spectacular.types import OpenApiTypes
from django.utils import timezone

from ..models import Session
from ..exceptions import CustomDetailedError
from ..serializers.session_management_serializers import (
    SessionListSerializer,
    SessionDetailSerializer,
    SessionDeleteSerializer,
    SessionListResponseSerializer,
    SessionDetailResponseSerializer,
    SessionDeleteResponseSerializer,
)


class SessionManagementViewSet(viewsets.ViewSet):
    """
    Session management endpoints for viewing and managing user sessions.
    
    Endpoints:
    - GET /accounts/sessions/ - List all active sessions for current user
    - GET /accounts/sessions/{session_id}/ - Get details of a specific session
    - DELETE /accounts/sessions/{session_id}/ - Logout/revoke a specific session
    """
    
    permission_classes = [IsAuthenticated]
    
    @extend_schema(
        responses=SessionListResponseSerializer,
        description="Get all active sessions for the current authenticated user.",
        tags=['sessions']
    )
    def list(self, request):
        """List all active sessions for the current user."""
        try:
            user = request.user
            
            # Get all sessions for the user
            sessions = Session.objects.filter(user=user, status='active').select_related('device')
            
            serializer = SessionListSerializer(
                sessions,
                many=True,
                context={'request': request}
            )
            
            return Response(
                {
                    'success': True,
                    'message': 'Sessions retrieved successfully',
                    'data': {
                        'count': sessions.count(),
                        'sessions': serializer.data
                    }
                },
                status=status.HTTP_200_OK
            )
        except Exception as e:
            raise CustomDetailedError(
                message='Failed to retrieve sessions',
                error_reason='fetch_sessions_failed',
                code='session_fetch_error',
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )
    
    @extend_schema(
        responses=SessionDetailResponseSerializer,
        description="Get detailed information about a specific session.",
        parameters=[
            OpenApiParameter(
                name='id',
                location=OpenApiParameter.PATH,
                type=OpenApiTypes.UUID,
                description='Session UUID'
            )
        ],
        tags=['sessions']
    )
    def retrieve(self, request, pk=None):
        """Get details of a specific session."""
        try:
            user = request.user
            
            # Get the session
            try:
                session = Session.objects.select_related('device').get(
                    id=pk,
                    user=user
                )
            except Session.DoesNotExist:
                raise CustomDetailedError(
                    message='Session with given id not found',
                    error_reason='session_not_found',
                    code='session_not_found',
                    status=status.HTTP_404_NOT_FOUND
                )
            
            serializer = SessionDetailSerializer(
                session,
                context={'request': request}
            )
            
            return Response(
                {
                    'success': True,
                    'message': 'Session details retrieved successfully',
                    'data': {
                        'session': serializer.data
                    }
                },
                status=status.HTTP_200_OK
            )
        except CustomDetailedError:
            raise
        except Exception as e:
            raise CustomDetailedError(
                message='Failed to retrieve session details',
                error_reason='fetch_session_failed',
                code='session_fetch_error',
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )
    
    @extend_schema(
        responses=SessionDeleteResponseSerializer,
        description="Logout/revoke a specific session. This logs out that device/session.",
        parameters=[
            OpenApiParameter(
                name='id',
                location=OpenApiParameter.PATH,
                type=OpenApiTypes.UUID,
                description='Session UUID'
            )
        ],
        tags=['sessions']
    )
    def destroy(self, request, pk=None):
        """Delete/revoke a specific session (logout that device)."""
        try:
            user = request.user
            current_session_id = request.auth.get('session_id') if hasattr(request, 'auth') and request.auth else None
            
            # Get the session
            try:
                session = Session.objects.get(
                    id=pk,
                    user=user
                )
            except Session.DoesNotExist:
                raise CustomDetailedError(
                    message='Session with given id not found',
                    error_reason='session_not_found',
                    code='session_not_found',
                    status=status.HTTP_404_NOT_FOUND
                )
            
            # Prevent revoking the current session from this endpoint
            if str(session.id) == str(current_session_id):
                raise CustomDetailedError(
                    message='Cannot revoke the current session. Use logout endpoint instead.',
                    error_reason='cannot_revoke_current_session',
                    code='invalid_session_operation',
                    status=status.HTTP_400_BAD_REQUEST
                )
            
            # Check if session is already revoked/expired
            if session.status != 'active':
                raise CustomDetailedError(
                    message=f'Session is already {session.status}',
                    error_reason='session_already_inactive',
                    code='invalid_session_state',
                    status=status.HTTP_400_BAD_REQUEST
                )
            
            # Revoke the session
            session.status = 'revoked'
            session.revoke_reason = 'user_logout'
            session.status_changed_at = timezone.now()
            session.save(update_fields=['status', 'revoke_reason', 'status_changed_at'])
            
            serializer = SessionDeleteSerializer({
                'session_id': str(session.id),
                'status': session.status,
                'revoke_reason': session.revoke_reason
            })
            
            return Response(
                {
                    'success': True,
                    'message': 'Session revoked successfully',
                    'data': serializer.data
                },
                status=status.HTTP_200_OK
            )
        except CustomDetailedError:
            raise
        except Exception as e:
            raise CustomDetailedError(
                message='Failed to revoke session',
                error_reason='revoke_session_failed',
                code='session_revoke_error',
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )
