import uuid
from django.db import models
from django.contrib.auth.models import AbstractUser, Group, Permission
from django.core.validators import MinValueValidator, MaxValueValidator
from django.utils import timezone


class User(AbstractUser):
    """
    Custom User model extending AbstractUser.
    Supports two roles: USER (customer/player) and OWNER (futsal owner).
    """
    
    ROLE_CHOICES = [
        ('user', 'Customer (Player)'),
        ('owner', 'Futsal Owner'),
    ]
    
    AUTH_PROVIDER_CHOICES = [
        ('local', 'Local'),
        ('google', 'Google'),
        ('facebook', 'Facebook'),
    ]
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    email = models.EmailField(unique=True)
    phone_number = models.CharField(max_length=15, blank=True, null=True)
    full_name = models.CharField(max_length=100, blank=True)
    profile_photo_url = models.URLField(blank=True, null=True)
    role = models.CharField(max_length=10, choices=ROLE_CHOICES, default='user')
    auth_provider = models.CharField(max_length=20, choices=AUTH_PROVIDER_CHOICES, default='local')
    oauth_provider_id = models.CharField(max_length=100, blank=True, null=True)
    is_email_verified = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    # Override ManyToMany fields to avoid reverse accessor clashes
    groups = models.ManyToManyField(Group, blank=True, related_name='accounts_user_groups')
    user_permissions = models.ManyToManyField(Permission, blank=True, related_name='accounts_user_permissions')
    
    class Meta:
        db_table = 'users'
        indexes = [
            models.Index(fields=['email']),
            models.Index(fields=['phone_number']),
            models.Index(fields=['role']),
        ]
    
    def __str__(self):
        return f"{self.email} ({self.get_role_display()})"
    
    def is_owner(self):
        return self.role == 'owner'
    
    def is_customer(self):
        return self.role == 'user'


class Device(models.Model):
    """
    Track user devices for multi-device support and notifications.
    """
    
    DEVICE_TYPE_CHOICES = [
        ('mobile', 'Mobile'),
        ('tablet', 'Tablet'),
        ('desktop', 'Desktop'),
        ('unknown', 'Unknown')
    ]
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='devices')
    device_name = models.CharField(max_length=100, null=True, blank=True)
    device_type = models.CharField(max_length=20, choices=DEVICE_TYPE_CHOICES)
    fcm_token = models.CharField(max_length=255, blank=True, null=True)
    is_active = models.BooleanField(default=True)
    is_trusted = models.BooleanField(default=False)
    last_synced = models.DateTimeField(auto_now=True)
    created_at = models.DateTimeField(auto_now_add=True)
    
    class Meta:
        db_table = 'devices'
        indexes = [
            models.Index(fields=['user', 'is_active']),
        ]
    
    def __str__(self):
        return f"{self.user.email} - {self.device_name}"


class VerificationCode(models.Model):
    """
    Handle email verification, password reset, and OAuth email linking.
    """
    
    CODE_TYPE_CHOICES = [
        ('email_verification', 'Email Verification'),
        ('password_reset', 'Password Reset'),
        ('oauth_email_link', 'OAuth Email Link'),
    ]
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, null=True, blank=True, related_name='verification_codes')
    email = models.EmailField()
    code_type = models.CharField(max_length=30, choices=CODE_TYPE_CHOICES)
    token = models.CharField(max_length=255, unique=True)
    code = models.CharField(max_length=10, blank=True, null=True)
    expires_at = models.DateTimeField()
    used_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    
    class Meta:
        db_table = 'verification_codes'
        indexes = [
            models.Index(fields=['email', 'code_type']),
            models.Index(fields=['token']),
        ]
    
    def __str__(self):
        return f"{self.email} - {self.code_type}"
    
    def is_expired(self):
        return timezone.now() > self.expires_at
    
    def is_used(self):
        return self.used_at is not None


class LoginSession(models.Model):
    """
    Track active login sessions per device.
    """
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='login_sessions')
    device_info = models.CharField(max_length=255)
    ip_address = models.GenericIPAddressField()
    last_active = models.DateTimeField(auto_now=True)
    created_at = models.DateTimeField(auto_now_add=True)
    
    class Meta:
        db_table = 'login_sessions'
        indexes = [
            models.Index(fields=['user', 'last_active']),
        ]
    
    def __str__(self):
        return f"{self.user.email} - {self.device_info}"


class JWTToken(models.Model):
    """
    Manage JWT tokens with revocation support.
    """
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='jwt_tokens')
    token_hash = models.CharField(max_length=255, unique=True)
    expires_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)
    revoked_at = models.DateTimeField(null=True, blank=True)
    
    class Meta:
        db_table = 'jwt_tokens'
        indexes = [
            models.Index(fields=['user', 'revoked_at']),
            models.Index(fields=['token_hash']),
        ]
    
    def __str__(self):
        return f"{self.user.email} - JWT"
    
    def is_revoked(self):
        return self.revoked_at is not None
    
    def is_expired(self):
        return timezone.now() > self.expires_at


class OAuthAccount(models.Model):
    """
    Link OAuth providers (Google, Facebook) to user accounts.
    """
    
    PROVIDER_CHOICES = [
        ('google', 'Google'),
        ('facebook', 'Facebook'),
    ]
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='oauth_accounts')
    provider = models.CharField(max_length=20, choices=PROVIDER_CHOICES)
    provider_user_id = models.CharField(max_length=100)
    access_token = models.TextField(null=True, blank=True)
    refresh_token = models.TextField(null=True, blank=True)
    token_expires_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        db_table = 'oauth_accounts'
        unique_together = ('provider', 'provider_user_id')
        indexes = [
            models.Index(fields=['user', 'provider']),
        ]
    
    def __str__(self):
        return f"{self.user.email} - {self.provider}"
