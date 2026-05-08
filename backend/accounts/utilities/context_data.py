from django.conf import settings

def get_frontend_url(request=None):
    return settings.FRONTEND_URL