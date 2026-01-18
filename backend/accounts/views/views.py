from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import AllowAny, IsAuthenticated
from drf_spectacular.utils import extend_schema

from ..serializers.core_auth_serializers import (
    LoginSerializer,
    MeSerializer,
    LoginResponseSerializer,
    MeResponseSerializer,
    RefreshRequestSerializer,
    RefreshSerializer,
    RefreshResponseSerializer,
    LogoutSerializer,
    LogoutRequestSerializer,
    LogoutResponseSerializer,
    LogoutAllRequestSerializer,
    LogoutAllSerializer,
    LogoutAllResponseSerializer,
)


class AuthViewSet(viewsets.ViewSet):
    """
    Authentication endpoints.
    
    Endpoints:
    - POST /accounts/auth/login/ - Login with email and password
    """
    
    permission_classes = [AllowAny]
    serializer_class = MeSerializer
    
    @extend_schema(
        request=LoginSerializer,
        responses=LoginResponseSerializer,
        description="Login with email/username and password. Returns JWT access token, refresh token, and session ID.",
        tags=['auth']
    )
    @action(detail=False, methods=['post'], permission_classes=[AllowAny], authentication_classes=[])
    def login(self, request):
        """Login with email/username and password, returns JWT tokens and session."""
        
        serializer = LoginSerializer(data=request.data, context={'request': request})
        
        if not serializer.is_valid():
            return Response(
                {
                    'success': False,
                    'message': 'Login failed',
                    'data': {
                        'errors': serializer.errors
                    }
                },
                status=status.HTTP_400_BAD_REQUEST
            )
        
        result = serializer.save()
        user = result['user']
        session = result['session']
        access_token = result['access_token']
        refresh_token = result['refresh_token']
        
        # Calculate flags
        requires_email_verification = user.auth_provider == 'local' and not user.is_email_verified
        is_onboarding_required = not user.onboarding_complete
        
        return Response(
            {
                'success': True,
                'message': 'Login successful',
                'data': {
                    'user': {
                        'id': str(user.id),
                        'email': user.email,
                        'username': user.username,
                        'full_name': user.full_name,
                        'phone_number': user.phone_number,
                        'role': user.role,
                        'is_email_verified': user.is_email_verified,
                        'auth_provider': user.auth_provider,
                        'profile_photo_url': user.profile_photo_url,
                        'is_onboarding_required': is_onboarding_required,
                        'requires_email_verification': requires_email_verification,
                        'created_at': user.created_at.isoformat(),
                    },
                    'tokens': {
                        'access': access_token,
                        'refresh': refresh_token,
                        'expires_in': 300,  # 5 minutes in seconds
                        'token_type': 'Bearer'
                    },
                    'session_id': str(session.id)
                }
            },
            status=status.HTTP_200_OK
        )
    
    @extend_schema(
        request=RefreshRequestSerializer,
        responses=RefreshResponseSerializer,
        description="Rotate and re-issue JWT access/refresh tokens using a valid refresh token.",
        tags=['auth']
    )
    @action(detail=False, methods=['post'], permission_classes=[AllowAny], authentication_classes=[])
    def refresh(self, request):
        """Refresh tokens using a valid refresh token with rotation."""
        
        serializer = RefreshSerializer(data=request.data)
        
        if not serializer.is_valid():
            # Extract first error message
            errors = serializer.errors
            error_msg = 'Invalid refresh token.'
            if 'refresh' in errors:
                error_msg = errors['refresh'][0] if isinstance(errors['refresh'], list) else errors['refresh']
            
            return Response(
                {
                    'success': False,
                    'message': error_msg
                },
                status=status.HTTP_401_UNAUTHORIZED
            )
        
        result = serializer.save()
        
        return Response(
            {
                'success': True,
                'message': 'Token refreshed',
                'data': result
            },
            status=status.HTTP_200_OK
        )
    
    @extend_schema(
        responses=MeResponseSerializer,
        description="Get current authenticated user profile with onboarding status.",
        tags=['auth'],
    )
    @action(detail=False, methods=['get'], permission_classes=[IsAuthenticated])
    def me(self, request):
        """Get current user profile. Requires valid JWT token."""
        
        # Ensure user is authenticated
        if not request.user or not request.user.is_authenticated:
            return Response(
                {
                    'success': False,
                    'message': 'Unauthorized',
                    'data': {'error_reason': 'not_authenticated'}
                },
                status=status.HTTP_401_UNAUTHORIZED
            )
        
        serializer = MeSerializer(request.user)
        
        return Response(
            {
                'success': True,
                'message': 'User profile retrieved',
                'data': serializer.data
            },
            status=status.HTTP_200_OK
        )
    
    @extend_schema(
        request=LogoutRequestSerializer,
        responses=LogoutResponseSerializer,
        description="Logout and revoke the current session. Requires valid JWT access token.",
        tags=['auth']
    )
    @action(detail=False, methods=['post'], permission_classes=[IsAuthenticated])
    def logout(self, request):
        """Logout by revoking the current session."""
        
        serializer = LogoutSerializer(data={}, context={'request': request})
        
        if not serializer.is_valid():
            # Extract first error message
            errors = serializer.errors
            error_msg = 'Logout failed.'
            for field, msgs in errors.items():
                if isinstance(msgs, list) and msgs:
                    error_msg = msgs[0]
                    break
            
            return Response(
                {
                    'success': False,
                    'message': error_msg
                },
                status=status.HTTP_401_UNAUTHORIZED
            )
        
        result = serializer.save()
        
        return Response(
            {
                'success': True,
                'message': 'Logged out successfully',
                'data': result
            },
            status=status.HTTP_200_OK
        )
    
    @extend_schema(
        request=LogoutAllRequestSerializer,
        responses=LogoutAllResponseSerializer,
        description="Logout from all devices/sessions. Optionally keep current session active.",
        tags=['auth']
    )
    @action(detail=False, methods=['post'], permission_classes=[IsAuthenticated])
    def logout_all(self, request):
        """Logout from all sessions. Optionally keep current session active."""
        
        serializer = LogoutAllSerializer(data=request.data, context={'request': request})
        
        if not serializer.is_valid():
            # Extract first error message
            errors = serializer.errors
            error_msg = 'Logout all failed.'
            for field, msgs in errors.items():
                if isinstance(msgs, list) and msgs:
                    error_msg = msgs[0]
                    break
            
            return Response(
                {
                    'success': False,
                    'message': error_msg
                },
                status=status.HTTP_400_BAD_REQUEST
            )
        
        result = serializer.save()
        
        return Response(
            {
                'success': True,
                'message': 'Logged out from all sessions',
                'data': result
            },
            status=status.HTTP_200_OK
        )
