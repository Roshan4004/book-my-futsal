from django.conf import settings

def get_frontend_url(request=None):
    """Frontend address without a trailing slash, however it is set in the env."""
    return settings.FRONTEND_URL.rstrip('/')