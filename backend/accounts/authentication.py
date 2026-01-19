from rest_framework.exceptions import AuthenticationFailed as DRFAuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken, AuthenticationFailed
from drf_spectacular.extensions import OpenApiAuthenticationExtension
from django.utils import timezone
from .models import Session


class CustomAuthenticationFailed(DRFAuthenticationFailed):
    """
    Custom authentication exception that carries full error structure.
    Allows returning standardized {success, message, data} with error_reason and session_status.
    """
    def __init__(self, message, error_reason=None, session_status=None, code=None):
        self.message = message
        self.error_reason = error_reason
        self.session_status = session_status
        self.code = code or 'authentication_failed'
        super().__init__(message, code=self.code)


class CustomJWTAuthentication(JWTAuthentication):
    """
    Custom JWT Authentication with session validation.
    Handles:
    - JWT token decoding
    - Session lookup by session_id in token claims
    - Session status validation (active/revoked/expired)
    - Refresh token expiry checks
    - User active status check
    - Returns full error structure with error_reason and session_status
    """
    def authenticate(self, request):
        try:
            # Call parent to get user and validated_token
            result = super().authenticate(request)
            if result is None:
                return None
            
            user, validated_token = result
            
            # Extract session_id from JWT token claims
            session_id = validated_token.get('session_id')
            if not session_id:
                raise CustomAuthenticationFailed(
                    'Invalid token: missing session_id',
                    error_reason='invalid_token',
                    session_status=None
                )
            
            # Lookup session from database
            try:
                session = Session.objects.select_related('user').get(id=session_id)
            except Session.DoesNotExist:
                raise CustomAuthenticationFailed(
                    'Session not found. Please login again.',
                    error_reason='session_not_found',
                    session_status='not_found'
                )
            
            # Check session status
            if session.status != 'active':
                raise CustomAuthenticationFailed(
                    f'Session is {session.status}. Please login again.',
                    error_reason='session_inactive',
                    session_status=session.status
                )
            
            # Check if refresh token is expired
            if timezone.now() > session.refresh_token_expires_at:
                session.status = 'expired'
                session.revoke_reason = 'token_expired'
                session.status_changed_at = timezone.now()
                session.save(update_fields=['status', 'revoke_reason', 'status_changed_at'])
                raise CustomAuthenticationFailed(
                    'Session expired. Please login again.',
                    error_reason='token_expired',
                    session_status='expired'
                )
            
            # Check if user is active
            if not session.user.is_active:
                raise CustomAuthenticationFailed(
                    'User account is inactive.',
                    error_reason='user_inactive',
                    session_status='active'
                )
            
            # Update last_activity
            session.last_activity = timezone.now()
            session.save(update_fields=['last_activity'])
            
            # Attach session to request for use in views
            request.session_obj = session
            
            return user, validated_token
            
        except CustomAuthenticationFailed:
            # Re-raise our custom exception as-is
            raise
        except (InvalidToken, AuthenticationFailed) as e:
            raise CustomAuthenticationFailed(
                'Invalid or expired token. Please login again.',
                error_reason='invalid_token',
                session_status=None
            )


# This is wrapper for drf-spectacular which is for documentation. This makes sure that authorization header form is shown in the docs page
class CustomJWTAuthScheme(OpenApiAuthenticationExtension):
    target_class = "accounts.authentication.CustomJWTAuthentication"
    name = "jwtAuth"

    def get_security_definition(self, auto_schema):
        return {
            "type": "http",
            "scheme": "bearer",
            "bearerFormat": "JWT",
            "description": "JWT Bearer auth. Use Authorization: Bearer <access_token>"
        }
