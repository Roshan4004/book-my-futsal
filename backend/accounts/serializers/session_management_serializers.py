from rest_framework import serializers
from drf_spectacular.utils import extend_schema_field
from drf_spectacular.types import OpenApiTypes

from ..models import Session, Device, User


class SessionDeviceSerializer(serializers.ModelSerializer):
    """Serializer for device info within a session."""
    
    class Meta:
        model = Device
        fields = [
            'id', 'device_name', 'device_type', 'device_browser', 
            'device_os', 'ip_address', 'is_trusted', 'last_seen_at'
        ]
        read_only_fields = fields


class SessionListSerializer(serializers.ModelSerializer):
    """Serializer for listing sessions with device and user info."""
    device = SessionDeviceSerializer(read_only=True)
    user_email = serializers.SerializerMethodField()
    is_current = serializers.SerializerMethodField()
    is_active = serializers.SerializerMethodField()
    
    class Meta:
        model = Session
        fields = [
            'id', 'user_email', 'device', 'status', 'location',
            'is_active', 'is_current', 'last_activity', 'created_at',
            'refresh_token_expires_at'
        ]
        read_only_fields = fields
    
    @extend_schema_field(OpenApiTypes.STR)
    def get_user_email(self, obj) -> str:
        return obj.user.email
    
    @extend_schema_field(OpenApiTypes.BOOL)
    def get_is_active(self, obj) -> bool:
        """Check if session is currently active."""
        return obj.is_active()
    
    @extend_schema_field(OpenApiTypes.BOOL)
    def get_is_current(self, obj) -> bool:
        """Check if this is the current session making the request."""
        request = self.context.get('request')
        if request and hasattr(request, 'auth') and request.auth:
            current_session_id = request.auth.get('session_id')
            return str(obj.id) == current_session_id
        return False


class SessionDetailSerializer(serializers.ModelSerializer):
    """Serializer for viewing a single session with full details."""
    device = SessionDeviceSerializer(read_only=True)
    user_email = serializers.SerializerMethodField()
    is_current = serializers.SerializerMethodField()
    is_active = serializers.SerializerMethodField()
    
    class Meta:
        model = Session
        fields = [
            'id', 'user_email', 'device', 'status', 'revoke_reason',
            'location', 'is_active', 'is_current', 'last_activity',
            'status_changed_at', 'created_at', 'refresh_token_expires_at'
        ]
        read_only_fields = fields
    
    @extend_schema_field(OpenApiTypes.STR)
    def get_user_email(self, obj) -> str:
        return obj.user.email
    
    @extend_schema_field(OpenApiTypes.BOOL)
    def get_is_active(self, obj) -> bool:
        """Check if session is currently active."""
        return obj.is_active()
    
    @extend_schema_field(OpenApiTypes.BOOL)
    def get_is_current(self, obj) -> bool:
        """Check if this is the current session making the request."""
        request = self.context.get('request')
        if request and hasattr(request, 'auth') and request.auth:
            current_session_id = request.auth.get('session_id')
            return str(obj.id) == current_session_id
        return False


class SessionDeleteSerializer(serializers.Serializer):
    """Serializer for deleting/revoking a specific session."""
    session_id = serializers.CharField(read_only=True)
    status = serializers.CharField(read_only=True)
    revoke_reason = serializers.CharField(read_only=True)


class SessionListResponseDataSerializer(serializers.Serializer):
    """Response data for list sessions endpoint."""
    count = serializers.IntegerField()
    sessions = SessionListSerializer(many=True)


class SessionListResponseSerializer(serializers.Serializer):
    """Response for list sessions endpoint."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = SessionListResponseDataSerializer()


class SessionDetailResponseDataSerializer(serializers.Serializer):
    """Response data for get session detail endpoint."""
    session = SessionDetailSerializer()


class SessionDetailResponseSerializer(serializers.Serializer):
    """Response for get session detail endpoint."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = SessionDetailResponseDataSerializer()


class SessionDeleteResponseDataSerializer(serializers.Serializer):
    """Response data for delete session endpoint."""
    session_id = serializers.CharField()
    status = serializers.CharField()
    revoke_reason = serializers.CharField()


class SessionDeleteResponseSerializer(serializers.Serializer):
    """Response for delete session endpoint."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = SessionDeleteResponseDataSerializer()
