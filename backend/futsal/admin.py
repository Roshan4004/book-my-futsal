from django.contrib import admin
from django.urls import path
from django.shortcuts import render, redirect, get_object_or_404
from django.utils import timezone
from django.contrib import messages
from django.db import transaction

from .models import OwnerApplication, Futsal, FutsalImage, WeeklySchedule
from .utilities.email_helpers import send_application_email_async


# ─────────────────────────────────────────────────────────
# Custom Admin View: Owner Application Review
# ─────────────────────────────────────────────────────────

class OwnerApplicationReviewAdmin(admin.ModelAdmin):
    """
    Custom admin for OwnerApplication with a dedicated review page.
    
    The review page at /admin/futsal/ownerapplication/review/ uses a standalone
    template (no Django admin sidebar/chrome). Auth is still handled by 
    admin_view() — requires is_staff + is_superuser.
    """
    
    list_display = ['user_email', 'futsal_name', 'phone_number', 'contact_email', 'status', 'created_at', 'reviewed_at']
    list_filter = ['status', 'created_at']
    search_fields = ['user__email', 'user__full_name', 'futsal_name', 'phone_number', 'contact_email']
    readonly_fields = ['id', 'user', 'created_at', 'updated_at', 'reviewed_by', 'reviewed_at']
    ordering = ['-created_at']
    
    def user_email(self, obj):
        return obj.user.email
    user_email.short_description = 'Applicant Email'
    user_email.admin_order_field = 'user__email'
    
    def get_urls(self):
        """Add custom URL for the review page."""
        custom_urls = [
            path(
                'review/',
                self.admin_site.admin_view(self.review_applications_view),
                name='futsal_ownerapplication_review',
            ),
            path(
                'review/<uuid:application_id>/approve/',
                self.admin_site.admin_view(self.approve_application_view),
                name='futsal_ownerapplication_approve',
            ),
            path(
                'review/<uuid:application_id>/reject/',
                self.admin_site.admin_view(self.reject_application_view),
                name='futsal_ownerapplication_reject',
            ),
        ]
        return custom_urls + super().get_urls()
    
    def review_applications_view(self, request):
        """
        Custom review page — standalone template, no Django admin sidebar.
        Shows pending, approved, and rejected applications in a clean tabbed layout.
        Accessible at /admin/futsal/ownerapplication/review/
        """
        pending = OwnerApplication.objects.filter(status='pending').select_related('user').order_by('-created_at')
        approved = OwnerApplication.objects.filter(status='approved').select_related('user', 'reviewed_by').order_by('-reviewed_at')
        rejected = OwnerApplication.objects.filter(status='rejected').select_related('user', 'reviewed_by').order_by('-reviewed_at')
        
        context = {
            'title': 'Owner Application Review',
            'pending_applications': pending,
            'approved_applications': approved,
            'rejected_applications': rejected,
            'pending_count': pending.count(),
            'approved_count': approved.count(),
            'rejected_count': rejected.count(),
            'admin_user': request.user,
        }
        return render(request, 'futsal/admin_application_review.html', context)
    
    @transaction.atomic
    def approve_application_view(self, request, application_id):
        """
        Approve an owner application:
        1. Set application status → approved
        2. Change user role → owner
        3. Create Futsal record in draft state (with contact_email from application)
        4. Send approval email to the owner (async)
        """
        if request.method != 'POST':
            messages.error(request, 'Invalid request method.')
            return redirect('admin:futsal_ownerapplication_review')
        
        application = get_object_or_404(OwnerApplication, id=application_id)
        
        if application.status != 'pending':
            messages.warning(request, f'Application already {application.get_status_display().lower()}.')
            return redirect('admin:futsal_ownerapplication_review')
        
        admin_notes = request.POST.get('admin_notes', '').strip()
        
        # 1. Update application
        application.status = 'approved'
        application.admin_notes = admin_notes
        application.reviewed_by = request.user
        application.reviewed_at = timezone.now()
        application.save()
        
        # 2. Change user role to owner
        user = application.user
        user.role = 'owner'
        user.save(update_fields=['role'])
        
        # 3. Create Futsal in draft state with data from application
        futsal = Futsal.objects.create(
            owner=user,
            name=application.futsal_name,
            contact_phone=application.phone_number,
            contact_email=application.contact_email,
            location=application.address,
            publish_status='draft',
        )
        
        # 4. Send approval email to the owner (async, non-blocking)
        send_application_email_async(application, 'approve', futsal=futsal, request=request)
        
        messages.success(
            request,
            f'✅ Application approved! {user.email} is now an owner. '
            f'Futsal "{futsal.name}" created in draft state. Approval email sent.'
        )
        return redirect('admin:futsal_ownerapplication_review')
    
    def reject_application_view(self, request, application_id):
        """
        Reject an owner application. User stays as role='user'.
        """
        if request.method != 'POST':
            messages.error(request, 'Invalid request method.')
            return redirect('admin:futsal_ownerapplication_review')
        
        application = get_object_or_404(OwnerApplication, id=application_id)
        
        if application.status != 'pending':
            messages.warning(request, f'Application already {application.get_status_display().lower()}.')
            return redirect('admin:futsal_ownerapplication_review')
        
        admin_notes = request.POST.get('admin_notes', '').strip()
        
        application.status = 'rejected'
        application.admin_notes = admin_notes
        application.reviewed_by = request.user
        application.reviewed_at = timezone.now()
        application.save()
        
        # Send rejection email to the applicant (async, non-blocking)
        send_application_email_async(application, 'reject', request=request)
        
        messages.success(
            request,
            f'❌ Application from {application.user.email} has been rejected. Rejection email sent.'
        )
        return redirect('admin:futsal_ownerapplication_review')


# ─────────────────────────────────────────────────────────
# Standard Admin Registrations
# ─────────────────────────────────────────────────────────

@admin.register(Futsal)
class FutsalAdmin(admin.ModelAdmin):
    list_display = ['name', 'owner_email', 'publish_status', 'is_onboarding_complete', 'price_per_hour', 'created_at']
    list_filter = ['publish_status', 'is_onboarding_complete']
    search_fields = ['name', 'owner__email', 'location']
    readonly_fields = ['id', 'created_at', 'updated_at']
    
    def owner_email(self, obj):
        return obj.owner.email
    owner_email.short_description = 'Owner'
    owner_email.admin_order_field = 'owner__email'


@admin.register(FutsalImage)
class FutsalImageAdmin(admin.ModelAdmin):
    list_display = ['futsal_name', 'appwrite_file_id', 'display_order', 'uploaded_at']
    list_filter = ['futsal__name']
    readonly_fields = ['id', 'uploaded_at']
    
    def futsal_name(self, obj):
        return obj.futsal.name
    futsal_name.short_description = 'Futsal'


@admin.register(WeeklySchedule)
class WeeklyScheduleAdmin(admin.ModelAdmin):
    list_display = ['futsal_name', 'day_of_week_display', 'is_active', 'opening_time', 'closing_time', 'price_per_hour']
    list_filter = ['is_active', 'day_of_week']
    readonly_fields = ['id', 'created_at', 'updated_at']
    
    def futsal_name(self, obj):
        return obj.futsal.name
    futsal_name.short_description = 'Futsal'
    
    def day_of_week_display(self, obj):
        return obj.get_day_of_week_display()
    day_of_week_display.short_description = 'Day'


# Register OwnerApplication with the custom admin
admin.site.register(OwnerApplication, OwnerApplicationReviewAdmin)
