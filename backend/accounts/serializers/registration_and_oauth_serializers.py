"""
Registration and OAuth serializers for user account creation and authentication.

Handles:
- Local user registration with email verification
- OAuth registration (Google, Facebook)
- Account linking and management
"""

import secrets
from datetime import timedelta
from django.utils import timezone
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from rest_framework import serializers

from ..models import User, VerificationCode
from ..utilities.new_registeration_helper import send_verification_email_async
from .core_auth_serializers import MeSerializer


class RegisterSerializer(serializers.Serializer):
    """
    User registration serializer for local authentication.
    
    Handles:
    - Email/username validation and uniqueness checks
    - Password validation against Django's password validators
    - User account creation with local auth provider
    - Email verification code generation
    - Async email sending (doesn't block response)
    
    Response includes user data and indicates email verification is required.
    """
    
    email = serializers.EmailField(required=True, help_text="User email address (must be unique)")
    username = serializers.CharField(max_length=100, required=True, help_text="Username (must be unique)")
    password = serializers.CharField(
        write_only=True,
        required=True,
        min_length=8,
        help_text="Password (minimum 8 characters)"
    )
    password_confirm = serializers.CharField(
        write_only=True,
        required=True,
        help_text="Password confirmation (must match password)"
    )
    full_name = serializers.CharField(max_length=100, required=True, help_text="Full name of the user")
    phone_number = serializers.CharField(
        max_length=15,
        required=False,
        allow_blank=True,
        help_text="Phone number (optional)"
    )
    address = serializers.CharField(max_length=100, required=False, allow_blank=True, help_text="Full address of the user")

    
    def validate_email(self, value):
        """Validate email is unique."""
        email_lower = value.lower().strip()
        
        if User.objects.filter(email=email_lower).exists():
            raise serializers.ValidationError(
                "This email is already registered. Please login or use a different email."
            )
        
        return email_lower
    
    def validate_username(self, value):
        """Validate username is unique."""
        username_stripped = value.strip()
        
        if User.objects.filter(username=username_stripped).exists():
            raise serializers.ValidationError(
                "This username is already taken. Please choose a different username."
            )
        
        return username_stripped
    
    def validate_password(self, value):
        """Validate password against Django's password validators."""
        try:
            validate_password(value)
        except ValidationError as e:
            raise serializers.ValidationError(e.messages)
        
        return value
    
    def validate(self, attrs):
        """Validate passwords match and other cross-field validation."""
        password = attrs.get('password')
        password_confirm = attrs.get('password_confirm')
        
        if password != password_confirm:
            raise serializers.ValidationError(
                {'password_confirm': 'Passwords do not match.'}
            )
        
        return attrs
    
    def create(self, validated_data):
        """
        Create new user account with email verification required.
        
        Process:
        1. Create user with is_email_verified=False
        2. Generate verification code
        3. Send verification email async (doesn't block response)
        4. Return user data with requires_email_verification=True
        """
        email = validated_data['email']
        username = validated_data['username']
        password = validated_data['password']
        full_name = validated_data['full_name']
        phone_number = validated_data.get('phone_number', '')
        address = validated_data.get('address', '')
        
        # Create user with local auth provider
        user = User.objects.create_user(
            email=email,
            username=username,
            password=password,
            full_name=full_name,
            phone_number=phone_number,
            address=address,
            auth_provider='local',
            is_email_verified=False,
            onboarding_complete=False
        )
        
        # Generate email verification code
        verification_token = secrets.token_urlsafe(32)
        verification_code_str = secrets.randbelow(999999)
        
        verification_code = VerificationCode.objects.create(
            user=user,
            email=email,
            code_type='email_verification',
            token=verification_token,
            code=f"{verification_code_str:06d}",  # Format as 6-digit code
            expires_at=timezone.now() + timedelta(hours=6)  # 6 hours expiry
        )
        
        # Send verification email async (non-blocking)
        # Also creates Appwrite shadow user in same background thread
        send_verification_email_async(
            email=email,
            username=username,
            verification_code=verification_code,
            user_id=str(user.id),
            full_name=full_name,
            request = self.context.get('request')
        )
        
        return {
            'user': user,
            'verification_code': verification_code,
            'requires_email_verification': True
        }


class RegisterResponseDataSerializer(serializers.Serializer):
    """Response data serializer for registration endpoint."""
    user = MeSerializer()
    requires_email_verification = serializers.BooleanField()


class RegisterResponseSerializer(serializers.Serializer):
    """Success response for registration endpoint."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = RegisterResponseDataSerializer()


class ValidateEmailSerializer(serializers.Serializer):
    """
    Validate email availability during registration.
    
    Reuses RegisterSerializer's email validation logic.
    Returns availability status and message.
    """
    
    email = serializers.EmailField(required=True, help_text="Email address to validate")
    
    def validate_email(self, value):
        """Validate email is unique."""
        email_lower = value.lower().strip()
        
        if User.objects.filter(email=email_lower).exists():
            raise serializers.ValidationError(
                "This email is already registered. Please login or use a different email."
            )
        
        return email_lower


class ValidateUsernameSerializer(serializers.Serializer):
    """
    Validate username availability during registration.
    
    Reuses RegisterSerializer's username validation logic.
    Returns availability status and message.
    """
    
    username = serializers.CharField(max_length=100, required=True, help_text="Username to validate")
    
    def validate_username(self, value):
        """Validate username is unique."""
        username_stripped = value.strip()
        
        if User.objects.filter(username=username_stripped).exists():
            raise serializers.ValidationError(
                "This username is already taken. Please choose a different username."
            )
        
        return username_stripped
