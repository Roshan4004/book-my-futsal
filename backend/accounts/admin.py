from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import User, Device, VerificationCode, Session, OAuthAccount

@admin.register(User)
class CustomUserAdmin(UserAdmin):
    fieldsets = UserAdmin.fieldsets + (
        ('Custom Fields', {'fields': ('phone_number', 'full_name', 'role', 'auth_provider', 'oauth_provider_id', 'is_email_verified', 'profile_photo_url', 'onboarding_complete', 'onboarding_complete_at')}),
    )
    list_display = ['email', 'full_name', 'role', 'is_active', 'is_staff']
    search_fields = ['email', 'full_name', 'phone_number']

@admin.register(Device)
class DeviceAdmin(admin.ModelAdmin):
    list_display = ['user', 'device_name', 'device_type', 'is_active', 'created_at']
    list_filter = ['device_type', 'is_active', 'is_trusted']
    search_fields = ['user__email', 'device_name']
    readonly_fields = ['device_fingerprint', 'created_at']

@admin.register(Session)
class SessionAdmin(admin.ModelAdmin):
    list_display = ['user', 'status', 'refresh_token_expires_at', 'last_activity', 'created_at']
    list_filter = ['status', 'created_at']
    search_fields = ['user__email']
    readonly_fields = ['id', 'created_at', 'status_changed_at']

admin.site.register(VerificationCode)
admin.site.register(OAuthAccount)