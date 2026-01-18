"""
DEPRECATED: Serializers have been reorganized into separate files for better organization.

This file now serves as a backwards compatibility layer.
For authentication serializers, see: core_auth_serializers.py
For session management serializers, see: session_management_serializers.py
"""

# Re-export all auth serializers from core_auth_serializers
from .core_auth_serializers import (
    MeSerializer,
    LoginSerializer,
    TokensSerializer,
    LoginDataSerializer,
    LoginResponseSerializer,
    MeResponseSerializer,
    RefreshRequestSerializer,
    RefreshSerializer,
    RefreshDataSerializer,
    RefreshResponseSerializer,
    LogoutSerializer,
    LogoutRequestSerializer,
    LogoutAllRequestSerializer,
    LogoutAllSerializer,
    LogoutAllDataSerializer,
    LogoutAllResponseSerializer,
    LogoutDataSerializer,
    LogoutResponseSerializer,
)

# Re-export all session management serializers
from .session_management_serializers import (
    SessionDeviceSerializer,
    SessionListSerializer,
    SessionDetailSerializer,
    SessionDeleteSerializer,
    SessionListResponseDataSerializer,
    SessionListResponseSerializer,
    SessionDetailResponseDataSerializer,
    SessionDetailResponseSerializer,
    SessionDeleteResponseDataSerializer,
    SessionDeleteResponseSerializer,
)

__all__ = [
    # Auth serializers
    'MeSerializer',
    'LoginSerializer',
    'TokensSerializer',
    'LoginDataSerializer',
    'LoginResponseSerializer',
    'MeResponseSerializer',
    'RefreshRequestSerializer',
    'RefreshSerializer',
    'RefreshDataSerializer',
    'RefreshResponseSerializer',
    'LogoutSerializer',
    'LogoutRequestSerializer',
    'LogoutAllRequestSerializer',
    'LogoutAllSerializer',
    'LogoutAllDataSerializer',
    'LogoutAllResponseSerializer',
    'LogoutDataSerializer',
    'LogoutResponseSerializer',
    # Session management serializers
    'SessionDeviceSerializer',
    'SessionListSerializer',
    'SessionDetailSerializer',
    'SessionDeleteSerializer',
    'SessionListResponseDataSerializer',
    'SessionListResponseSerializer',
    'SessionDetailResponseDataSerializer',
    'SessionDetailResponseSerializer',
    'SessionDeleteResponseDataSerializer',
    'SessionDeleteResponseSerializer',
]
