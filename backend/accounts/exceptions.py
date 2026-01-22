from rest_framework import status
from rest_framework.exceptions import APIException
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler
from rest_framework.exceptions import ValidationError as DRFValidationError

class CustomDetailedError(APIException):
    """
    Custom validation exception that carries full error structure.
    Allows returning standardized {success, message, data} with error_reason.
    Extends APIException so it bubbles up from serializer and reaches exception handler.
    """
    def __init__(self, message, error_reason=None, code=None, status_code=status.HTTP_400_BAD_REQUEST, extra_data={}):
        self.message = message
        self.error_reason = error_reason
        self.code = code or 'validation_failed'
        self.status_code = status_code
        self.extra_data=extra_data
        super().__init__(detail=message)

def custom_exception_handler(exc, context):
    """
    Custom exception handler to standardize all error responses.
    
    For CustomAuthenticationFailed: returns full structure with error_reason and session_status
    For CustomDetailedError: returns structure with error_reason
    For other errors: returns simple {success: false, message: "..."}
    """
    from accounts.authentication import CustomAuthenticationFailed
    
    # Handle CustomAuthenticationFailed with full error structure
    if isinstance(exc, CustomAuthenticationFailed):
        return Response(
            {
                'success': False,
                'message': exc.message,
                'data': {
                    'error_reason': exc.error_reason,
                    'session_status': exc.session_status
                }
            },
            status=status.HTTP_401_UNAUTHORIZED
        )
    
    # Handle CustomDetailedError with error_reason
    if isinstance(exc, CustomDetailedError):
        return Response(
            {
                'success': False,
                'message': exc.message,
                'data': {
                    'error_reason': exc.error_reason,
                    'extra_data': exc.extra_data
                }
            },
            status=exc.status_code
        )
    
    # Get the default DRF exception response
    response = drf_exception_handler(exc, context)
    
    if response is not None:
        # Extract message from exception
        message = str(response.data.get('detail', str(exc))) if hasattr(response, 'data') else str(exc)
        
        # Simple standardized format for other errors
        response.data = {
            'success': False,
            'message': message
        }
    
    return response
