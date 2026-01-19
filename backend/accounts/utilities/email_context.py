def get_frontend_url(request):
    """
    Extract base frontend URL from request.
    Handles both HTTP and HTTPS.
    
    Args:
        request: Django request object
    
    Returns:
        str: Frontend base URL (e.g., 'https://localhost:3000')
    """
    protocol = 'https' if request.is_secure() else 'http'
    host = request.get_host()
    return f"{protocol}://{host}"