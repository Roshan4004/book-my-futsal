from rest_framework import serializers
from drf_spectacular.utils import extend_schema_serializer

from slots_booking.models import Booking, PaymentRecord, Review
from futsal.utilities.appwrite_futsal_helpers import build_appwrite_url


# ─────────────────────────────────────────────────────────
# Read Serializers
# ─────────────────────────────────────────────────────────

class PaymentRecordSerializer(serializers.ModelSerializer):
    """Read serializer for payment record details."""
    verified_by_name = serializers.CharField(
        source='verified_by.full_name', read_only=True, default=None,
    )
    
    class Meta:
        model = PaymentRecord
        fields = [
            'id', 'amount_paid', 'transaction_reference', 'billing_note',
            'screenshot_file_id', 'payment_requested_amount',
            'submitted_at', 'verified_at', 'verified_by_name',
        ]
        read_only_fields = fields


class BookingReviewSerializer(serializers.Serializer):
    """Compact review info shown on booking detail."""
    id = serializers.UUIDField()
    rating = serializers.IntegerField()
    review_text = serializers.CharField()
    customer_name = serializers.CharField()
    created_at = serializers.DateTimeField()
    updated_at = serializers.DateTimeField()
    reply_text = serializers.CharField(allow_null=True)


class BookingDetailSerializer(serializers.ModelSerializer):
    """Full booking detail — used for single booking view."""
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    customer_name = serializers.CharField(source='customer.full_name', read_only=True, default='Walk-in')
    customer_email = serializers.EmailField(source='customer.email', read_only=True, default=None)
    customer_phone = serializers.CharField(source='customer.phone_number', read_only=True, default=None)
    futsal_name = serializers.CharField(source='futsal.name', read_only=True)
    futsal_qr_code_url = serializers.SerializerMethodField()
    futsal_min_booking_payment = serializers.DecimalField(source='futsal.min_booking_payment', read_only=True, max_digits=10, decimal_places=2)
    slot_start_time = serializers.TimeField(source='slot.start_time', read_only=True)
    slot_end_time = serializers.TimeField(source='slot.end_time', read_only=True)
    payment_record = PaymentRecordSerializer(read_only=True)
    review = serializers.SerializerMethodField()
    
    class Meta:
        model = Booking
        fields = [
            'id', 'slot_id', 'futsal_id', 'status', 'status_display',
            'customer_name', 'customer_email', 'customer_phone',
            'futsal_name', 'futsal_qr_code_url', 'futsal_min_booking_payment',
            'booking_date', 'slot_start_time', 'slot_end_time',
            'delay_minutes',
            'final_price', 'payment_min_amount', 'is_manual',
            'cancellation_reason', 'cancelled_by',
            'expires_at', 'created_at', 'updated_at',
            'payment_record', 'review',
        ]
        read_only_fields = fields
    
    def get_futsal_qr_code_url(self, obj):
        """Build QR code URL from futsal's qr_code_file_id."""
        if obj.futsal and obj.futsal.qr_code_file_id:
            return build_appwrite_url(obj.futsal.qr_code_file_id)
        return None
    
    def get_review(self, obj):
        """Return the review linked to this booking, if any."""
        review = getattr(obj, '_prefetched_review', None)
        if review is None:
            review = obj.review.select_related('customer', 'reply').first()
        if not review:
            return None
        return BookingReviewSerializer({
            'id': review.id,
            'rating': review.rating,
            'review_text': review.review_text or '',
            'customer_name': review.customer.full_name if review.customer else 'Unknown',
            'created_at': review.created_at,
            'updated_at': review.updated_at,
            'reply_text': review.reply.reply_text if hasattr(review, 'reply') and review.reply else None,
        }).data


class BookingListSerializer(serializers.ModelSerializer):
    """Compact booking serializer for list views."""
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    customer_name = serializers.CharField(source='customer.full_name', read_only=True, default='Walk-in')
    futsal_name = serializers.CharField(source='futsal.name', read_only=True)
    slot_start_time = serializers.TimeField(source='slot.start_time', read_only=True)
    slot_end_time = serializers.TimeField(source='slot.end_time', read_only=True)
    
    class Meta:
        model = Booking
        fields = [
            'id', 'slot_id', 'status', 'status_display',
            'customer_name', 'futsal_name', 'futsal_id',
            'booking_date', 'slot_start_time', 'slot_end_time',
            'delay_minutes',
            'final_price', 'is_manual', 'created_at',
        ]
        read_only_fields = fields


# ─────────────────────────────────────────────────────────
# Write Serializers
# ─────────────────────────────────────────────────────────

class BookingCreateSerializer(serializers.Serializer):
    """Input serializer for creating a booking."""
    slot_id = serializers.UUIDField(help_text="UUID of the slot to book")


class ManualBookingCreateSerializer(serializers.Serializer):
    """Input serializer for owner creating a manual/walk-in booking."""
    slot_id = serializers.UUIDField(help_text="UUID of the slot to book")


class PaymentRequestSerializer(serializers.Serializer):
    """Input serializer for owner requesting payment."""
    amount = serializers.DecimalField(
        max_digits=10, decimal_places=2,
        help_text="Minimum payment amount to request from customer",
    )


class PaymentSubmitSerializer(serializers.Serializer):
    """Input serializer for customer submitting payment proof."""
    amount_paid = serializers.DecimalField(
        max_digits=10, decimal_places=2,
        help_text="Amount the customer paid",
    )
    transaction_reference = serializers.CharField(
        max_length=255, required=False, default='', allow_blank=True,
        help_text="eSewa/bank transaction reference or ID",
    )
    billing_note = serializers.CharField(
        required=False, default='', allow_blank=True,
        help_text="Optional note from the customer",
    )
    screenshot_file_id = serializers.CharField(
        max_length=100, required=False, default='', allow_blank=True,
        help_text="Appwrite file ID of payment screenshot",
    )


class BookingRejectSerializer(serializers.Serializer):
    """Input serializer for owner rejecting a booking."""
    reason = serializers.CharField(
        max_length=255, required=False, default='',
        help_text="Optional rejection reason",
    )


class CustomerCancelSerializer(serializers.Serializer):
    """Input serializer for customer cancelling their booking."""
    reason = serializers.CharField(
        max_length=255, required=True, allow_blank=False,
        help_text="Required cancellation reason",
    )


# ─────────────────────────────────────────────────────────
# drf-spectacular Response Wrappers
# ─────────────────────────────────────────────────────────

class BookingDetailResponseSerializer(serializers.Serializer):
    """Standardized response for single booking."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = BookingDetailSerializer()


class BookingListResponseDataSerializer(serializers.Serializer):
    """Data field for booking list response."""
    bookings = BookingListSerializer(many=True)
    total = serializers.IntegerField()


class BookingListResponseSerializer(serializers.Serializer):
    """Standardized response for booking list."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = BookingListResponseDataSerializer()
