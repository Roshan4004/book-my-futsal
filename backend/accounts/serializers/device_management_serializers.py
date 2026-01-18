from rest_framework import serializers
from drf_spectacular.utils import extend_schema_field
from drf_spectacular.types import OpenApiTypes

from ..models import Device, Session


class DeviceSessionBasicSerializer(serializers.ModelSerializer):
    """Basic session info for device sessions list."""
    user_email = serializers.SerializerMethodField()
    
    class Meta:
        model = Session
        fields = [
            'id', 'user_email', 'status', 'location',
            'last_activity', 'created_at', 'refresh_token_expires_at'
        ]
        read_only_fields = fields
    
    @extend_schema_field(OpenApiTypes.STR)
    def get_user_email(self, obj) -> str:
        return obj.user.email


class DeviceListSerializer(serializers.ModelSerializer):
    """Serializer for listing all devices with session count."""
    session_count = serializers.SerializerMethodField()
    is_current = serializers.SerializerMethodField()
    
    class Meta:
        model = Device
        fields = [
            'id', 'device_name', 'device_type', 'device_browser',
            'device_os', 'ip_address', 'is_trusted', 'is_active',
            'trusted_at', 'last_seen_at', 'created_at', 'session_count',
            'is_current'
        ]
        read_only_fields = fields
    
    @extend_schema_field(OpenApiTypes.INT)
    def get_session_count(self, obj) -> int:
        """Count active sessions for this device."""
        return obj.sessions.filter(status='active').count()
    
    @extend_schema_field(OpenApiTypes.BOOL)
    def get_is_current(self, obj) -> bool:
        """Check if this is the current device making the request."""
        request = self.context.get('request')
        if request and hasattr(request, 'auth') and request.auth:
            session_id = request.auth.get('session_id')
            try:
                session = Session.objects.get(id=session_id)
                return session.device_id == obj.id
            except Session.DoesNotExist:
                return False
        return False


class DeviceDetailSerializer(serializers.ModelSerializer):
    """Serializer for viewing a single device with full details."""
    session_count = serializers.SerializerMethodField()
    is_current = serializers.SerializerMethodField()
    
    class Meta:
        model = Device
        fields = [
            'id', 'device_name', 'device_type', 'device_browser',
            'device_os', 'device_fingerprint', 'user_agent', 'ip_address',
            'fcm_token', 'is_active', 'is_trusted', 'trusted_at',
            'last_seen_at', 'created_at', 'session_count', 'is_current'
        ]
        read_only_fields = fields
    
    @extend_schema_field(OpenApiTypes.INT)
    def get_session_count(self, obj) -> int:
        """Count active sessions for this device."""
        return obj.sessions.filter(status='active').count()
    
    @extend_schema_field(OpenApiTypes.BOOL)
    def get_is_current(self, obj) -> bool:
        """Check if this is the current device making the request."""
        request = self.context.get('request')
        if request and hasattr(request, 'auth') and request.auth:
            session_id = request.auth.get('session_id')
            try:
                session = Session.objects.get(id=session_id)
                return session.device_id == obj.id
            except Session.DoesNotExist:
                return False
        return False


class DeviceUpdateSerializer(serializers.ModelSerializer):
    """Serializer for updating device (mainly name)."""
    
    class Meta:
        model = Device
        fields = ['device_name']
    
    def validate_device_name(self, value):
        """Validate device name is not empty."""
        if value and len(value.strip()) == 0:
            raise serializers.ValidationError("Device name cannot be empty.")
        return value


class DeviceTrustSerializer(serializers.Serializer):
    """Serializer for trusting a device with password verification."""
    password = serializers.CharField(
        write_only=True,
        required=True,
        help_text="User password for verification"
    )
    device_name = serializers.CharField(
        required=False,
        allow_blank=True,
        allow_null=True,
        max_length=100,
        help_text="Name to give this device (e.g., 'iPhone 12', 'Work Laptop'). If not provided, existing name will be kept."
    )
    
    def validate_password(self, value):
        """Validate password is not empty."""
        if not value or len(value.strip()) == 0:
            raise serializers.ValidationError("Password cannot be empty.")
        return value
    
    def validate_device_name(self, value):
        """Validate device name is not empty if provided."""
        if value and len(value.strip()) == 0:
            raise serializers.ValidationError("Device name cannot be empty if provided.")
        return value
    
    def validate(self, data):
        """Validate password matches user's password."""
        request = self.context.get('request')
        user = request.user
        password = data.get('password')
        
        if not user.check_password(password):
            raise serializers.ValidationError(
                {"password": "Invalid password."}
            )
        
        return data


class DeviceUntrustSerializer(serializers.Serializer):
    """Serializer for untrusting a device with password verification."""
    password = serializers.CharField(
        write_only=True,
        required=True,
        help_text="User password for verification"
    )
    logout_all_sessions = serializers.BooleanField(
        required=False,
        default=False,
        help_text="If true, logout all sessions from this device"
    )
    
    def validate_password(self, value):
        """Validate password is not empty."""
        if not value or len(value.strip()) == 0:
            raise serializers.ValidationError("Password cannot be empty.")
        return value
    
    def validate(self, data):
        """Validate password matches user's password."""
        request = self.context.get('request')
        user = request.user
        password = data.get('password')
        
        if not user.check_password(password):
            raise serializers.ValidationError(
                {"password": "Invalid password."}
            )
        
        return data


class DeviceTrustResponseSerializer(serializers.ModelSerializer):
    """Response serializer for trust device endpoint."""
    
    class Meta:
        model = Device
        fields = [
            'id', 'device_name', 'is_trusted', 'trusted_at',
            'device_type', 'device_browser', 'device_os'
        ]
        read_only_fields = fields


class DeviceSessionsListSerializer(serializers.Serializer):
    """Serializer for listing sessions of a device."""
    sessions = DeviceSessionBasicSerializer(many=True)
    session_count = serializers.IntegerField()


class DeviceListResponseSerializer(serializers.Serializer):
    """Response for list devices endpoint."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = serializers.ListField(child=serializers.DictField())


class DeviceDetailResponseSerializer(serializers.Serializer):
    """Response for get device detail endpoint."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = serializers.DictField()


class DeviceUpdateResponseSerializer(serializers.Serializer):
    """Response for update device endpoint."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = serializers.DictField()


class DeviceTrustResponseDataSerializer(serializers.Serializer):
    """Response data for trust device endpoint."""
    device = DeviceTrustResponseSerializer()


class DeviceTrustResponseWrapper(serializers.Serializer):
    """Response for trust device endpoint."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = DeviceTrustResponseDataSerializer()


class DeviceUntrustResponseSerializer(serializers.Serializer):
    """Response for untrust device endpoint."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = serializers.DictField()


class DeviceSessionsResponseDataSerializer(serializers.Serializer):
    """Response data for device sessions endpoint."""
    device_id = serializers.CharField()
    session_count = serializers.IntegerField()
    sessions = DeviceSessionBasicSerializer(many=True)


class DeviceSessionsResponseSerializer(serializers.Serializer):
    """Response for device sessions endpoint."""
    success = serializers.BooleanField()
    message = serializers.CharField()
    data = DeviceSessionsResponseDataSerializer()
