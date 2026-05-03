from rest_framework import serializers
from drf_spectacular.utils import extend_schema_field
from drf_spectacular.types import OpenApiTypes
from futsal.models import Futsal, FutsalImage, WeeklySchedule
from futsal.utilities.appwrite_futsal_helpers import build_appwrite_url


# ─────────────────────────────────────────────────────────
# FutsalImage Serializers
# ─────────────────────────────────────────────────────────

class FutsalImageSerializer(serializers.ModelSerializer):
    """Read serializer for futsal gallery images. Includes computed image_url from file_id."""
    image_url = serializers.SerializerMethodField(help_text="Full Appwrite view URL (computed from file_id)")
    
    class Meta:
        model = FutsalImage
        fields = ['id', 'appwrite_file_id', 'image_url', 'display_order', 'uploaded_at']
        read_only_fields = fields
    
    @extend_schema_field(OpenApiTypes.URI)
    def get_image_url(self, obj) -> str:
        """Deterministic Appwrite view URL built from file_id. No API call."""
        return build_appwrite_url(obj.appwrite_file_id)


class FutsalImageAddSerializer(serializers.Serializer):
    """
    Input serializer for adding a gallery image.
    Frontend uploads the image to Appwrite directly, then sends the file_id here.
    No file upload on the backend — just metadata storage.
    """
    appwrite_file_id = serializers.CharField(
        max_length=100,
        help_text="Appwrite file ID (frontend uploads to Appwrite bucket directly, then sends ID here)"
    )
    display_order = serializers.IntegerField(
        required=False,
        default=0,
        min_value=0,
        help_text="Display order in gallery (0 = first). Defaults to 0."
    )


# ─────────────────────────────────────────────────────────
# WeeklySchedule Serializers
# ─────────────────────────────────────────────────────────

class WeeklyScheduleSerializer(serializers.ModelSerializer):
    """Read/write serializer for a single day's schedule with optional day-specific pricing."""
    day_name = serializers.CharField(source='get_day_of_week_display', read_only=True)
    effective_price = serializers.SerializerMethodField(
        help_text="Actual price for this day. Uses day-specific override if set, otherwise the futsal's default price_per_hour."
    )
    
    class Meta:
        model = WeeklySchedule
        fields = [
            'id', 'day_of_week', 'day_name', 'is_active',
            'opening_time', 'closing_time',
            'price_per_hour', 'effective_price',
        ]
        read_only_fields = ['id', 'day_name', 'effective_price']
    
    @extend_schema_field(serializers.DecimalField(max_digits=10, decimal_places=2, allow_null=True))
    def get_effective_price(self, obj) -> str | None:
        """Return the actual price for this day (day override or futsal default)."""
        price = obj.get_effective_price()
        return str(price) if price is not None else None
    
    def validate(self, data):
        """Ensure closing_time is after opening_time."""
        opening = data.get('opening_time')
        closing = data.get('closing_time')
        if opening and closing and closing <= opening:
            raise serializers.ValidationError(
                "Closing time must be after opening time."
            )
        return data


class WeeklyScheduleBulkUpdateSerializer(serializers.Serializer):
    """Input serializer for bulk updating the weekly schedule (list of 7 days)."""
    schedules = WeeklyScheduleSerializer(many=True, help_text="List of schedule entries (up to 7, one per day)")
    
    def validate_schedules(self, value):
        """Validate that day_of_week values are unique and valid."""
        days_seen = set()
        for entry in value:
            day = entry.get('day_of_week')
            if day is None:
                raise serializers.ValidationError("Each schedule entry must include day_of_week.")
            if day < 0 or day > 6:
                raise serializers.ValidationError(f"Invalid day_of_week: {day}. Must be 0-6.")
            if day in days_seen:
                raise serializers.ValidationError(f"Duplicate day_of_week: {day}.")
            days_seen.add(day)
        return value


# ─────────────────────────────────────────────────────────
# Futsal Profile Serializers
# ─────────────────────────────────────────────────────────

class FutsalProfileSerializer(serializers.ModelSerializer):
    """Full read serializer for the owner's futsal profile, including nested images and schedule."""
    owner_email = serializers.EmailField(source='owner.email', read_only=True)
    owner_full_name = serializers.CharField(source='owner.full_name', read_only=True)
    publish_status_display = serializers.CharField(source='get_publish_status_display', read_only=True)
    images = FutsalImageSerializer(many=True, read_only=True)
    weekly_schedules = WeeklyScheduleSerializer(many=True, read_only=True)
    main_image_url = serializers.SerializerMethodField(help_text="Full Appwrite view URL for the main/logo image")
    qr_code_url = serializers.SerializerMethodField(help_text="Full Appwrite view URL for the QR code image")
    
    class Meta:
        model = Futsal
        fields = [
            'id', 'owner_email', 'owner_full_name',
            'name', 'description', 'location',
            'contact_phone', 'contact_email',
            'main_image_file_id', 'main_image_url',
            'qr_code_file_id', 'qr_code_url',
            'min_booking_payment', 'price_per_hour',
            'publish_status', 'publish_status_display',
            'is_onboarding_complete',
            'images', 'weekly_schedules',
            'created_at', 'updated_at',
        ]
        read_only_fields = fields
    
    @extend_schema_field(OpenApiTypes.URI)
    def get_main_image_url(self, obj) -> str:
        """Deterministic Appwrite view URL for main image. Empty string if not set."""
        return build_appwrite_url(obj.main_image_file_id)
    
    @extend_schema_field(OpenApiTypes.URI)
    def get_qr_code_url(self, obj) -> str:
        """Deterministic Appwrite view URL for QR code. Empty string if not set."""
        return build_appwrite_url(obj.qr_code_file_id)


class FutsalOnboardingUpdateSerializer(serializers.ModelSerializer):
    """Write serializer for updating futsal profile during onboarding. All fields optional for partial updates."""
    
    class Meta:
        model = Futsal
        fields = [
            'name', 'description', 'location',
            'contact_phone', 'contact_email',
            'main_image_file_id', 'qr_code_file_id',
            'min_booking_payment', 'price_per_hour',
        ]
        extra_kwargs = {
            'name': {'required': False, 'help_text': 'Name of the futsal venue'},
            'description': {'required': False, 'help_text': 'Description/bio of the futsal'},
            'location': {'required': False, 'help_text': 'Full address/location'},
            'contact_phone': {'required': False, 'help_text': 'Public contact phone'},
            'contact_email': {'required': False, 'help_text': 'Public contact email'},
            'main_image_file_id': {'required': False, 'help_text': 'Appwrite file ID for main/logo image (frontend uploads to Appwrite directly)'},
            'qr_code_file_id': {'required': False, 'help_text': 'Appwrite file ID for QR code image (frontend uploads to Appwrite directly)'},
            'min_booking_payment': {'required': False, 'help_text': 'Minimum booking payment amount (0 = none). If > 0, qr_code_file_id becomes required for onboarding.'},
            'price_per_hour': {'required': False, 'help_text': 'Default price per 1-hour slot. Can be overridden per day in weekly schedule.'},
        }


# ─────────────────────────────────────────────────────────
# Onboarding Checklist / Complete Response Serializers
# ─────────────────────────────────────────────────────────

class OnboardingCompleteResponseDataSerializer(serializers.Serializer):
    """Data field when onboarding is already complete or has missing fields."""
    missing_fields = serializers.ListField(
        child=serializers.CharField(),
        required=False,
        help_text="List of fields that are still required to complete onboarding"
    )


# ─────────────────────────────────────────────────────────
# drf-spectacular Response Wrappers
# ─────────────────────────────────────────────────────────

class FutsalProfileResponseDataSerializer(serializers.Serializer):
    """Data field in the profile response."""
    futsal = FutsalProfileSerializer()


class FutsalProfileResponseSerializer(serializers.Serializer):
    """Standardized response for futsal profile."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = FutsalProfileResponseDataSerializer()


class FutsalImageListResponseDataSerializer(serializers.Serializer):
    """Data field for image list response."""
    images = FutsalImageSerializer(many=True)


class FutsalImageListResponseSerializer(serializers.Serializer):
    """Standardized response for image list."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = FutsalImageListResponseDataSerializer()


class FutsalImageAddResponseDataSerializer(serializers.Serializer):
    """Data field for image add response."""
    image = FutsalImageSerializer()


class FutsalImageAddResponseSerializer(serializers.Serializer):
    """Standardized response for adding a gallery image."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = FutsalImageAddResponseDataSerializer()


class WeeklyScheduleResponseDataSerializer(serializers.Serializer):
    """Data field for schedule response."""
    schedules = WeeklyScheduleSerializer(many=True)


class WeeklyScheduleResponseSerializer(serializers.Serializer):
    """Standardized response for weekly schedule."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = WeeklyScheduleResponseDataSerializer()


class OnboardingCompleteResponseSerializer(serializers.Serializer):
    """Standardized response for onboarding complete."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = OnboardingCompleteResponseDataSerializer(required=False)


class GenericSuccessResponseSerializer(serializers.Serializer):
    """Generic success response."""
    success = serializers.BooleanField()
    message = serializers.CharField()


class GenericErrorResponseSerializer(serializers.Serializer):
    """Generic error response with error_reason."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = serializers.DictField(child=serializers.CharField(), required=False)
