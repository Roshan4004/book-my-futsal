from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import extend_schema, OpenApiParameter
from drf_spectacular.types import OpenApiTypes
from django.utils import timezone

from ..models import Device, Session
from ..exceptions import CustomDetailedError
from ..serializers.device_management_serializers import (
    DeviceListSerializer,
    DeviceDetailSerializer,
    DeviceUpdateSerializer,
    DeviceTrustSerializer,
    DeviceUntrustSerializer,
    DeviceTrustResponseSerializer,
    DeviceListResponseSerializer,
    DeviceDetailResponseSerializer,
    DeviceUpdateResponseSerializer,
    DeviceTrustResponseWrapper,
    DeviceUntrustResponseSerializer,
    DeviceSessionsResponseSerializer,
)


class DeviceManagementViewSet(viewsets.ViewSet):
    """
    Device management endpoints for viewing and managing user devices.
    
    Endpoints:
    - GET /accounts/devices/ - List all devices (not deleted)
    - GET /accounts/devices/{id}/ - Get device details
    - PATCH /accounts/devices/{id}/ - Update device name
    - POST /accounts/devices/{id}/trust/ - Trust device with password
    - DELETE /accounts/devices/{id}/ - Remove trust (soft delete + logout sessions)
    - GET /accounts/devices/{id}/sessions/ - View all sessions for device
    """
    
    permission_classes = [IsAuthenticated]
    
    @extend_schema(
        responses=DeviceListResponseSerializer,
        description="Get all active devices for the current user (excluding deleted devices).",
        tags=['devices']
    )
    def list(self, request):
        """List all active devices for the current user."""
        try:
            user = request.user
            
            # Get all non-deleted devices
            devices = Device.objects.filter(
                user=user,
                is_deleted=False
            ).order_by('-last_seen_at')
            
            serializer = DeviceListSerializer(
                devices,
                many=True,
                context={'request': request}
            )
            
            return Response(
                {
                    'success': True,
                    'message': 'Devices retrieved successfully',
                    'data': serializer.data
                },
                status=status.HTTP_200_OK
            )
        except Exception as e:
            raise CustomDetailedError(
                message='Failed to retrieve devices',
                error_reason='fetch_devices_failed',
                code='device_fetch_error',
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR
            )
    
    @extend_schema(
        responses=DeviceDetailResponseSerializer,
        description="Get detailed information about a specific device.",
        parameters=[
            OpenApiParameter(
                name='id',
                location=OpenApiParameter.PATH,
                type=OpenApiTypes.UUID,
                description='Device UUID'
            )
        ],
        tags=['devices']
    )
    def retrieve(self, request, pk=None):
        """Get details of a specific device."""
        try:
            user = request.user
            
            # Get the device
            try:
                device = Device.objects.get(
                    id=pk,
                    user=user,
                    is_deleted=False
                )
            except Device.DoesNotExist:
                raise CustomDetailedError(
                    message='Device not found',
                    error_reason='device_not_found',
                    code='device_not_found',
                    status_code=status.HTTP_404_NOT_FOUND
                )
            
            serializer = DeviceDetailSerializer(
                device,
                context={'request': request}
            )
            
            return Response(
                {
                    'success': True,
                    'message': 'Device details retrieved successfully',
                    'data': serializer.data
                },
                status=status.HTTP_200_OK
            )
        except CustomDetailedError:
            raise
        except Exception as e:
            raise CustomDetailedError(
                message='Failed to retrieve device details',
                error_reason='fetch_device_failed',
                code='device_fetch_error',
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR
            )
    
    @extend_schema(
        request=DeviceUpdateSerializer,
        responses=DeviceUpdateResponseSerializer,
        description="Update device information (e.g., device name).",
        parameters=[
            OpenApiParameter(
                name='id',
                location=OpenApiParameter.PATH,
                type=OpenApiTypes.UUID,
                description='Device UUID'
            )
        ],
        tags=['devices']
    )
    def partial_update(self, request, pk=None):
        """Update device information (mainly name)."""
        try:
            user = request.user
            
            # Get the device
            try:
                device = Device.objects.get(
                    id=pk,
                    user=user,
                    is_deleted=False
                )
            except Device.DoesNotExist:
                raise CustomDetailedError(
                    message='Device not found',
                    error_reason='device_not_found',
                    code='device_not_found',
                    status_code=status.HTTP_404_NOT_FOUND
                )
            
            serializer = DeviceUpdateSerializer(
                device,
                data=request.data,
                partial=True
            )
            
            if not serializer.is_valid():
                raise CustomDetailedError(
                    message='Invalid device data',
                    error_reason='validation_failed',
                    code='device_validation_error',
                    stastatus_codetus=status.HTTP_400_BAD_REQUEST
                )
            
            device = serializer.save()
            
            return Response(
                {
                    'success': True,
                    'message': 'Device updated successfully',
                    'data': DeviceDetailSerializer(
                        device,
                        context={'request': request}
                    ).data
                },
                status=status.HTTP_200_OK
            )
        except CustomDetailedError:
            raise
        except Exception as e:
            raise CustomDetailedError(
                message='Failed to update device',
                error_reason='update_device_failed',
                code='device_update_error',
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR
            )
    
    @extend_schema(
        request=DeviceTrustSerializer,
        responses=DeviceTrustResponseWrapper,
        description="Trust this device by verifying password. Updates device name and sets is_trusted=True.",
        parameters=[
            OpenApiParameter(
                name='id',
                location=OpenApiParameter.PATH,
                type=OpenApiTypes.UUID,
                description='Device UUID'
            )
        ],
        tags=['devices']
    )
    @action(detail=True, methods=['post'], permission_classes=[IsAuthenticated])
    def trust(self, request, pk=None):
        """Trust a device by verifying password and setting device name."""
        try:
            user = request.user
            
            # Get the device
            try:
                device = Device.objects.get(
                    id=pk,
                    user=user,
                    is_deleted=False
                )
            except Device.DoesNotExist:
                raise CustomDetailedError(
                    message='Device not found',
                    error_reason='device_not_found',
                    code='device_not_found',
                    status_code=status.HTTP_404_NOT_FOUND
                )
            
            # Check if already trusted
            if device.is_trusted:
                raise CustomDetailedError(
                    message='Device is already trusted',
                    error_reason='device_already_trusted',
                    code='device_already_trusted',
                    status_code=status.HTTP_400_BAD_REQUEST
                )
            
            # Validate password and device name
            serializer = DeviceTrustSerializer(
                data=request.data,
                context={'request': request}
            )
            
            if not serializer.is_valid():
                errors_msg = serializer.errors.get('password', serializer.errors.get('device_name', ['Validation failed'])[0])
                if isinstance(errors_msg, list):
                    errors_msg = errors_msg[0]
                
                raise CustomDetailedError(
                    message=str(errors_msg),
                    error_reason='trust_validation_failed',
                    code='trust_validation_error',
                    status_code=status.HTTP_400_BAD_REQUEST
                )
            
            # Update device: only update name if provided
            device_name = serializer.validated_data.get('device_name')
            
            # If device doesn't have a name and user isn't providing one, raise error
            if not device.device_name and (not device_name or not device_name.strip()):
                raise CustomDetailedError(
                    message='Device must have a name before being trusted',
                    error_reason='device_name_required',
                    code='device_name_required',
                    status_code=status.HTTP_400_BAD_REQUEST
                )
            
            # Update name only if provided
            if device_name and device_name.strip():
                device.device_name = device_name.strip()
            
            device.is_trusted = True
            device.trusted_at = timezone.now()
            device.save(update_fields=['device_name', 'is_trusted', 'trusted_at'])
            
            response_serializer = DeviceTrustResponseSerializer(device)
            
            return Response(
                {
                    'success': True,
                    'message': 'Device trusted successfully',
                    'data': {
                        'device': response_serializer.data
                    }
                },
                status=status.HTTP_200_OK
            )
        except CustomDetailedError:
            raise
        except Exception as e:
            raise CustomDetailedError(
                message='Failed to trust device',
                error_reason='trust_device_failed',
                code='device_trust_error',
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR
            )
    
    @extend_schema(
        request=DeviceUntrustSerializer,
        responses=DeviceUntrustResponseSerializer,
        description="Untrust device by verifying password. Optionally logout all sessions from this device.",
        parameters=[
            OpenApiParameter(
                name='id',
                location=OpenApiParameter.PATH,
                type=OpenApiTypes.UUID,
                description='Device UUID'
            )
        ],
        tags=['devices']
    )
    @action(detail=True, methods=['post'], permission_classes=[IsAuthenticated])
    def untrust(self, request, pk=None):
        """Untrust a device by verifying password. Optionally logout all sessions."""
        try:
            user = request.user
            
            # Get the device
            try:
                device = Device.objects.get(
                    id=pk,
                    user=user,
                    is_deleted=False
                )
            except Device.DoesNotExist:
                raise CustomDetailedError(
                    message='Device not found',
                    error_reason='device_not_found',
                    code='device_not_found',
                    status_code=status.HTTP_404_NOT_FOUND
                )
            
            # Check if already untrusted
            if not device.is_trusted:
                raise CustomDetailedError(
                    message='Device is already untrusted',
                    error_reason='device_already_untrusted',
                    code='device_already_untrusted',
                    status_code=status.HTTP_400_BAD_REQUEST
                )
            
            # Validate password
            serializer = DeviceUntrustSerializer(
                data=request.data,
                context={'request': request}
            )
            
            if not serializer.is_valid():
                errors_msg = serializer.errors.get('password', ['Validation failed'])[0]
                if isinstance(errors_msg, list):
                    errors_msg = errors_msg[0]
                
                raise CustomDetailedError(
                    message=str(errors_msg),
                    error_reason='untrust_validation_failed',
                    code='untrust_validation_error',
                    status_code=status.HTTP_400_BAD_REQUEST
                )
            
            # Get logout flag (optional)
            logout_all = serializer.validated_data.get('logout_all_sessions', False)
            revoked_count = 0
            
            # If logout_all_sessions is True, revoke all sessions for this device
            if logout_all:
                current_session_id = request.auth.get('session_id')

                now = timezone.now()
                sessions = Session.objects.filter(device=device, status='active').exclude(id=current_session_id)
                revoked_count = sessions.update(
                    status='revoked',
                    revoke_reason='device_untrusted',
                    status_changed_at=now
                )
            
            # Untrust the device
            device.is_trusted = False
            device.trusted_at = None
            device.save(update_fields=['is_trusted', 'trusted_at'])
            
            message = 'Device untrusted successfully'
            if logout_all and revoked_count > 0:
                message = f'Device untrusted successfully. {revoked_count} session(s) logged out.'
            
            return Response(
                {
                    'success': True,
                    'message': message,
                    'data': {
                        'device_id': str(device.id),
                        'is_trusted': device.is_trusted,
                        'sessions_revoked': revoked_count
                    }
                },
                status=status.HTTP_200_OK
            )
        except CustomDetailedError:
            raise
        except Exception as e:
            raise CustomDetailedError(
                message='Failed to untrust device',
                error_reason='untrust_device_failed',
                code='device_untrust_error',
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR
            )
    
    @extend_schema(
        responses=DeviceSessionsResponseSerializer,
        description="Get all sessions for a specific device.",
        parameters=[
            OpenApiParameter(
                name='id',
                location=OpenApiParameter.PATH,
                type=OpenApiTypes.UUID,
                description='Device UUID'
            )
        ],
        tags=['devices']
    )
    @action(detail=True, methods=['get'], permission_classes=[IsAuthenticated])
    def sessions(self, request, pk=None):
        """Get all sessions for a specific device."""
        try:
            user = request.user
            
            # Get the device
            try:
                device = Device.objects.get(
                    id=pk,
                    user=user,
                    is_deleted=False
                )
            except Device.DoesNotExist:
                raise CustomDetailedError(
                    message='Device not found',
                    error_reason='device_not_found',
                    code='device_not_found',
                    status_code=status.HTTP_404_NOT_FOUND
                )
            
            # Get all sessions for this device
            sessions = device.sessions.filter(status='active').order_by('-last_activity')
            
            return Response(
                {
                    'success': True,
                    'message': 'Device sessions retrieved successfully',
                    'data': {
                        'device_id': str(device.id),
                        'session_count': sessions.count(),
                        'sessions': [
                            {
                                'id': str(s.id),
                                'user_email': s.user.email,
                                'status': s.status,
                                'location': s.location,
                                'last_activity': s.last_activity.isoformat(),
                                'created_at': s.created_at.isoformat(),
                                'refresh_token_expires_at': s.refresh_token_expires_at.isoformat()
                            }
                            for s in sessions
                        ]
                    }
                },
                status=status.HTTP_200_OK
            )
        except CustomDetailedError:
            raise
        except Exception as e:
            raise CustomDetailedError(
                message='Failed to retrieve device sessions',
                error_reason='fetch_device_sessions_failed',
                code='device_sessions_fetch_error',
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR
            )
