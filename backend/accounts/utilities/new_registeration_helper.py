import threading
import datetime
from django.template.loader import render_to_string
from .email_context import get_frontend_url
from .appwrite_helpers import create_appwrite_user
from .appwrite_helpers import send_email_appwrite


def send_verification_email_async(email, username, verification_code, user_id=None, full_name=None, request=None):
    """
    Send verification email asynchronously in background thread.
    Also creates Appwrite shadow user in the same thread.
    Non-blocking operation - doesn't delay response.
    
    Args:
        email (str): User email address
        username (str): User username
        verification_code (VerificationCode): Verification code object with token
        user_id (str): Django user ID (for Appwrite user creation)
        full_name (str): User full name (for Appwrite user creation)
        request: Django request object (to extract frontend URL)
    """
    def _send_email_and_create_appwrite_user():
        """Background task: create Appwrite user and send email."""
        try:
            # Create Appwrite shadow user first (dependency for messaging)
            if user_id and full_name:
                create_appwrite_user(user_id, email, full_name)
            
            # Extract frontend URL from request
            frontend_url = get_frontend_url(request) if request else 'http://localhost:3000'
            
            # Build verification link
            verification_link = f"{frontend_url}/verify-email?token={verification_code.token}"
            
            # Build context with only custom vars needed for this email
            context = {
                'username': username,
                'code': verification_code.code,
                'verification_link': verification_link,
                # ENV vars are automatically added by context processor
            }
            
            # Render HTML template and send email
            html_message = render_to_string('accounts/verification_email.html', context, request)
            with open("output.html", "w", encoding='utf-8') as f:
                f.write(html_message)
            user_unique=email.split("@")[0]
            email_sending_id=f"{user_unique}-{datetime.datetime.now().timestamp():.0f}"
            print(email_sending_id)
            send_email_appwrite(email_sending_id, "Verify your email - BookMyFutsal", html_message, user_id)

        except Exception as e:
            # Log error in production
            print(f"Failed to send email or create Appwrite user: {str(e)}")
            pass
    
    # Start single background thread for both Appwrite user creation and email sending
    thread = threading.Thread(target=_send_email_and_create_appwrite_user, daemon=True)
    thread.start()