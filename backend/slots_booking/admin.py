from django.contrib import admin
from slots_booking.models import Closure, SlotInstance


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
