import threading
import datetime
from django.template.loader import render_to_string
from .context_data import get_frontend_url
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
                verification_link = f"{frontend_url}verify-email?token={verification_code.token}"
                print(f"verification_link: {verification_link}")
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


def send_onboarding_complete_email_async(user, request=None, upload_complete_event=None):
    """
    Send onboarding completion email with profile summary and login methods.
    Runs asynchronously in background thread (non-blocking).
    
    Waits for avatar upload to complete if one is in progress, ensuring
    the email includes the latest profile photo URL.
    
    Args:
        user: Django User object (with full profile data)
        request: Django request object (to extract frontend URL)
        upload_complete_event: threading.Event() to signal when avatar upload is done
    """
    def _send_email():
        """Background task: send onboarding complete email."""
        try:
            from .appwrite_helpers import send_email_appwrite
            
            # Only send if user has email
            if not user.email:
                return
            
            # Wait for avatar upload to complete if in progress
            if upload_complete_event:
                upload_complete_event.wait()  # Blocks until upload finishes
            
            # Refresh user from DB to get latest profile_photo_url
            user.refresh_from_db()
            
            # Extract frontend URL from request
            frontend_url = get_frontend_url(request) if request else 'http://localhost:3000'
            
            # Build dashboard URL
            dashboard_url = f"{frontend_url}/dashboard"
            
            # Determine login methods
            has_email = bool(user.email)
            has_password = user.has_usable_password()
            
            # Build context with custom vars needed for this email
            context = {
                'full_name': user.full_name or user.username,
                'email': user.email,
                'phone_number': user.phone_number or 'Not provided',
                'address': user.address or 'Not provided',
                'profile_photo_url': user.profile_photo_url,
                'auth_provider': user.auth_provider,
                'has_email': has_email,
                'has_password': has_password,
                'dashboard_url': dashboard_url,
                # ENV vars are automatically added by context processor
            }
            
            # Render HTML template
            html_message = render_to_string('accounts/onboarding_complete_email.html', context, request)
            user_unique = user.email.split("@")[0] if user.email else user.username
            email_sending_id = f"{user_unique}-{datetime.datetime.now().timestamp():.0f}"
            
            # Send via Appwrite
            send_email_appwrite(email_sending_id, "Welcome to BookMyFutsal! Your Profile is Ready", html_message, str(user.id))
            
        except Exception as e:
            # Log error in production but don't block
            print(f"Failed to send onboarding complete email: {str(e)}")
            pass
    
    # Start background thread (non-blocking)
    thread = threading.Thread(target=_send_email, daemon=True)
    thread.start()


def send_email_verification_success_async(user, request=None):
    """
    Send email verification success confirmation.
    Runs asynchronously in background thread (non-blocking).
    
    Sent after user successfully verifies their email via link or code.
    Includes next steps, login options, and dashboard link.
    
    Args:
        user: Django User object
        request: Django request object (to extract frontend URL)
    """
    def _send_email():
        """Background task: send email verification success email."""
        try:
            from .appwrite_helpers import send_email_appwrite
            
            # Only send if user has email
            if not user.email:
                return
            
            # Refresh user to get latest profile data
            user.refresh_from_db()
            
            # Extract frontend URL from request
            frontend_url = get_frontend_url(request) if request else 'http://localhost:3000'
            dashboard_url = f"{frontend_url}/dashboard"
            
            # Get user profile data
            full_name = user.first_name or user.username
            phone_number = user.phone_number or "Not set"
            address = user.address or "Not set"
            profile_photo_url = user.profile_photo_url or None
            
            # Determine primary auth provider
            oauth_account = user.oauth_accounts.first()
            auth_provider = oauth_account.provider if oauth_account else "local"
            
            # Check login capabilities
            has_password = user.has_usable_password()
            has_email = bool(user.email)
            
            # Build context matching onboarding email structure
            context = {
                'full_name': full_name,
                'email': user.email,
                'phone_number': phone_number,
                'address': address,
                'profile_photo_url': profile_photo_url,
                'auth_provider': auth_provider,
                'has_email': has_email,
                'has_password': has_password,
                'dashboard_url': dashboard_url,
                # ENV vars are automatically added by context processor
            }
            
            # Render HTML template
            html_message = render_to_string('accounts/email_verification_success.html', context, request)
            user_unique = user.email.split("@")[0] if user.email else user.username
            email_sending_id = f"{user_unique}-{datetime.datetime.now().timestamp():.0f}"
            
            # Send via Appwrite
            send_email_appwrite(email_sending_id, "Email Verified Successfully!", html_message, str(user.id))
            
        except Exception as e:
            # Log error in production but don't block
            print(f"Failed to send email verification success: {str(e)}")
            pass
    
    # Start background thread (non-blocking)
    thread = threading.Thread(target=_send_email, daemon=True)
    thread.start()
