import logging
from django.utils import timezone
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken, AuthenticationFailed
from django.http import JsonResponse

from .models import Session

logger = logging.getLogger(__name__)


class SessionValidationMiddleware:
    """
    Middleware to validate session status on every authenticated API request.
    
    Flow:
    1. Extract JWT token from Authorization header
    2. Get session_id from JWT claims
    3. Validate session exists in database
    4. Check session status (active/revoked/expired)
    5. Check refresh token expiry
    6. Update last_activity timestamp
    7. Attach session to request for use in views
    
    Standardized error response format:
    {
        "success": false,
        "message": "...",
        "data": {
            "error_reason": "...",
            "session_status": "..."
        }
    }
    """
    
    def __init__(self, get_response):
        self.get_response = get_response
    
    def __call__(self, request):
        # Only validate API requests
        if request.path.startswith('/api/') or request.path.startswith('/accounts/'):
            self._validate_session(request)
        
        response = self.get_response(request)
        return response
    
    def _validate_session(self, request):
        """Validate session from JWT token."""
        
        # Skip auth endpoints (login, refresh, etc.)
        skip_paths = [
            '/accounts/auth/login/',
            '/accounts/auth/refresh/',
            '/api/schema/',
            '/api/schema/swagger-ui/',
            '/api/schema/redoc/'
        ]
        
        if any(request.path.startswith(path) for path in skip_paths):
            request.session_obj = None
            return
        
        # Extract Authorization header
        auth_header = request.META.get('HTTP_AUTHORIZATION', '')
        
        # If no token, skip (will be caught by permission classes)
        if not auth_header.startswith('Bearer '):
            request.session_obj = None
            return
        
        try:
            # Extract and validate JWT token
            token_str = auth_header.split(' ')[1]
            jwt_auth = JWTAuthentication()
            validated_token = jwt_auth.get_validated_token(token_str)
            
            # Get session_id from token claims
            session_id = validated_token.get('session_id')
            
            if not session_id:
                request.session_validation_error = {
                    'success': False,
                    'message': 'Invalid token: missing session_id',
                    'data': {
                        'error_reason': 'invalid_token',
                        'session_status': None
                    }
                }
                return
            
            # Query session from database
            try:
                session = Session.objects.get(id=session_id)
            except Session.DoesNotExist:
                request.session_validation_error = {
                    'success': False,
                    'message': 'Session not found. Please login again.',
                    'data': {
                        'error_reason': 'session_null',
                        'session_status': 'not_found'
                    }
                }
                return
            
            # Check session status
            if session.status != 'active':
                request.session_validation_error = {
                    'success': False,
                    'message': f'Session is {session.status}. Please login again.',
                    'data': {
                        'error_reason': 'status_inactive',
                        'session_status': session.status
                    }
                }
                return
            
            # Check refresh token expiry
            if timezone.now() > session.refresh_token_expires_at:
                session.status = 'expired'
                session.revoke_reason = 'token_expired'
                session.status_changed_at = timezone.now()
                session.save(update_fields=['status', 'revoke_reason', 'status_changed_at'])
                
                request.session_validation_error = {
                    'success': False,
                    'message': 'Session expired. Please login again.',
                    'data': {
                        'error_reason': 'token_expired',
                        'session_status': 'expired'
                    }
                }
                return
            
            # Update last_activity
            session.last_activity = timezone.now()
            session.save(update_fields=['last_activity'])
            
            # Attach session to request for use in views
            request.session_obj = session
            
        except (InvalidToken, AuthenticationFailed) as e:
            request.session_validation_error = {
                'success': False,
                'message': 'Invalid or expired token. Please login again.',
                'data': {
                    'error_reason': 'invalid_token',
                    'session_status': None
                }
            }
            return
        except Exception as e:
            # Log unexpected errors but don't block request
            logger.error(f"Session validation error: {str(e)}")
            request.session_obj = None
