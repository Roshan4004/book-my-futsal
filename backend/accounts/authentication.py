from rest_framework.exceptions import AuthenticationFailed as DRFAuthenticationFailed
from rest_framework_simplejwt.authentication import JWTAuthentication
from rest_framework_simplejwt.exceptions import InvalidToken, AuthenticationFailed
from drf_spectacular.extensions import OpenApiAuthenticationExtension

class CustomJWTAuthentication(JWTAuthentication):
    """
    Custom JWT Authentication to handle SimpleJWT errors gracefully.
    Replaces vague 'Given token not valid...' errors with user-friendly messages.
    """
    def authenticate(self, request):
        try:
            return super().authenticate(request)
        except (InvalidToken, AuthenticationFailed) as e:
            # 1. Check if middleware already captured a specific error (e.g. session expired in DB)
            if hasattr(request, 'session_validation_error') and request.session_validation_error:
                raise DRFAuthenticationFailed(request.session_validation_error.get('message', 'Invalid or expired token. Please login again.'))
            
            # 2. Fallback for generic token errors (e.g. malformed, bad signature)
            raise DRFAuthenticationFailed('Invalid or expired token. Please login again.')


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
