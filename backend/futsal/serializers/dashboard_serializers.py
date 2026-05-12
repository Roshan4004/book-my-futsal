"""
Dashboard serializers for owner dashboard API.

Two endpoints:
- /futsal/me/dashboard/summary/  → fast stats + profile
- /futsal/me/dashboard/activity/ → slots, bookings, reviews (heavier)
"""

from rest_framework import serializers
from drf_spectacular.utils import extend_schema_field
from drf_spectacular.types import OpenApiTypes

from futsal.models import Futsal, WeeklySchedule
from slots_booking.models import SlotInstance, Booking, Review


# ─────────────────────────────────────────────────────────
# Summary API Serializers
# ─────────────────────────────────────────────────────────

class DashboardStatsSerializer(serializers.Serializer):
    """Aggregated stats for the dashboard header."""
    todays_bookings = serializers.IntegerField(help_text="Number of bookings today (booked/pending/payment_requested)")
    total_bookings = serializers.IntegerField(help_text="Total confirmed bookings (booked + completed)")
    pending_bookings = serializers.IntegerField(help_text="Bookings needing owner action")
    avg_rating = serializers.FloatField(allow_null=True, help_text="Average review rating (1-5), null if no reviews")
    total_reviews = serializers.IntegerField(help_text="Total number of reviews")
    revenue_this_month = serializers.DecimalField(max_digits=12, decimal_places=2, help_text="Completed revenue this month")
    revenue_total = serializers.DecimalField(max_digits=12, decimal_places=2, help_text="All-time completed revenue")
    revenue_expected = serializers.DecimalField(max_digits=12, decimal_places=2, help_text="Expected revenue from upcoming booked bookings")
    todays_open_slots = serializers.IntegerField(help_text="Open slots remaining today")
    todays_total_slots = serializers.IntegerField(help_text="Total slots today")


class DashboardFutsalCompactSerializer(serializers.ModelSerializer):
    """Compact futsal profile for the dashboard (no nested images/schedules)."""
    publish_status_display = serializers.CharField(source='get_publish_status_display', read_only=True)
    main_image_url = serializers.SerializerMethodField()

    class Meta:
        model = Futsal
        fields = [
            'id', 'name', 'description', 'location',
            'contact_phone', 'contact_email',
            'main_image_file_id', 'main_image_url',
            'price_per_hour', 'min_booking_payment',
            'publish_status', 'publish_status_display',
            'is_onboarding_complete',
        ]
        read_only_fields = fields

    @extend_schema_field(OpenApiTypes.URI)
    def get_main_image_url(self, obj) -> str:
        from futsal.utilities.appwrite_futsal_helpers import build_appwrite_url
        return build_appwrite_url(obj.main_image_file_id)


class ScheduleCompactSerializer(serializers.ModelSerializer):
    """Compact weekly schedule for dashboard sidebar."""
    day_name = serializers.CharField(source='get_day_of_week_display', read_only=True)
    price_per_hour = serializers.SerializerMethodField(
        help_text="Schedule override price, or futsal base price if no override"
    )

    class Meta:
        model = WeeklySchedule
        fields = [
            'day_of_week', 'day_name', 'is_active',
            'opening_time', 'closing_time', 'price_per_hour',
        ]
        read_only_fields = fields

    def get_price_per_hour(self, obj):
        """Return override price if set, else futsal base price."""
        if obj.price_per_hour is not None:
            return obj.price_per_hour
        return obj.futsal.price_per_hour


class DashboardSummaryResponseDataSerializer(serializers.Serializer):
    """Data field for summary response."""
    futsal = DashboardFutsalCompactSerializer()
    stats = DashboardStatsSerializer()
    schedules = ScheduleCompactSerializer(many=True)


class DashboardSummaryResponseSerializer(serializers.Serializer):
    """Full response wrapper for summary endpoint."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = DashboardSummaryResponseDataSerializer()


# ─────────────────────────────────────────────────────────
# Activity API Serializers
# ─────────────────────────────────────────────────────────

class SlotWithBookingSerializer(serializers.ModelSerializer):
    """Slot with inline booking info for the timeline view."""
    booking_customer = serializers.SerializerMethodField()
    booking_status = serializers.SerializerMethodField()
    booking_id = serializers.SerializerMethodField()

    class Meta:
        model = SlotInstance
        fields = [
            'id', 'date', 'start_time', 'end_time',
            'price', 'state', 'blocked_reason', 'delay_minutes',
            'booking_id',
            'booking_customer', 'booking_status',
        ]
        read_only_fields = fields

    @extend_schema_field(OpenApiTypes.STR)
    def get_booking_customer(self, obj) -> str:
        """Get customer name from the active booking on this slot, if any."""
        booking = getattr(obj, '_active_booking', None)
        if booking and booking.customer:
            return booking.customer.full_name or booking.customer.email
        elif booking:
            return 'Walk-in'
        return None

    @extend_schema_field(OpenApiTypes.STR)
    def get_booking_status(self, obj) -> str:
        """Get booking status from the active booking on this slot, if any."""
        booking = getattr(obj, '_active_booking', None)
        if booking:
            return booking.status
        return None

    @extend_schema_field(OpenApiTypes.STR)
    def get_booking_id(self, obj) -> str:
        booking = getattr(obj, '_active_booking', None)
        if booking:
            return str(booking.id)
        return None


class RecentBookingSerializer(serializers.ModelSerializer):
    """Compact booking for dashboard list."""
    customer_name = serializers.CharField(source='customer.full_name', read_only=True, default='Walk-in')
    slot_start_time = serializers.TimeField(source='slot.start_time', read_only=True)
    slot_end_time = serializers.TimeField(source='slot.end_time', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)

    class Meta:
        model = Booking
        fields = [
            'id', 'customer_name', 'booking_date',
            'slot_start_time', 'slot_end_time',
            'status', 'status_display',
            'final_price', 'is_manual', 'created_at',
        ]
        read_only_fields = fields


class RecentReviewSerializer(serializers.ModelSerializer):
    """Compact review for dashboard list."""
    customer_name = serializers.CharField(source='customer.full_name', read_only=True)

    class Meta:
        model = Review
        fields = [
            'id', 'customer_name',
            'rating', 'review_text', 'is_pinned', 'created_at',
        ]
        read_only_fields = fields


class DashboardActivityResponseDataSerializer(serializers.Serializer):
    """Data field for activity response."""
    date = serializers.DateField(help_text="The date for which slots are returned")
    slots = SlotWithBookingSerializer(many=True)
    slots_total = serializers.IntegerField()
    slots_open = serializers.IntegerField()
    recent_bookings = RecentBookingSerializer(many=True)
    recent_reviews = RecentReviewSerializer(many=True)


class DashboardActivityResponseSerializer(serializers.Serializer):
    """Full response wrapper for activity endpoint."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = DashboardActivityResponseDataSerializer()
