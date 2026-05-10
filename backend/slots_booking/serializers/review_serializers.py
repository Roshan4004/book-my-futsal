from rest_framework import serializers

from slots_booking.models import Review, ReviewReply


# ─────────────────────────────────────────────────────────
# Read Serializers
# ─────────────────────────────────────────────────────────

class ReviewReplySerializer(serializers.ModelSerializer):
    """Read serializer for an owner's reply to a review."""
    owner_name = serializers.CharField(source='owner.full_name', read_only=True)
    
    class Meta:
        model = ReviewReply
        fields = ['id', 'owner_name', 'reply_text', 'created_at', 'updated_at']
        read_only_fields = fields


class ReviewSerializer(serializers.ModelSerializer):
    """Read serializer for a review with its reply."""
    customer_name = serializers.CharField(source='customer.full_name', read_only=True)
    customer_photo = serializers.CharField(source='customer.profile_photo_url', read_only=True, default=None)
    customer_id = serializers.CharField(source='customer.id', read_only=True)
    reply = ReviewReplySerializer(read_only=True)
    
    class Meta:
        model = Review
        fields = [
            'id', 'futsal_id', 'customer_id', 'customer_name', 'customer_photo',
            'rating', 'review_text', 'is_pinned',
            'created_at', 'updated_at', 'reply',
        ]
        read_only_fields = fields


# ─────────────────────────────────────────────────────────
# Write Serializers
# ─────────────────────────────────────────────────────────

class ReviewCreateUpdateSerializer(serializers.Serializer):
    """
    Input serializer for creating or updating a review.
    One review per futsal per customer — creates if new, updates if exists.
    """
    futsal_id = serializers.UUIDField(help_text="UUID of the futsal to review")
    rating = serializers.IntegerField(
        min_value=1, max_value=5,
        help_text="1-5 star rating",
    )
    review_text = serializers.CharField(
        required=False, default='', allow_blank=True,
        help_text="Optional review text",
    )


class ReviewReplyCreateSerializer(serializers.Serializer):
    """Input serializer for owner replying to a review."""
    reply_text = serializers.CharField(help_text="Owner's reply text")


class ReviewPinSerializer(serializers.Serializer):
    """Input serializer for pinning/unpinning a review."""
    is_pinned = serializers.BooleanField(help_text="True to pin, False to unpin")


# ─────────────────────────────────────────────────────────
# drf-spectacular Response Wrappers
# ─────────────────────────────────────────────────────────

class ReviewListResponseDataSerializer(serializers.Serializer):
    """Data field for review list response."""
    reviews = ReviewSerializer(many=True)
    total = serializers.IntegerField()
    average_rating = serializers.FloatField(allow_null=True)


class ReviewListResponseSerializer(serializers.Serializer):
    """Standardized response for review list."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = ReviewListResponseDataSerializer()


class ReviewDetailResponseSerializer(serializers.Serializer):
    """Standardized response for single review."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = ReviewSerializer()
