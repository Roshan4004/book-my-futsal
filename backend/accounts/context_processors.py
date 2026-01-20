"""
Global context processor to expose environment variables to all templates.
This allows all email templates and other templates to access env vars directly.
"""
import os


def env_vars_to_template_context(request):
    """
    Context processor that exposes environment variables to templates.
    Makes .ENV vars globally available in Jinja templates.
    
    Usage in templates:
        {{ COMPANY_NAME }}
        {{ COMPANY_LOGO_URL }}
        {{ CONTACT_URL }}
        {{ PRIVACY_URL }}
        {{ TERMS_URL }}
        {{ PRIMARY_COLOR }}
        {{ SECONDARY_COLOR }}
    """
    return {
        # Company branding
        'COMPANY_NAME': os.getenv('COMPANY_NAME', 'Futsal Booking'),
        'COMPANY_LOGO_URL': os.getenv('COMPANY_LOGO_URL', ''),
        
        # URLs (full URLs from ENV)
        'CONTACT_URL': os.getenv('CONTACT_URL', 'https://futsalbooking.com/contact'),
        'PRIVACY_URL': os.getenv('PRIVACY_URL', 'https://futsalbooking.com/privacy'),
        'TERMS_URL': os.getenv('TERMS_URL', 'https://futsalbooking.com/terms'),
        
        # Colors (hex values)
        'PRIMARY_COLOR': os.getenv('PRIMARY_COLOR', '#4CAF50'),
        'SECONDARY_COLOR': os.getenv('SECONDARY_COLOR', '#45a049'),
    }
