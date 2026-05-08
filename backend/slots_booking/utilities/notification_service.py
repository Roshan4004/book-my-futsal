"""
Notification Service — common interface for the entire project.

Usage:
    from slots_booking.utilities.notification_service import notify

    notify(
        user=some_user,
        notification_type='application_approved',
        category='success',
        title='Your application was approved!',
        message='Welcome aboard. You are now a futsal owner.',
    )

For ad-hoc / niche notifications where no specific type exists:
    notify(
        user=some_user,
        notification_type='general',
        category='info',
        title='System maintenance',
        message='We will be down for maintenance tonight.',
    )

`category` controls frontend color:
    info    → blue/neutral
    success → green
    warning → yellow/amber
    danger  → red
"""

import logging
from slots_booking.utilities.notification_helpers import create_notification, send_fcm_push

logger = logging.getLogger(__name__)


def notify(
    user,
    notification_type,
    title,
    message,
    category='info',
    booking=None,
    push=True,
    push_data=None,
):
    """
    Create an in-app notification and optionally send an FCM push.

    Args:
        user:               User instance (recipient)
        notification_type:  One of Notification.NOTIFICATION_TYPES values
        title:              Short notification title
        message:            Full notification message
        category:           'info' | 'success' | 'warning' | 'danger'
        booking:            Optional Booking instance to link
        push:               Whether to also send FCM push (default True)
        push_data:          Optional dict of extra FCM data payload
    
    Returns:
        Notification instance
    """
    from slots_booking.models import Notification

    notification = Notification.objects.create(
        user=user,
        notification_type=notification_type,
        category=category,
        title=title,
        message=message,
        related_booking=booking,
    )

    logger.info(f"[Notify] {notification_type} → {user.email}: {title}")

    if push:
        data = push_data or {}
        data.setdefault('type', notification_type)
        data.setdefault('category', category)
        data.setdefault('notification_id', str(notification.id))

        send_fcm_push(
            user=user,
            title=title,
            body=message,
            data=data,
        )

    return notification


def notify_admin_team(notification_type, title, message, category='info', push=True):
    """
    Send a notification to the first superuser (admin).
    Useful for events like new owner applications.

    Returns:
        Notification instance or None if no superuser found
    """
    from django.contrib.auth import get_user_model
    User = get_user_model()

    admin = User.objects.filter(is_superuser=True).first()
    if not admin:
        logger.warning(f"[Notify] No superuser found, skipping admin notification: {title}")
        return None

    return notify(
        user=admin,
        notification_type=notification_type,
        title=title,
        message=message,
        category=category,
        push=push,
    )
