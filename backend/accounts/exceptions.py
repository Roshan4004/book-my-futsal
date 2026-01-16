from rest_framework import status
from rest_framework.exceptions import APIException
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler


def custom_exception_handler(exc, context):
    """
    Custom exception handler to standardize all error responses.
    
    Returns a simple format:
    {
        "success": false,
        "message": "..."
    }
    """
    
    # Get the default DRF exception response
    response = drf_exception_handler(exc, context)
    
    if response is not None:
        # Extract message from exception
        message = str(response.data.get('detail', str(exc))) if hasattr(response, 'data') else str(exc)
        
        # Simple standardized format
        response.data = {
            'success': False,
            'message': message
        }
    
    return response
