from rest_framework import serializers

from slots_booking.models import Notification


# ─────────────────────────────────────────────────────────
# Read Serializers
# ─────────────────────────────────────────────────────────

class NotificationSerializer(serializers.ModelSerializer):
    """Serializer for returning notifications."""
    
    class Meta:
        model = Notification
        fields = [
            'id', 'notification_type', 'category', 'title', 'message',
            'related_booking', 'is_read', 'created_at',
        ]
        read_only_fields = fields


# ─────────────────────────────────────────────────────────
# Write Serializers
# ─────────────────────────────────────────────────────────

class FCMTokenRegisterSerializer(serializers.Serializer):
    """Input serializer for registering an FCM token from the frontend."""
    token = serializers.CharField(
        max_length=500,
        help_text="The FCM registration token from the browser",
    )
    device_info = serializers.CharField(
        max_length=255, required=False, default='',
        help_text="Optional browser or device name string",
    )


# ─────────────────────────────────────────────────────────
# drf-spectacular Response Wrappers
# ─────────────────────────────────────────────────────────

class NotificationListResponseDataSerializer(serializers.Serializer):
    """Data field for notification list response."""
    notifications = NotificationSerializer(many=True)
    total = serializers.IntegerField(help_text="Total number of notifications returned")
    unread_count = serializers.IntegerField(help_text="Total number of unread notifications for this user")


class NotificationListResponseSerializer(serializers.Serializer):
    """Standardized response for notification list."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = NotificationListResponseDataSerializer()
