from rest_framework import serializers
from drf_spectacular.utils import extend_schema_field
from drf_spectacular.types import OpenApiTypes

from slots_booking.models import Closure


class ClosureSerializer(serializers.ModelSerializer):
    """
    Read/write serializer for closures.
    Handles both recurring and one-time, full-day and intra-day closures.
    """
    day_name = serializers.SerializerMethodField(
        help_text="Human-readable day name (only for recurring closures)"
    )
    closure_type = serializers.SerializerMethodField(
        help_text="'recurring' or 'one_time'"
    )
    time_scope = serializers.SerializerMethodField(
        help_text="'full_day' or 'partial'"
    )
    
    class Meta:
        model = Closure
        fields = [
            'id', 'is_recurring', 'day_of_week', 'day_name',
            'closure_date', 'start_time', 'end_time',
            'reason', 'announcement_text', 'is_active',
            'closure_type', 'time_scope',
            'created_at',
        ]
        read_only_fields = ['id', 'day_name', 'closure_type', 'time_scope', 'created_at']
    
    @extend_schema_field(serializers.CharField(allow_null=True))
    def get_day_name(self, obj) -> str | None:
        """Return day name for recurring closures, None for one-time."""
        if obj.is_recurring and obj.day_of_week is not None:
            return obj.get_day_of_week_display()
        return None
    
    @extend_schema_field(serializers.ChoiceField(choices=['recurring', 'one_time']))
    def get_closure_type(self, obj) -> str:
        return 'recurring' if obj.is_recurring else 'one_time'
    
    @extend_schema_field(serializers.ChoiceField(choices=['full_day', 'partial']))
    def get_time_scope(self, obj) -> str:
        return 'full_day' if obj.start_time is None else 'partial'
    
    def validate(self, data):
        """
        Cross-field validation for closure consistency.
        The model's clean() also validates, but we want clear API errors.
        """
        is_recurring = data.get('is_recurring', False)
        day_of_week = data.get('day_of_week')
        closure_date = data.get('closure_date')
        start_time = data.get('start_time')
        end_time = data.get('end_time')
        
        errors = {}
        
        # Recurring vs one-time
        if is_recurring:
            if day_of_week is None:
                errors['day_of_week'] = 'Required for recurring closures (0=Sunday..6=Saturday).'
            if closure_date is not None:
                errors['closure_date'] = 'Must be empty for recurring closures.'
        else:
            if closure_date is None:
                errors['closure_date'] = 'Required for one-time closures.'
            if day_of_week is not None:
                errors['day_of_week'] = 'Must be empty for one-time closures.'
        
        # Time range: both or neither
        if (start_time is None) != (end_time is None):
            errors['start_time'] = 'Both start_time and end_time must be provided, or both omitted (full day).'
        
        # end > start
        if start_time and end_time and end_time <= start_time:
            errors['end_time'] = 'end_time must be after start_time.'
        
        if errors:
            raise serializers.ValidationError(errors)
        
        return data


class ClosureCreateSerializer(serializers.ModelSerializer):
    """
    Write-only serializer for creating closures.
    futsal is set automatically from the authenticated owner.
    """
    
    class Meta:
        model = Closure
        fields = [
            'is_recurring', 'day_of_week', 'closure_date',
            'start_time', 'end_time',
            'reason', 'announcement_text',
        ]
        extra_kwargs = {
            'is_recurring': {
                'required': True,
                'help_text': 'True = repeats weekly on day_of_week. False = one-time on closure_date.'
            },
            'day_of_week': {
                'required': False,
                'help_text': '0=Sunday..6=Saturday. Required when is_recurring=True.'
            },
            'closure_date': {
                'required': False,
                'help_text': 'Specific date (YYYY-MM-DD). Required when is_recurring=False.'
            },
            'start_time': {
                'required': False,
                'help_text': 'Start of blocked time (HH:MM). Omit for full day.'
            },
            'end_time': {
                'required': False,
                'help_text': 'End of blocked time (HH:MM). Omit for full day.'
            },
            'reason': {
                'required': False,
                'help_text': 'Internal reason for the closure.'
            },
            'announcement_text': {
                'required': False,
                'help_text': 'Optional public announcement shown to customers.'
            },
        }
    
    def validate(self, data):
        """Cross-field validation."""
        is_recurring = data.get('is_recurring', False)
        day_of_week = data.get('day_of_week')
        closure_date = data.get('closure_date')
        start_time = data.get('start_time')
        end_time = data.get('end_time')
        
        errors = {}
        
        if is_recurring:
            if day_of_week is None:
                errors['day_of_week'] = 'Required for recurring closures (0=Sunday..6=Saturday).'
            if closure_date is not None:
                errors['closure_date'] = 'Must be empty for recurring closures.'
        else:
            if closure_date is None:
                errors['closure_date'] = 'Required for one-time closures.'
            if day_of_week is not None:
                errors['day_of_week'] = 'Must be empty for one-time closures.'
        
        if (start_time is None) != (end_time is None):
            errors['start_time'] = 'Both start_time and end_time must be provided, or both omitted (full day).'
        
        if start_time and end_time and end_time <= start_time:
            errors['end_time'] = 'end_time must be after start_time.'
        
        if errors:
            raise serializers.ValidationError(errors)
        
        return data


# ─────────────────────────────────────────────────────────
# drf-spectacular Response Wrappers
# ─────────────────────────────────────────────────────────

class ClosureListResponseDataSerializer(serializers.Serializer):
    """Data field for closure list response."""
    closures = ClosureSerializer(many=True)
    total = serializers.IntegerField(help_text="Total number of closures")


class ClosureListResponseSerializer(serializers.Serializer):
    """Standardized response for closure list."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = ClosureListResponseDataSerializer()


class ClosureCreateResponseDataSerializer(serializers.Serializer):
    """Data field for closure create response."""
    closure = ClosureSerializer()


class ClosureCreateResponseSerializer(serializers.Serializer):
    """Standardized response for closure creation."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = ClosureCreateResponseDataSerializer()


class ClosureDeleteResponseSerializer(serializers.Serializer):
    """Standardized response for closure deletion."""
    success = serializers.BooleanField()
    message = serializers.CharField()
