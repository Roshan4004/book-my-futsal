from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from drf_spectacular.utils import extend_schema, OpenApiParameter, OpenApiTypes, extend_schema_view

from slots_booking.models import Notification, FCMToken
from slots_booking.serializers.notification_serializers import (
    NotificationSerializer, FCMTokenRegisterSerializer, NotificationListResponseSerializer
)


@extend_schema_view(
    list=extend_schema(tags=['Notifications']),
    mark_read=extend_schema(tags=['Notifications']),
    mark_all_read=extend_schema(tags=['Notifications']),
    register_device=extend_schema(tags=['Notifications']),
)
class NotificationViewSet(viewsets.GenericViewSet):
    """
    API for users to view and manage their in-app notifications,
    and register their devices for FCM push notifications.
    """
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = NotificationSerializer
    queryset = Notification.objects.none()
    
    def get_queryset(self):
        return Notification.objects.filter(user=self.request.user)

    @extend_schema(
        summary="List notifications",
        description="Get user's notifications. Supports ?unread=true to filter.",
        parameters=[
            OpenApiParameter("unread", OpenApiTypes.BOOL, OpenApiParameter.QUERY, description="Filter for only unread notifications")
        ],
        responses={200: NotificationListResponseSerializer}
    )
    def list(self, request):
        """List notifications for the current user."""
        queryset = self.get_queryset()
        
        unread_count = queryset.filter(is_read=False).count()
        
        if request.query_params.get('unread', '').lower() == 'true':
            queryset = queryset.filter(is_read=False)
            
        notifications = NotificationSerializer(queryset, many=True).data
        
        return Response({
            'success': True,
            'message': 'Notifications fetched.',
            'data': {
                'notifications': notifications,
                'total': len(notifications),
                'unread_count': unread_count
            }
        })

    @extend_schema(
        summary="Mark notification as read",
        description="Mark a specific notification as read.",
        responses={200: NotificationSerializer}
    )
    @action(detail=True, methods=['patch'], url_path='read')
    def mark_read(self, request, pk=None):
        """Mark a notification as read."""
        notification = self.get_object()
        
        if not notification.is_read:
            notification.is_read = True
            notification.save(update_fields=['is_read'])
            
        return Response({
            'success': True,
            'message': 'Notification marked as read.',
            'data': NotificationSerializer(notification).data
        })

    @extend_schema(
        summary="Mark all notifications as read",
        description="Mark all of the user's notifications as read.",
        responses={200: {"type": "object", "properties": {"success": {"type": "boolean"}, "message": {"type": "string"}}}}
    )
    @action(detail=False, methods=['patch'], url_path='read-all')
    def mark_all_read(self, request):
        """Mark all notifications as read."""
        updated = self.get_queryset().filter(is_read=False).update(is_read=True)
        
        return Response({
            'success': True,
            'message': f'Marked {updated} notifications as read.'
        })

    @extend_schema(
        summary="Register device for push notifications",
        description="Register an FCM token to receive push notifications on this device.",
        request=FCMTokenRegisterSerializer,
        responses={200: {"type": "object", "properties": {"success": {"type": "boolean"}, "message": {"type": "string"}}}}
    )
    @action(detail=False, methods=['post'], url_path='register-device')
    def register_device(self, request):
        """Register an FCM token."""
        serializer = FCMTokenRegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        
        token = serializer.validated_data['token']
        device_info = serializer.validated_data.get('device_info', '')
        
        # We use update_or_create so if the token exists (e.g. from another user logging in on same device),
        # we just reassign it to the current user and make it active again.
        fcm_token, created = FCMToken.objects.update_or_create(
            token=token,
            defaults={
                'user': request.user,
                'device_info': device_info,
                'is_active': True
            }
        )
        
        action_word = "registered" if created else "updated"
        return Response({
            'success': True,
            'message': f'Device successfully {action_word} for push notifications.'
        })
