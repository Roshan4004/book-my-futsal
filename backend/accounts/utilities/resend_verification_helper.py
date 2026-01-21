import threading
import datetime
from django.template.loader import render_to_string
from .email_context import get_frontend_url
from .appwrite_helpers import send_email_appwrite


def resend_verification_email_async(email, username, verification_code, user_id, request=None):
    """
    Resend verification email asynchronously in background thread.
    Does NOT create Appwrite user (assumes user exists).
    
    Args:
        email (str): User email address
        username (str): User username
        verification_code (VerificationCode): Verification code object
        user_id (str): Django user ID
        request: Django request object
    """
    def _send_email():
        """Background task: send email."""
        try:
            # Extract frontend URL from request
            frontend_url = get_frontend_url(request) if request else 'http://localhost:3000'
            
            # Build verification link
            verification_link = f"{frontend_url}/verify-email?token={verification_code.token}"
            
            # Build context
            context = {
                'username': username,
                'code': verification_code.code,
                'verification_link': verification_link,
            }
            
            # Render HTML template
            html_message = render_to_string('accounts/verification_email.html', context, request)
            
            # Generate unique ID for logging/tracking
            user_unique = email.split("@")[0]
            email_sending_id = f"{user_unique}-{datetime.datetime.now().timestamp():.0f}"
            
            # Send using Appwrite
            send_email_appwrite(email_sending_id, "Verify your email - BookMyFutsal", html_message, user_id)

        except Exception as e:
            # Log error in production
            print(f"Failed to resend email: {str(e)}")
            pass
    
    # Start background thread
    thread = threading.Thread(target=_send_email, daemon=True)
    thread.start()
