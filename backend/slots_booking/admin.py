from django.contrib import admin
from slots_booking.models import (
    Closure, SlotInstance, Booking, PaymentRecord,
    Review, ReviewReply, Notification, FCMToken
)


@admin.register(Closure)
class ClosureAdmin(admin.ModelAdmin):
    list_display = ['futsal_name', 'closure_type', 'time_display', 'reason', 'is_active', 'created_at']
    list_filter = ['is_recurring', 'is_active', 'futsal__name']
    readonly_fields = ['id', 'created_at']
    search_fields = ['futsal__name', 'reason']
    
    def futsal_name(self, obj):
        return obj.futsal.name
    futsal_name.short_description = 'Futsal'
    
    def closure_type(self, obj):
        if obj.is_recurring:
            return f"Recurring ({obj.get_day_of_week_display()})"
        return f"One-time ({obj.closure_date})"
    closure_type.short_description = 'Type'
    
    def time_display(self, obj):
        if obj.start_time:
            return f"{obj.start_time} - {obj.end_time}"
        return "Full day"
    time_display.short_description = 'Time'


@admin.register(SlotInstance)
class SlotInstanceAdmin(admin.ModelAdmin):
    list_display = ['futsal_name', 'date', 'start_time', 'end_time', 'price', 'state']
    list_filter = ['state', 'date', 'futsal__name']
    readonly_fields = ['id', 'created_at', 'updated_at']
    search_fields = ['futsal__name']
    date_hierarchy = 'date'
    
    def futsal_name(self, obj):
        return obj.futsal.name
    futsal_name.short_description = 'Futsal'


@admin.register(Booking)
class BookingAdmin(admin.ModelAdmin):
    list_display = ['id', 'futsal_name', 'customer_name', 'booking_date', 'status', 'is_manual', 'created_at']
    list_filter = ['status', 'is_manual', 'futsal__name']
    readonly_fields = ['id', 'created_at', 'updated_at']
    search_fields = ['futsal__name', 'customer__full_name', 'customer__email']
    date_hierarchy = 'booking_date'
    
    def futsal_name(self, obj):
        return obj.futsal.name
    futsal_name.short_description = 'Futsal'
    
    def customer_name(self, obj):
        return obj.customer.full_name if obj.customer else 'Walk-in'
    customer_name.short_description = 'Customer'


@admin.register(PaymentRecord)
class PaymentRecordAdmin(admin.ModelAdmin):
    list_display = ['id', 'booking_id', 'amount_paid', 'submitted_at', 'verified_at']
    list_filter = ['submitted_at', 'verified_at']
    readonly_fields = ['id', 'submitted_at']
    search_fields = ['transaction_reference', 'booking__id']
    
    def booking_id(self, obj):
        return str(obj.booking.id)
    booking_id.short_description = 'Booking ID'


@admin.register(Review)
class ReviewAdmin(admin.ModelAdmin):
    list_display = ['id', 'futsal_name', 'customer_name', 'rating', 'is_pinned', 'created_at']
    list_filter = ['rating', 'is_pinned', 'futsal__name']
    readonly_fields = ['id', 'created_at', 'updated_at']
    search_fields = ['futsal__name', 'customer__full_name', 'customer__email']
    
    def futsal_name(self, obj):
        return obj.futsal.name
    futsal_name.short_description = 'Futsal'
    
    def customer_name(self, obj):
        return obj.customer.full_name
    customer_name.short_description = 'Customer'


@admin.register(ReviewReply)
class ReviewReplyAdmin(admin.ModelAdmin):
    list_display = ['id', 'review_id', 'owner_name', 'created_at']
    readonly_fields = ['id', 'created_at', 'updated_at']
    
    def review_id(self, obj):
        return str(obj.review.id)
    review_id.short_description = 'Review ID'
    
    def owner_name(self, obj):
        return obj.owner.full_name
    owner_name.short_description = 'Owner'


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ['id', 'user_name', 'notification_type', 'title', 'is_read', 'created_at']
    list_filter = ['notification_type', 'is_read']
    readonly_fields = ['id', 'created_at']
    search_fields = ['user__full_name', 'user__email', 'title']
    
    def user_name(self, obj):
        return obj.user.full_name
    user_name.short_description = 'User'


@admin.register(FCMToken)
class FCMTokenAdmin(admin.ModelAdmin):
    list_display = ['id', 'user_name', 'device_info', 'is_active', 'created_at']
    list_filter = ['is_active']
    readonly_fields = ['id', 'created_at']
    search_fields = ['user__full_name', 'user__email', 'token']
    
    def user_name(self, obj):
        return obj.user.full_name
    user_name.short_description = 'User'
