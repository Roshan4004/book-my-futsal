from rest_framework import serializers
from futsal.models import OwnerApplication


# ─────────────────────────────────────────────────────────
# Request Serializers (Input)
# ─────────────────────────────────────────────────────────

class OwnerApplicationCreateSerializer(serializers.Serializer):
    """Input serializer for submitting an owner application."""
    futsal_name = serializers.CharField(
        max_length=100,
        help_text="Name of the futsal venue you want to register"
    )
    phone_number = serializers.CharField(
        max_length=15,
        help_text="Contact phone number for verification"
    )
    address = serializers.CharField(
        max_length=255,
        help_text="Full address of the futsal venue"
    )
    contact_email = serializers.EmailField(
        help_text="Contact email for your futsal. Used for notifications and as public contact."
    )
    message = serializers.CharField(
        required=False,
        allow_blank=True,
        default='',
        help_text="Optional: any additional information or message for the admin"
    )


# ─────────────────────────────────────────────────────────
# Response Serializers (Output)
# ─────────────────────────────────────────────────────────

class OwnerApplicationSerializer(serializers.ModelSerializer):
    """Full application details serializer."""
    user_email = serializers.EmailField(source='user.email', read_only=True)
    user_full_name = serializers.CharField(source='user.full_name', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    
    class Meta:
        model = OwnerApplication
        fields = [
            'id', 'user_email', 'user_full_name',
            'futsal_name', 'phone_number', 'address', 'contact_email', 'message',
            'status', 'status_display', 'admin_notes',
            'reviewed_at', 'created_at', 'updated_at',
        ]
        read_only_fields = fields


class OwnerApplicationStatusSerializer(serializers.ModelSerializer):
    """Lightweight status-only serializer for checking application status."""
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    
    class Meta:
        model = OwnerApplication
        fields = ['status', 'status_display', 'admin_notes', 'created_at', 'reviewed_at', 'address', 'futsal_name', 'phone_number', 'contact_email', 'message']
        read_only_fields = fields


# ─────────────────────────────────────────────────────────
# drf-spectacular Response Wrappers
# ─────────────────────────────────────────────────────────

class OwnerApplicationCreateResponseDataSerializer(serializers.Serializer):
    """Data field in the create response."""
    application = OwnerApplicationSerializer()


class OwnerApplicationCreateResponseSerializer(serializers.Serializer):
    """Standardized response for creating an application."""
    success = serializers.BooleanField(help_text="Whether the request was successful")
    message = serializers.CharField(help_text="Human-readable response message")
    data = OwnerApplicationCreateResponseDataSerializer()


class OwnerApplicationStatusResponseDataSerializer(serializers.Serializer):
    """Data field in the status response."""
    application = OwnerApplicationStatusSerializer()


class OwnerApplicationStatusResponseSerializer(serializers.Serializer):
    """Standardized response for checking application status."""
    success = serializers.BooleanField(help_text="Whether the request was successful")
    message = serializers.CharField(help_text="Human-readable response message")
    data = OwnerApplicationStatusResponseDataSerializer()


class OwnerApplicationNotFoundResponseSerializer(serializers.Serializer):
    """Response when no application exists for the user."""
    success = serializers.BooleanField(help_text="Always false")
    message = serializers.CharField(help_text="Error message")
    data = serializers.DictField(
        child=serializers.CharField(),
        help_text="Contains error_reason"
    )
