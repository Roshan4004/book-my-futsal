from rest_framework import serializers
from drf_spectacular.utils import extend_schema_field
from drf_spectacular.types import OpenApiTypes

from slots_booking.models import SlotInstance


class SlotInstanceSerializer(serializers.ModelSerializer):
    """Read serializer for a single slot instance."""
    state_display = serializers.CharField(source='get_state_display', read_only=True)
    futsal_name = serializers.CharField(source='futsal.name', read_only=True)
    
    class Meta:
        model = SlotInstance
        fields = [
            'id', 'date', 'start_time', 'end_time',
            'price', 'state', 'state_display',
            'blocked_reason', 'delay_minutes', 'futsal_name',
        ]
        read_only_fields = fields


class SlotInstanceCompactSerializer(serializers.ModelSerializer):
    """
    Compact slot serializer for public listing.
    Only includes essential fields needed by customers browsing available slots.
    """
    
    class Meta:
        model = SlotInstance
        fields = ['id', 'start_time', 'end_time', 'price', 'state']
        read_only_fields = fields


# ─────────────────────────────────────────────────────────
# drf-spectacular Response Wrappers
# ─────────────────────────────────────────────────────────

class SlotListResponseDataSerializer(serializers.Serializer):
    """Data field for slot list response."""
    date = serializers.DateField(help_text="The queried date")
    futsal_id = serializers.UUIDField(help_text="UUID of the futsal")
    futsal_name = serializers.CharField(help_text="Name of the futsal venue")
    slots = SlotInstanceCompactSerializer(many=True, help_text="List of slots for the date")
    total_slots = serializers.IntegerField(help_text="Total number of slots")
    open_slots = serializers.IntegerField(help_text="Number of available (open) slots")


class SlotListResponseSerializer(serializers.Serializer):
    """Standardized response for public slot listing."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = SlotListResponseDataSerializer()


class OwnerSlotListResponseDataSerializer(serializers.Serializer):
    """Data field for owner's slot list response."""
    date = serializers.DateField()
    slots = SlotInstanceSerializer(many=True)
    total_slots = serializers.IntegerField()


class OwnerSlotListResponseSerializer(serializers.Serializer):
    """Standardized response for owner slot listing."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = OwnerSlotListResponseDataSerializer()
