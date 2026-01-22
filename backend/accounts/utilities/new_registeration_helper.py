import threading
import datetime
from django.template.loader import render_to_string
from .email_context import get_frontend_url
from .appwrite_helpers import create_appwrite_user
from .appwrite_helpers import send_email_appwrite


def send_verification_email_async(email, username, verification_code, user_id=None, full_name=None, request=None, is_local=True):
    """
    Send verification email and create Appwrite user asynchronously in background thread.
    Non-blocking operation - doesn't delay response.
    
    Args:
        email (str): User email address
        username (str): User username
        verification_code (VerificationCode): Verification code object with token (only for local users)
        user_id (str): Django user ID (for Appwrite user creation)
        full_name (str): User full name (for Appwrite user creation)
        request: Django request object (to extract frontend URL)
        is_local (bool): If True, send email verification. If False, just create Appwrite user (OAuth flow)
    """
    def _send_email_and_create_appwrite_user():
        """Background task: create Appwrite user and optionally send email."""
        try:
            # Create Appwrite shadow user first (dependency for messaging)
            if user_id and full_name:
                create_appwrite_user(user_id, email, full_name)
            
            # Only send verification email for local users
            if is_local and verification_code:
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
                user_unique = email.split("@")[0] if email else username
                email_sending_id = f"{user_unique}-{datetime.datetime.now().timestamp():.0f}"
                send_email_appwrite(email_sending_id, "Verify your email - BookMyFutsal", html_message, user_id)

        except Exception as e:
            # Log error in production
            print(f"Failed to send email or create Appwrite user: {str(e)}")
            pass
    
    # Start single background thread for both Appwrite user creation and email sending
    thread = threading.Thread(target=_send_email_and_create_appwrite_user, daemon=True)
    thread.start()

def upload_oauth_avatar_async(user, avatar_url, provider):
    """
    Download and upload OAuth avatar to Appwrite asynchronously.
    Updates user profile_photo_url with Appwrite URL.
    Non-blocking operation.
    
    Args:
        user: Django User object
        avatar_url (str): Avatar URL from OAuth provider (Google = direct URL, Facebook = image object URL)
        provider (str): 'google' or 'facebook'
    """
    def _download_and_upload_avatar():
        """Background task: download avatar and upload to Appwrite."""
        try:
            from .appwrite_helpers import upload_image_to_appwrite
            import requests
            from io import BytesIO
            
            # Download avatar from provider URL
            response = requests.get(avatar_url, timeout=10)
            response.raise_for_status()
            
            # Create file-like object
            avatar_file = BytesIO(response.content)
            avatar_file.name = f"{provider}_avatar_{user.id}.jpg"
            
            # Upload to Appwrite
            appwrite_url = upload_image_to_appwrite(avatar_file)
            
            # Update user profile photo URL
            user.profile_photo_url = appwrite_url
            user.save(update_fields=['profile_photo_url'])
            
        except Exception as e:
            # Log error but don't fail - missing avatar isn't critical
            print(f"Failed to upload OAuth avatar: {str(e)}")
            pass
    
    # Start background thread
    thread = threading.Thread(target=_download_and_upload_avatar, daemon=True)
    thread.start()