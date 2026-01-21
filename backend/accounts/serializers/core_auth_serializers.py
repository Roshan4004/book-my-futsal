import hashlib
import secrets
import requests
import threading
from datetime import timedelta
from django.utils import timezone
from rest_framework import serializers
from drf_spectacular.utils import extend_schema_field
from drf_spectacular.types import OpenApiTypes
from rest_framework_simplejwt.tokens import RefreshToken
from rest_framework import status

from ..models import User, Device, Session, VerificationCode
from ..utils import parse_device_from_user_agent, extract_client_ip
from ..authentication import CustomAuthenticationFailed
from ..exceptions import CustomDetailedError
from core.settings import DEBUG


class MeSerializer(serializers.ModelSerializer):
    """Serializer for current user profile data."""
    is_onboarding_required = serializers.SerializerMethodField(help_text="True if user needs to complete profile setup")
    requires_email_verification = serializers.SerializerMethodField(help_text="True if user is from local auth and email is not verified")
    
    class Meta:
        model = User
        fields = [
            'id', 'email', 'username', 'full_name', 'phone_number', 'role', 
            'profile_photo_url', 'is_email_verified', 'auth_provider',
            'is_onboarding_required', 'requires_email_verification', 'created_at'
        ]
        read_only_fields = fields
    
    @extend_schema_field(OpenApiTypes.BOOL)
    def get_is_onboarding_required(self, obj) -> bool:
        return bool(obj.is_onboarding_required())
    
    @extend_schema_field(OpenApiTypes.BOOL)
    def get_requires_email_verification(self, obj) -> bool:
        """Check if user needs email verification (local auth + not verified)."""
        return obj.auth_provider == 'local' and not obj.is_email_verified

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
        
        # Try to find user by email or username
        user = None
        try:
            if email:
                user = User.objects.get(email=email.lower())
            elif username:
                user = User.objects.get(username=username)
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
        Create session, device, and generate tokens.
        This follows the auth doc pattern:
        1. Extract device info from User-Agent
        2. Extract IP from headers
        3. Create device with fingerprint
        4. Generate refresh token and hash it
        5. Create session
        6. Generate JWT tokens with session_id
        7. Fetch location (from input or geo API async)
        """
        user = validated_data['user']
        request = self.context.get('request')
        location = validated_data.get('location')
        
        # Extract User-Agent
        user_agent = request.META.get('HTTP_USER_AGENT', '')
        
        # Parse device info from User-Agent
        device_info = parse_device_from_user_agent(user_agent)
        device_type = device_info.get('device_type', 'unknown')
        device_os = device_info.get('device_os', 'unknown')
        device_browser = device_info.get('device_browser', 'unknown')
        
        # Extract IP address
        ip_address = extract_client_ip(request)
        
        # Create device fingerprint: MD5 hash of browser|OS|device_type
        fingerprint_string = f"{device_browser}|{device_os}|{device_type}"
        device_fingerprint = hashlib.md5(fingerprint_string.encode()).hexdigest()
        
        # Get or create device
        device, _ = Device.objects.get_or_create(
            device_fingerprint=device_fingerprint,
            user=user,
            is_deleted=False,
            defaults={
                'device_os': f"{device_os}",
                'device_browser': f"{device_browser}",
                'device_type': device_type,
                'user_agent': user_agent,
                'ip_address': ip_address,
                'is_active': True
            }
        )
        
        # Generate refresh token: random 32-byte string, Base64 encoded
        refresh_token_plain = secrets.token_urlsafe(32)
        refresh_token_hash = hashlib.sha256(refresh_token_plain.encode()).hexdigest()
        
        # Create session with hashed refresh token and location
        session = Session.objects.create(
            user=user,
            device=device,
            refresh_token_hash=refresh_token_hash,
            refresh_token_expires_at=timezone.now() + timedelta(days=7),
            status='active',
            location=location  # Save provided location
        )
        
        # If location not provided, fetch it async in background
        if not location:
            thread = threading.Thread(
                target=self._fetch_and_update_location,
                args=(session, ip_address),
                daemon=True
            )
            thread.start()
        
        # Generate JWT access token (5 min TTL) with session_id embedded
        refresh_jwt = RefreshToken.for_user(user)
        refresh_jwt['session_id'] = str(session.id)
        access_token = str(refresh_jwt.access_token)
        
        return {
            'user': user,
            'session': session,
            'device': device,
            'access_token': access_token,
            'refresh_token': refresh_token_plain,  # Send plain token to client only
            'device_info': device_info,
            'location': location,
        }
    
    @staticmethod
    def _fetch_and_update_location(session, ip_address):
        """
        Fetch location from geo IP API in background and update session.
        Uses https://ip-api.com/.
        """

        if DEBUG != True:
            try:
                response = requests.get(
                    f'http://ip-api.com/json/{ip_address}',
                    timeout=5
                )
                
                if response.status_code == 200:
                    data = response.json()
                    location = {
                        'city': data.get('city', 'Unknown'),
                        'country': data.get('country', 'Unknown'),
                        'country_code': data.get('countryCode', 'Unknown'),
                        'latitude': data.get('lat'),
                        'longitude': data.get('lon'),
                        'timezone': data.get('timezone'),
                        'isp': data.get('org'),
                    }
                    
                    # Update session with fetched location
                    session.location = location
                    session.save(update_fields=['location'])
            except Exception as e:
                # Silently fail - location is optional
                pass
        else:
            # Because in localhost, ip is 127.0.0.1 and obviously would give us no location. So, rather populate session's location field using following data

            location = {
                "isp": "Cloudflare WARP",
                "city": "Kathmandu",
                "country": "Nepal",
                "latitude": 27.7108,
                "timezone": "Asia/Kathmandu",
                "longitude": 85.3251,
                "country_code": "NP"
                }
            
            # Update session with fetched location
            session.location = location
            session.save(update_fields=['location'])


class TokensSerializer(serializers.Serializer):
    access = serializers.CharField()
    refresh = serializers.CharField()
    expires_in = serializers.IntegerField()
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
        
        # Rotate token in session
        session.refresh_token_hash = new_refresh_hash
        session.refresh_token_expires_at = timezone.now() + timedelta(days=7)
        session.last_activity = timezone.now()
        session.save(update_fields=['refresh_token_hash', 'refresh_token_expires_at', 'last_activity'])
        
        # Generate new access token with session_id
        refresh_jwt = RefreshToken.for_user(user)
        refresh_jwt['session_id'] = str(session.id)
        access_token = str(refresh_jwt.access_token)
        
        # Get expires_in from settings
        try:
            expires_in = int(settings.SIMPLE_JWT['ACCESS_TOKEN_LIFETIME'].total_seconds())
        except (AttributeError, KeyError, TypeError):
            expires_in = 300  # fallback: 5 minutes
        
        return {
            'tokens': {
                'access': access_token,
                'refresh': new_refresh_plain,
                'expires_in': expires_in,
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
