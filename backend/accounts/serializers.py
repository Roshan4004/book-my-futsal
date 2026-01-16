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

from .models import User, Device, Session
from .utils import parse_device_from_user_agent, extract_client_ip
from core.settings import DEBUG


class MeSerializer(serializers.ModelSerializer):
    """Serializer for current user profile data."""
    is_onboarding_required = serializers.SerializerMethodField(help_text="True if user needs to complete profile setup")
    
    class Meta:
        model = User
        fields = [
            'id', 'email', 'full_name', 'phone_number', 'role', 
            'profile_photo_url', 'is_email_verified', 'auth_provider',
            'is_onboarding_required', 'created_at'
        ]
        read_only_fields = fields
    
    @extend_schema_field(OpenApiTypes.BOOL)
    def get_is_onboarding_required(self, obj) -> bool:
        return bool(obj.is_onboarding_required())


class LoginSerializer(serializers.Serializer):
    """
    Login serializer that handles:
    - Email/password validation
    - Device info extraction from User-Agent
    - IP address extraction
    - Device fingerprinting
    - Session creation with hashed refresh token
    - JWT token generation
    
    Response includes user data, access/refresh tokens, and session_id
    """
    
    email = serializers.EmailField(required=True, help_text="User email address")
    password = serializers.CharField(write_only=True, required=True, help_text="User password")
    location = serializers.JSONField(required=False, allow_null=True, help_text="Optional location: {city, country, country_code, latitude, longitude}. If not provided, will be auto-fetched from IP.")
    
    def validate(self, attrs):
        """Validate email and password."""
        email = attrs.get('email', '').lower()
        password = attrs.get('password')
        
        # Check if user exists
        try:
            user = User.objects.get(email=email)
        except User.DoesNotExist:
            raise serializers.ValidationError({
                'email': 'Invalid email or password'
            })
        
        # Check password
        if not user.check_password(password):
            raise serializers.ValidationError({
                'password': 'Invalid email or password'
            })
        
        # Check if user is active
        if not user.is_active:
            raise serializers.ValidationError({
                'email': 'User account is inactive'
            })
        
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
