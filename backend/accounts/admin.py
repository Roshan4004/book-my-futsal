from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import User, Device, VerificationCode, Permission

@admin.register(User)
class CustomUserAdmin(UserAdmin):
    fieldsets = UserAdmin.fieldsets + (
        ('Custom Fields', {'fields': ('phone_number', 'full_name', 'role', 'auth_provider', 'oauth_provider_id', 'is_email_verified')}),
    )
    list_display = ['email', 'full_name', 'role', 'is_active', 'is_staff']
    search_fields = ['email', 'full_name', 'phone_number']

admin.site.register(Device)
admin.site.register(VerificationCode)
admin.site.register(Permission)