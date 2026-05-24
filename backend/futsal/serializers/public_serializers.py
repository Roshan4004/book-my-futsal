"""
Public-facing serializers for futsal listing and detail view.
Used by the customer homepage, search, and detail endpoints.
"""

from rest_framework import serializers
from drf_spectacular.utils import extend_schema_field
from drf_spectacular.types import OpenApiTypes

from futsal.models import Futsal


class FutsalCardSerializer(serializers.ModelSerializer):
    """Compact futsal card for homepage listing and search results."""
    main_image_url = serializers.SerializerMethodField(
        help_text="Full Appwrite view URL for the main image"
    )

    class Meta:
        model = Futsal
        fields = [
            'id', 'name', 'location', 'description',
            'main_image_url', 'price_per_hour',
            'avg_rating', 'total_reviews',
        ]
        read_only_fields = fields

    @extend_schema_field(OpenApiTypes.URI)
    def get_main_image_url(self, obj) -> str:
        from futsal.utilities.appwrite_futsal_helpers import build_appwrite_url
        return build_appwrite_url(obj.main_image_file_id)


class FutsalDetailSerializer(serializers.ModelSerializer):
    """Full futsal detail for the customer-facing detail page."""
    main_image_url = serializers.SerializerMethodField()
    gallery = serializers.SerializerMethodField()
    schedule = serializers.SerializerMethodField()
    my_recent_bookings = serializers.SerializerMethodField()

    class Meta:
        model = Futsal
        fields = [
            'id', 'name', 'location', 'description',
            'contact_phone', 'contact_email',
            'main_image_url', 'price_per_hour', 'min_booking_payment',
            'avg_rating', 'total_reviews',
            'gallery', 'schedule', 'my_recent_bookings',
        ]
        read_only_fields = fields

    @extend_schema_field(OpenApiTypes.URI)
    def get_main_image_url(self, obj) -> str:
        from futsal.utilities.appwrite_futsal_helpers import build_appwrite_url
        return build_appwrite_url(obj.main_image_file_id)

    def get_gallery(self, obj):
        from futsal.utilities.appwrite_futsal_helpers import build_appwrite_url
        images = obj.images.all().order_by('display_order')
        return [
            {'image_url': build_appwrite_url(img.appwrite_file_id), 'display_order': img.display_order}
            for img in images
        ]

    def get_schedule(self, obj):
        from futsal.serializers.dashboard_serializers import ScheduleCompactSerializer
        schedules = obj.weekly_schedules.all().order_by('day_of_week')
        return ScheduleCompactSerializer(schedules, many=True).data

    def get_my_recent_bookings(self, obj):
        user = self.context.get('request')
        if hasattr(user, 'user'):
            user = user.user
        else:
            user = getattr(self.context.get('request'), 'user', None)
        if not user or not user.is_authenticated:
            return []
        from slots_booking.models import Booking
        bookings = Booking.objects.filter(
            customer=user, futsal=obj,
        ).exclude(status='cancelled').select_related('slot').order_by('-created_at')[:3]
        result = []
        for booking in bookings:
            result.append({
                'id': str(booking.pk),
                'booking_date': booking.booking_date.isoformat(),
                'status': booking.status,
                'status_display': booking.get_status_display(),
                'slot_start_time': booking.slot.start_time.strftime('%H:%M'),
                'slot_end_time': booking.slot.end_time.strftime('%H:%M'),
            })
        return result


class HomepageResponseSerializer(serializers.Serializer):
    """Response schema for the homepage endpoint."""
    success = serializers.BooleanField()
    message = serializers.CharField()

    class _DataSerializer(serializers.Serializer):
        hottest = FutsalCardSerializer(many=True)
        featured = FutsalCardSerializer(many=True)

    data = _DataSerializer()


class SearchResponseSerializer(serializers.Serializer):
    """Response schema for the search endpoint."""
    success = serializers.BooleanField()
    message = serializers.CharField()

    class _DataSerializer(serializers.Serializer):
        results = FutsalCardSerializer(many=True)
        total = serializers.IntegerField()

    data = _DataSerializer()

