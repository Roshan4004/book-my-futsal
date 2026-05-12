import hashlib
import secrets
from datetime import timedelta
from django.utils import timezone
from rest_framework import serializers
from drf_spectacular.utils import extend_schema_field
from drf_spectacular.types import OpenApiTypes
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework import status

from ..models import User, Session, OAuthAccount
from ..utilities.auth_helper import create_session_and_tokens
from ..authentication import CustomAuthenticationFailed
from ..exceptions import CustomDetailedError


class MeSerializer(serializers.ModelSerializer):
    """Serializer for current user profile data."""
    is_onboarding_required = serializers.SerializerMethodField(help_text="True if user needs to complete profile setup")
    requires_email_verification = serializers.SerializerMethodField(help_text="True if user is from local auth and email is not verified")
    has_usable_password = serializers.SerializerMethodField(help_text="True if user has set a password")
    
    
    class Meta:
        model = User
        fields = [
            'id', 'email', 'username', 'full_name', 'phone_number', 'address', 'role', 
            'profile_photo_url', 'is_email_verified', 'auth_provider',
            'is_onboarding_required', 'requires_email_verification', 'has_usable_password', 'created_at'
        ]
        read_only_fields = fields
    
    @extend_schema_field(OpenApiTypes.BOOL)
    def get_is_onboarding_required(self, obj) -> bool:
        return bool(obj.is_onboarding_required())
    
    @extend_schema_field(OpenApiTypes.BOOL)
    def get_requires_email_verification(self, obj) -> bool:
        """Check if user needs email verification (local auth + not verified)."""
        return obj.auth_provider == 'local' and not obj.is_email_verified

    @extend_schema_field(OpenApiTypes.BOOL)
    def get_has_usable_password(self, obj) -> bool:
        return bool(obj.has_usable_password())

class LoginSerializer(serializers.Serializer):
    """
    Login serializer that handles:
    - Email/username and password validation (accepts email OR username)
    - Device info extraction from User-Agent
    - IP address extraction
    - Device fingerprinting
    - Session creation with hashed refresh token
    - JWT token generation
    
    Response includes user data, access/refresh tokens, and session_id
    """
    
    email = serializers.EmailField(required=False,allow_null= True, allow_blank=True, help_text="User email address (either email or username required)")
    username = serializers.CharField(required=False,allow_null= True, allow_blank=True, help_text="User username (either email or username required)")
    password = serializers.CharField(write_only=True, required=True, help_text="User password")
    location = serializers.JSONField(required=False, allow_null=True, help_text="Optional location: {city, country, country_code, latitude, longitude}. If not provided, will be auto-fetched from IP.")
    
    def validate(self, attrs):
        """Validate email/username and password."""
        email = attrs.get('email', '').strip() if attrs.get('email') else ''
        username = attrs.get('username', '').strip() if attrs.get('username') else ''
        password = attrs.get('password')
        
        # Ensure at least one of email or username is provided
        if not email and not username:
            raise CustomAuthenticationFailed(
                'Either email or username must be provided.',
                error_reason='missing_credentials',
                session_status=None
            )
        
        # Try to find user by email or username (must be active)
        user = None
        try:
            if email:
                user = User.objects.get(email=email.lower(), is_active=True)
            elif username:
                user = User.objects.get(username=username, is_active=True)
        except User.DoesNotExist:
            raise CustomAuthenticationFailed(
                'Invalid email/username or password.',
                error_reason='invalid_credentials',
                session_status=None
            )
        
        # Check password
        if not user.check_password(password):
            raise CustomAuthenticationFailed(
                'Invalid email/username or password.',
                error_reason='invalid_credentials',
                session_status=None
            )
        
        # Check if user is active
        if not user.is_active:
            raise CustomAuthenticationFailed(
                'User account is inactive.',
                error_reason='user_inactive',
                session_status=None
            )
        
        attrs['user'] = user
        return attrs
    
    def create(self, validated_data):
        """
        Create session, device, and generate tokens using shared helper.
        """
        from ..utilities.auth_helper import create_session_and_tokens
        
        user = validated_data['user']
        request = self.context.get('request')
        location = validated_data.get('location')
        
        # Use shared helper to create session and tokens
        result = create_session_and_tokens(user, request, location)
        
        return {
            'user': result['user'],
            'session': result['session'],
            'device': result['device'],
            'access_token': result['access_token'],
            'refresh_token': result['refresh_token'],
            'device_info': result['device_info'],
            'location': location,
        }


class TokensSerializer(serializers.Serializer):
    access = serializers.CharField()
    refresh = serializers.CharField()
    expires_in = serializers.IntegerField(help_text="Access token lifetime in seconds")
    refresh_expires_in = serializers.IntegerField(help_text="Refresh token lifetime in seconds")
    token_type = serializers.CharField()


class LoginDataSerializer(serializers.Serializer):
    user = MeSerializer()
    tokens = TokensSerializer()
    session_id = serializers.CharField()


class LoginResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = LoginDataSerializer()


class MeResponseSerializer(serializers.Serializer):
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = MeSerializer()


class RefreshRequestSerializer(serializers.Serializer):
    """Request serializer for token refresh endpoint."""
    refresh = serializers.CharField(
        help_text="Plain refresh token issued during login. Used to validate session and rotate tokens.",
        write_only=True
    )


class RefreshSerializer(serializers.Serializer):
    """
    Refresh token validation and rotation serializer.
    Handles:
    - Hash validation against stored session
    - Session status checks (active, not expired)
    - User active status check
    - Refresh token rotation
    - New JWT access token generation
    """
    refresh = serializers.CharField(
        write_only=True,
        help_text="Plain refresh token"
    )

    def validate_refresh(self, value):
        """Validate refresh token exists and session is valid."""
        from django.conf import settings
        
        # Hash the plain token
        refresh_hash = hashlib.sha256(value.encode()).hexdigest()
        
        # Lookup session
        try:
            session = Session.objects.select_related('user').get(refresh_token_hash=refresh_hash)
        except Session.DoesNotExist:
            raise CustomAuthenticationFailed(
                'Invalid or expired refresh token. Please login again.',
                error_reason='refresh_token_invalid',
                session_status='not_found'
            )
        
        # Check if expired
        if timezone.now() > session.refresh_token_expires_at:
            session.status = 'expired'
            session.revoke_reason = 'token_expired'
            session.status_changed_at = timezone.now()
            session.save(update_fields=['status', 'revoke_reason', 'status_changed_at'])
            raise CustomAuthenticationFailed(
                'Session expired. Please login again.',
                error_reason='token_expired',
                session_status='expired'
            )
        
        # Check if active
        if session.status != 'active':
            raise CustomAuthenticationFailed(
                f'Session is {session.status}. Please login again.',
                error_reason='session_inactive',
                session_status=session.status
            )
        
        # Check if user is active
        if not session.user.is_active:
            raise CustomAuthenticationFailed(
                'User account is inactive.',
                error_reason='user_inactive',
                session_status='active'
            )
        
        # Store session for create() to use
        self.session = session
        return value
    
    def create(self, validated_data):
        """Rotate refresh token and generate new access token."""
        from django.conf import settings
        
        session = self.session
        user = session.user
        # Generate new plain refresh token
        new_refresh_plain = secrets.token_urlsafe(32)
        new_refresh_hash = hashlib.sha256(new_refresh_plain.encode()).hexdigest()
        
        # Use refresh lifetime from settings
        refresh_lifetime = settings.SIMPLE_JWT.get('REFRESH_TOKEN_LIFETIME', timedelta(days=7))
        
        # Rotate token in session
        session.refresh_token_hash = new_refresh_hash
        session.refresh_token_expires_at = timezone.now() + refresh_lifetime
        session.last_activity = timezone.now()
        session.save(update_fields=['refresh_token_hash', 'refresh_token_expires_at', 'last_activity'])
        
        # Generate new access token with session_id
        refresh_jwt = RefreshToken.for_user(user)
        refresh_jwt['session_id'] = str(session.id)
        access_token = str(refresh_jwt.access_token)
        
        # Dynamic token lifetimes from settings
        try:
            expires_in = int(settings.SIMPLE_JWT['ACCESS_TOKEN_LIFETIME'].total_seconds())
        except (AttributeError, KeyError, TypeError):
            expires_in = 300  # fallback: 5 minutes
        
        try:
            refresh_expires_in = int(refresh_lifetime.total_seconds())
        except (AttributeError, TypeError):
            refresh_expires_in = 604800  # fallback: 7 days
        
        return {
            'tokens': {
                'access': access_token,
                'refresh': new_refresh_plain,
                'expires_in': expires_in,
                'refresh_expires_in': refresh_expires_in,
                'token_type': 'Bearer'
            },
            'session_id': str(session.id),
            'requires_onboarding': user.is_onboarding_required(),
            'requres_email_verification':user.requires_email_verification()

        }


class RefreshDataSerializer(serializers.Serializer):
    """Response data for refresh endpoint."""
    tokens = TokensSerializer()
    session_id = serializers.CharField()


class RefreshResponseSerializer(serializers.Serializer):
    """Success response for refresh endpoint."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = RefreshDataSerializer()


class LogoutSerializer(serializers.Serializer):
    """
    Logout serializer that revokes the current session.
    Auth layer has already validated the session, so just revoke it.
    """

    def create(self, validated_data):
        """Mark session as revoked."""
        request = self.context.get('request')
        session_id = request.auth.get('session_id')
        
        session = Session.objects.get(id=session_id)
        session.status = 'revoked'
        session.revoke_reason = 'user_logout'
        session.status_changed_at = timezone.now()
        session.save(update_fields=['status', 'revoke_reason', 'status_changed_at'])
        
        return {
            'session_id': str(session.id)
        }


class LogoutRequestSerializer(serializers.Serializer):
    """Request serializer for logout endpoint (no body parameters required)."""
    pass


class LogoutAllRequestSerializer(serializers.Serializer):
    """Request serializer for logout-all endpoint."""
    logout_current = serializers.BooleanField(
        required=False,
        default=True,
        help_text="If true, revoke current session and require login. If false, keep current session active."
    )


class LogoutAllSerializer(serializers.Serializer):
    """
    Logout all sessions serializer that revokes all user sessions.
    Optionally keeps the current session active.
    Uses bulk_update for performance.
    """
    logout_current = serializers.BooleanField(required=False, default=True)


    def validate(self, value):
        """Validate that current device is trusted before allowing logout all."""
        request = self.context.get('request')
        session_id = request.auth.get('session_id')
        
        # Get current session and device
        current_session = Session.objects.select_related('device').get(id=session_id)
        device = current_session.device
        
        # Check if device is trusted
        if not device.is_trusted:
            raise CustomDetailedError(
                message="You can only logout from all devices using a trusted device. Trust this device first.",
                error_reason='device_not_trusted',
                code='device_not_trusted',
                status_code=status.HTTP_401_UNAUTHORIZED
            )
        
        return value

    def create(self, validated_data):
        """Revoke all sessions of the user."""
        request = self.context.get('request')
        user = request.user
        logout_current = validated_data.get('logout_current', True)
        
        current_session_id = request.auth.get('session_id')
        
        # Get all active sessions for this user
        now = timezone.now()
        # Build base queryset and capture IDs BEFORE update so filter isn't affected
        sessions = Session.objects.filter(user=user, status='active')
        if not logout_current:
            sessions = sessions.exclude(id=current_session_id)

        revoked_session_ids = list(map(str, sessions.values_list('id', flat=True)))

        # Perform single SQL bulk update
        sessions.update(
            status='revoked',
            revoke_reason='user_logout_all',
            status_changed_at=now
        )
        
        return {
            'revoked_sessions': revoked_session_ids,
            'requires_login': logout_current
        }


class LogoutAllDataSerializer(serializers.Serializer):
    """Response data for logout-all endpoint."""
    revoked_sessions = serializers.ListField(child=serializers.CharField())
    requires_login = serializers.BooleanField()


class LogoutAllResponseSerializer(serializers.Serializer):
    """Success response for logout-all endpoint."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = LogoutAllDataSerializer()


class LogoutDataSerializer(serializers.Serializer):
    """Response data for logout endpoint."""
    session_id = serializers.CharField()


class LogoutResponseSerializer(serializers.Serializer):
    """Success response for logout endpoint."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = LogoutDataSerializer()


class AvatarUploadSerializer(serializers.Serializer):
    """
    Serializer for uploading user avatar.
    """
    avatar = serializers.FileField(required=True, help_text="Image file (max 5MB)")
    
    def validate_avatar(self, value):
        # Check file size (5MB limit)
        limit = 5 * 1024 * 1024
        if value.size > limit:
            raise serializers.ValidationError('File too large. Size should not exceed 5 MiB.')
        return value

class OAuthLoginSerializer(serializers.Serializer):
    """
    OAuth login/register serializer for Google and Facebook.
    
    Handles:
    1. Token validation with provider
    2. User lookup by OAuthAccount
    3. Email conflict detection and resolution
    4. Auto user creation if needed
    5. Session and token generation
    
    Response: Same structure as LoginSerializer (user, tokens, session_id)
    """
    token = serializers.CharField(help_text="OAuth access token from provider")
    provider = serializers.CharField(help_text="'google' or 'facebook'")
    # location = serializers.JSONField(required=False, allow_null=True, help_text="Optional location data")
    location=None
    
    def validate(self, attrs):
        """
        Validate OAuth token and handle user lookup/creation.
        """
        from ..utilities.oauth_helpers import get_oauth_user_info
        
        token = attrs.get('token')
        provider = attrs.get('provider', '').lower()
        location = attrs.get('location')
        
        # Validate provider
        if provider not in ['google', 'facebook']:
            raise CustomDetailedError(
                message="Invalid provider. Must be 'google' or 'facebook'.",
                error_reason='invalid_provider',
                code='invalid_provider',
                status_code=status.HTTP_400_BAD_REQUEST
            )
        
        # Validate token with provider
        try:
            oauth_user_info = get_oauth_user_info(token, provider)
        except Exception as e:
            raise CustomDetailedError(
                message=f"OAuth token validation failed: {str(e)}",
                error_reason='oauth_validation_failed',
                code='oauth_token_invalid',
                status_code=status.HTTP_401_UNAUTHORIZED
            )
        
        provider_user_id = oauth_user_info.get('id')
        oauth_email = oauth_user_info.get('email')  # May be None for Facebook
        oauth_name = oauth_user_info.get('name', '')
        oauth_picture = oauth_user_info.get('picture', '')
        
        if not provider_user_id:
            raise CustomDetailedError(
                message="Could not extract provider user ID from token.",
                error_reason='oauth_missing_id',
                code='oauth_missing_id',
                status_code=status.HTTP_400_BAD_REQUEST
            )
        
        # FLOW 1: Check if OAuthAccount exists
        oauth_account = OAuthAccount.objects.filter(
            provider=provider,
            provider_user_id=provider_user_id
        ).first()
        
        if oauth_account:
            # OAuthAccount found - user already linked
            user = oauth_account.user
            
            # Check user is active
            if not user.is_active:
                raise CustomDetailedError(
                    message="User account is inactive.",
                    error_reason='user_inactive',
                    code='user_inactive',
                    status_code=status.HTTP_401_UNAUTHORIZED
                )
            
            # Store for create() to use
            attrs['user'] = user
            attrs['oauth_user_info'] = oauth_user_info
            return attrs
        
        # FLOW 2: OAuthAccount not found, check if email exists (must be active)
        if oauth_email:
            existing_user = User.objects.filter(email=oauth_email.lower(), is_active=True).first()
            
            if existing_user:
                # Email exists - handle by provider
                
                if provider == 'google':
                    # GOOGLE: Strict email linking - ask to link to existing account
                    if existing_user.auth_provider == 'local':
                        raise CustomDetailedError(
                            message=f"This email is already linked to a local account. Please link your Google account to existing profile, or login with email/password.",
                            error_reason='email_exists_local',
                            code='email_exists_local_account',
                            status_code=status.HTTP_409_CONFLICT,
                            extra_data={
                                'email': oauth_email,
                                'provider': provider,
                                'existing_auth_provider': 'local'
                            }
                        )
                    elif existing_user.auth_provider == 'facebook':
                        raise CustomDetailedError(
                            message=f"This email is already linked to a Facebook account. Please use Facebook to login.",
                            error_reason='email_exists_facebook',
                            code='email_exists_facebook_account',
                            status_code=status.HTTP_409_CONFLICT,
                            extra_data={
                                'email': oauth_email,
                                'provider': provider,
                                'existing_auth_provider': 'facebook'
                            }
                        )
                    elif existing_user.auth_provider == 'google':
                        raise CustomDetailedError(
                            message=f"This email is already linked to a Google account. Please use Google to login.",
                            error_reason='email_exists_google',
                            code='email_exists_google_account',
                            status_code=status.HTTP_409_CONFLICT,
                            extra_data={
                                'email': oauth_email,
                                'provider': provider,
                                'existing_auth_provider': 'google'
                            }
                        )
                
                elif provider == 'facebook':
                    # FACEBOOK: Flexible - ignore email conflict, nullify email
                    # User can add their own email later in settings
                    oauth_email = None
        
        # FLOW 3: Create new user
        # Generate unique username
        from ..utilities.auth_helper import generate_unique_username
        
        generated_username = generate_unique_username(
            name=oauth_name,
            provider=provider
        )
        
        # Use oauth_email directly (already nullified if conflict)
        user_email = oauth_email.lower() if oauth_email else None
        
        # Create new user
        user = User.objects.create_user(
            email=user_email,
            username=generated_username,
            full_name=oauth_name,
            profile_photo_url=oauth_picture,
            auth_provider=provider,
            is_email_verified=(provider == 'google' and bool(oauth_email)),  # Google verifies only if we have email
            is_active=True,
            onboarding_complete=False,
            role="user"
        )
        
        # Create OAuthAccount link
        OAuthAccount.objects.create(
            user=user,
            provider=provider,
            provider_user_id=provider_user_id
        )
        
        # Async tasks (non-blocking):
        # 1. Create Appwrite shadow user
        # 2. Download and upload avatar to Appwrite
        from ..utilities.new_registeration_helper import send_verification_email_async, upload_oauth_avatar_async
        
        # Create Appwrite user (is_local=False means no email verification needed)
        send_verification_email_async(
            email=user_email,
            username=generated_username,
            verification_code=None,
            user_id=str(user.id),
            full_name=oauth_name,
            request=self.context.get('request'),
            is_local=False
        )
        
        # Upload avatar if available
        if oauth_picture:
            upload_oauth_avatar_async(user, oauth_picture, provider)
        
        # Store for create() to use
        attrs['user'] = user
        attrs['oauth_user_info'] = oauth_user_info
        attrs['is_new_user'] = True
        return attrs
    
    def create(self, validated_data):
        """
        Create session, device, and tokens using shared helper.
        Returns same structure as LoginSerializer.
        """
        user = validated_data['user']
        request = self.context.get('request')
        location = validated_data.get('location')
        is_new_user = validated_data.get('is_new_user', False)
        oauth_user_info = validated_data.get('oauth_user_info', {})
        
        # Use shared helper to create session and tokens
        result = create_session_and_tokens(user, request, location)
        
        return {
            'user': result['user'],
            'access_token': result['access_token'],
            'refresh_token': result['refresh_token'],
            'session_id': str(result['session'].id),
            'is_new_user': is_new_user,
        }


class OAuthLoginDataSerializer(serializers.Serializer):
    """Response data for OAuth login endpoint."""
    user = MeSerializer()
    access_token = serializers.CharField()
    refresh_token = serializers.CharField()
    session_id = serializers.CharField()
    is_new_user = serializers.BooleanField()


class OAuthLoginResponseSerializer(serializers.Serializer):
    """Success response for OAuth login endpoint."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = OAuthLoginDataSerializer()


class OnboardingDetailSerializer(serializers.Serializer):
    """
    Serializer for GET /accounts/auth/onboarding/ endpoint.
    Returns current user state and required field flags.
    """
    full_name = serializers.CharField(help_text="User full name")
    username = serializers.CharField(help_text="Auto-generated username")
    phone_number = serializers.CharField(allow_blank=True, help_text="User phone number")
    address = serializers.CharField(allow_blank=True, help_text="User address")
    profile_photo_url = serializers.URLField(allow_blank=True, allow_null=True, help_text="Profile photo URL")
    auth_provider = serializers.CharField(help_text="Authentication provider: 'local', 'google', or 'facebook'")
    email = serializers.EmailField(allow_blank=True, allow_null=True, help_text="User email")
    
    # Required field flags
    full_name_required = serializers.BooleanField(help_text="Is full_name required")
    phone_required = serializers.BooleanField(help_text="Is phone_number required")
    address_required = serializers.BooleanField(help_text="Is address required")
    avatar_required = serializers.BooleanField(help_text="Is avatar/profile_photo required")
    
    # Optional password flag for OAuth users with email
    can_set_password = serializers.BooleanField(help_text="Can user set password (OAuth + email)")


class OnboardingUpdateSerializer(serializers.Serializer):
    """
    Serializer for PATCH /accounts/auth/onboarding/ endpoint.
    Accepts optional updates to onboarding fields.
    All fields are optional - frontend sends only what changed.
    Marks onboarding_complete=True on successful update.
    """
    full_name = serializers.CharField(max_length=100, required=False, allow_blank=True, help_text="User full name")
    phone_number = serializers.CharField(max_length=15, required=False, allow_blank=True, help_text="User phone number")
    address = serializers.CharField(max_length=255, required=False, allow_blank=True, help_text="User address")
    avatar = serializers.FileField(required=False, help_text="Profile photo file (max 5MB)")
    password = serializers.CharField(write_only=True, required=False, allow_blank=True, help_text="Password for local auth (only valid for OAuth users with email)")
    
    def validate_avatar(self, value):
        """Validate avatar file size."""
        if value and value.size > 5 * 1024 * 1024:
            raise serializers.ValidationError('File too large. Size should not exceed 5 MiB.')
        return value
    
    def validate(self, attrs):
        """Validate password field usage."""
        password = attrs.get('password')
        request = self.context.get('request')
        user = request.user if request else None
        
        if password:
            # Password can only be set by OAuth users with email
            if not user or user.auth_provider == 'local':
                raise serializers.ValidationError(
                    {'password': 'Password can only be set for OAuth users with email.'}
                )
            if not user.email:
                raise serializers.ValidationError(
                    {'password': 'User must have email to set password.'}
                )
            
            # Validate password strength
            from django.contrib.auth.password_validation import validate_password
            from django.core.exceptions import ValidationError
            try:
                validate_password(password)
            except ValidationError as e:
                raise serializers.ValidationError({'password': e.messages})
        
        return attrs
    
    def create(self, validated_data):
        """Update user fields and mark onboarding as complete."""
        import threading
        from ..utilities.appwrite_helpers import upload_image_to_appwrite, delete_image_from_appwrite
        from ..utilities.new_registeration_helper import send_onboarding_complete_email_async
        
        request = self.context.get('request')
        user = request.user
        
        # Extract fields
        full_name = validated_data.get('full_name')
        phone_number = validated_data.get('phone_number')
        address = validated_data.get('address')
        avatar = validated_data.get('avatar')
        password = validated_data.get('password')
        
        # Update fields if provided
        update_fields = []
        
        if full_name is not None:
            user.full_name = full_name
            update_fields.append('full_name')
        
        if phone_number is not None:
            user.phone_number = phone_number
            update_fields.append('phone_number')
        
        if address is not None:
            user.address = address
            update_fields.append('address')
        
        # Create threading event for upload completion synchronization
        upload_complete_event = threading.Event()
        
        # Handle avatar upload asynchronously
        if avatar:
            old_photo_url = user.profile_photo_url
            
            def upload_and_cleanup():
                """Background thread: upload new avatar and cleanup old one."""
                try:
                    new_photo_url = upload_image_to_appwrite(avatar)
                    # Update user with new photo URL
                    User.objects.filter(id=user.id).update(profile_photo_url=new_photo_url)
                    
                    # Cleanup old image if exists
                    if old_photo_url:
                        delete_image_from_appwrite(old_photo_url)
                except Exception as e:
                    # Log error but don't block response
                    import logging
                    logger = logging.getLogger(__name__)
                    logger.error(f"Onboarding avatar upload failed for user {user.id}: {str(e)}")
                finally:
                    # Signal: upload complete (whether success or fail)
                    upload_complete_event.set()
            
            # Spawn background thread (non-blocking)
            thread = threading.Thread(target=upload_and_cleanup, daemon=True)
            thread.start()
            # Don't add to update_fields yet - will be updated by thread
        else:
            # No avatar upload, mark event as complete immediately
            upload_complete_event.set()
        
        # Handle password for OAuth users
        if password:
            user.set_password(password)
            update_fields.append('password')
        
        # Mark onboarding as complete
        user.onboarding_complete = True
        user.onboarding_complete_at = timezone.now()
        update_fields.extend(['onboarding_complete', 'onboarding_complete_at'])
        
        # Save only updated fields
        if update_fields:
            user.save(update_fields=update_fields)
        
        # Send onboarding complete email asynchronously (waits for upload if needed)
        if user.email:
            send_onboarding_complete_email_async(user, request, upload_complete_event)
        
        return {
            'user': user,
            'onboarding_complete': True
        }


class OnboardingDataSerializer(serializers.Serializer):
    """Response data for onboarding endpoints."""
    user = MeSerializer()
    onboarding_complete = serializers.BooleanField()


class OnboardingResponseSerializer(serializers.Serializer):
    """Success response for onboarding endpoints."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = OnboardingDataSerializer()


class ProfileUpdateSerializer(serializers.Serializer):
    """
    Serializer for updating user profile.
    """
    full_name = serializers.CharField(max_length=100, required=False, allow_blank=True)
    phone_number = serializers.CharField(max_length=15, required=False, allow_blank=True)
    address = serializers.CharField(max_length=255, required=False, allow_blank=True)
    
    def create(self, validated_data):
        request = self.context.get('request')
        user = request.user
        
        full_name = validated_data.get('full_name')
        phone_number = validated_data.get('phone_number')
        address = validated_data.get('address')
        
        update_fields = []
        if full_name is not None:
            user.full_name = full_name
            update_fields.append('full_name')
        
        if phone_number is not None:
            user.phone_number = phone_number
            update_fields.append('phone_number')
            
        if address is not None:
            user.address = address
            update_fields.append('address')
            
        if update_fields:
            user.save(update_fields=update_fields)
            
        return user


class ChangePasswordSerializer(serializers.Serializer):
    """Serializer for changing password (requires old password)."""
    old_password = serializers.CharField(required=True)
    new_password = serializers.CharField(required=True)
    
    def validate_old_password(self, value):
        user = self.context['request'].user
        if not user.check_password(value):
            raise serializers.ValidationError("Current password is not correct.")
        return value
        
    def validate_new_password(self, value):
        from django.contrib.auth.password_validation import validate_password
        from django.core.exceptions import ValidationError
        try:
            validate_password(value)
        except ValidationError as e:
            raise serializers.ValidationError(e.messages)
        return value


class SetPasswordSerializer(serializers.Serializer):
    """Serializer for setting password for the first time (OAuth users)."""
    new_password = serializers.CharField(required=True)
    
    def validate_new_password(self, value):
        from django.contrib.auth.password_validation import validate_password
        from django.core.exceptions import ValidationError
        try:
            validate_password(value)
        except ValidationError as e:
            raise serializers.ValidationError(e.messages)
        return value