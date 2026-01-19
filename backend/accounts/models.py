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
    username = models.CharField(max_length=100, unique=True, null=True, blank=True, help_text="Optional username for login. Can be set by user or auto-generated from email (for local) or OAuth provider (for Google/Facebook)")
    address = models.CharField(max_length=255, blank=True, null=True)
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
    onboarding_complete = models.BooleanField(default=False, help_text="When oauth is used, user might not have uploaded everything we need like avatar. So, use this field..")
    onboarding_complete_at = models.DateTimeField(null=True, blank=True)
    
    class Meta:
        db_table = 'users'
        indexes = [
            models.Index(fields=['email']),
            models.Index(fields=['username']),
            models.Index(fields=['phone_number']),
            models.Index(fields=['role']),
        ]
    
    def __str__(self):
        return f"{self.email} ({self.get_role_display()})"
    
    def is_owner(self):
        return self.role == 'owner'
    
    def is_customer(self):
        return self.role == 'user'
    
    def is_onboarding_required(self):
        """Check if user needs to complete onboarding (profile setup)."""
        return not self.onboarding_complete
    
    def requires_email_verification(self):
        """Check if user needs to verify email before proceeding with any functions of system"""
        return self.auth_provider == 'local' and not self.is_email_verified


class Device(models.Model):
    """
    Track user devices for multi-device support and notifications.
    Device fingerprinting: MD5 hash of browser|OS|device_type for device recognition.
    """
    
    DEVICE_TYPE_CHOICES = [
        ('mobile', 'Mobile'),
        ('tablet', 'Tablet'),
        ('desktop', 'Desktop'),
        ('unknown', 'Unknown')
    ]
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='devices')
    device_name = models.CharField(max_length=100, null=True, blank=True, help_text="Actual name of the device that user might want to put.. Not related to the technical name of exact device")
    device_type = models.CharField(max_length=20, choices=DEVICE_TYPE_CHOICES)
    device_browser= models.CharField(max_length=100, null=True, blank=True)
    device_os = models.CharField(max_length=100, null=True, blank=True)
    device_fingerprint = models.CharField(max_length=32, unique=False, help_text="MD5 hash of browser|OS|device_type")
    user_agent = models.TextField(blank=True, null=True)
    fcm_token = models.CharField(max_length=255, blank=True, null=True)
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    is_active = models.BooleanField(default=True)
    is_trusted = models.BooleanField(default=False)
    trusted_at = models.DateTimeField(auto_now_add=False, null=True, blank=True)
    last_seen_at = models.DateTimeField(auto_now=True)
    created_at = models.DateTimeField(auto_now_add=True)
    is_deleted = models.BooleanField(default=False)
    
    
    class Meta:
        db_table = 'devices'
        indexes = [
            models.Index(fields=['user', 'is_active']),
            models.Index(fields=['device_fingerprint']),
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


class Session(models.Model):
    """
    Track active login sessions with refresh token management.
    Each session is tied to a device and tracks JWT refresh token lifecycle.
    """
    
    STATUS_CHOICES = [
        ('active', 'Active'),
        ('expired', 'Expired'),
        ('revoked', 'Revoked'),
    ]
    
    REVOKE_REASON_CHOICES = [
        ('user_logout', 'User Logout'),
        ('user_logout_all', 'User Logout All'),
        ('token_expired', 'Token Expired'),
        ('admin_revoke', 'Admin Revoke'),
        ('security_issue', 'Security Issue'),
    ]
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='sessions')
    device = models.ForeignKey(Device, on_delete=models.SET_NULL, null=True, blank=True, related_name='sessions')
    refresh_token_hash = models.CharField(max_length=255, unique=True, help_text="SHA256 hash of refresh token")
    refresh_token_expires_at = models.DateTimeField()
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='active')
    revoke_reason = models.CharField(max_length=30, choices=REVOKE_REASON_CHOICES, null=True, blank=True)
    location = models.JSONField(null=True, blank=True, help_text="Location data: city, country, latitude, longitude, etc.")
    status_changed_at = models.DateTimeField(null=True, blank=True)
    last_activity = models.DateTimeField(auto_now=True)
    created_at = models.DateTimeField(auto_now_add=True)
    
    class Meta:
        db_table = 'sessions'
        indexes = [
            models.Index(fields=['user', 'status']),
            models.Index(fields=['refresh_token_hash']),
            models.Index(fields=['device', 'status']),
        ]
    
    def __str__(self):
        return f"{self.user.email} - Session ({self.status})"
    
    def is_active(self):
        return self.status == 'active' and self.refresh_token_expires_at > timezone.now()
    
    def is_expired(self):
        return self.status == 'expired' or self.refresh_token_expires_at <= timezone.now()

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
