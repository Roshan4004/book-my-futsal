from rest_framework import status
from rest_framework.exceptions import APIException
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler


def custom_exception_handler(exc, context):
    """
    Custom exception handler to standardize all error responses.
    
    For CustomAuthenticationFailed: returns full structure with error_reason and session_status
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
