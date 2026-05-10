"""
Notification utilities for the booking system.

Handles:
- Creating in-app Notification records
- Sending FCM push notifications (via firebase-admin)
- Unified notify_booking_event() for all booking state transitions

All push notifications are sent asynchronously via threading.
"""

import logging
import threading

from django.conf import settings

logger = logging.getLogger(__name__)


def create_notification(user, notification_type, title, message, booking=None, category='info'):
    """
    Create an in-app notification record.
    
    Args:
        user: User instance (recipient)
        notification_type: one of Notification.NOTIFICATION_TYPES
        title: short title
        message: full message text
        booking: optional Booking instance to link
        category: 'info' | 'success' | 'warning' | 'danger' (frontend color)
    
    Returns:
        Notification instance
    """
    from slots_booking.models import Notification
    
    return Notification.objects.create(
        user=user,
        notification_type=notification_type,
        category=category,
        title=title,
        message=message,
        related_booking=booking,
    )


def send_fcm_push(user, title, body, data=None):
    """
    Send FCM push notification to all active devices of a user.
    Runs asynchronously via thread — caller does not wait.
    
    Args:
        user: User instance
        title: notification title
        body: notification body text
        data: optional dict of extra data (e.g., booking_id, type)
    """
    def _send():
        try:
            import firebase_admin
            from firebase_admin import messaging
            from slots_booking.models import FCMToken
            
            # Ensure Firebase is initialized
            _ensure_firebase_initialized()
            
            tokens = list(
                FCMToken.objects.filter(user=user, is_active=True)
                .values_list('token', flat=True)
            )
            
            if not tokens:
                logger.debug(f"[FCM] No active tokens for {user.email}, skipping push")
                return
            
            # Build the message
            notification = messaging.Notification(title=title, body=body)
            
            # Send to each token (multicast for multiple devices)
            if len(tokens) == 1:
                message = messaging.Message(
                    notification=notification,
                    data=data or {},
                    token=tokens[0],
                )
                messaging.send(message)
            else:
                message = messaging.MulticastMessage(
                    notification=notification,
                    data=data or {},
                    tokens=tokens,
                )
                response = messaging.send_each_for_multicast(message)
                
                # Deactivate invalid tokens
                for i, send_response in enumerate(response.responses):
                    if not send_response.success:
                        error = send_response.exception
                        if hasattr(error, 'code') and error.code in (
                            'NOT_FOUND', 'UNREGISTERED', 'INVALID_ARGUMENT'
                        ):
                            FCMToken.objects.filter(token=tokens[i]).update(is_active=False)
                            logger.info(f"[FCM] Deactivated stale token for {user.email}")
            
            logger.info(f"[FCM] Push sent to {user.email} ({len(tokens)} device(s))")
        
        except Exception as e:
            logger.error(f"[FCM] Push failed for {user.email}: {e}")
    
    thread = threading.Thread(target=_send, daemon=True)
    thread.start()


# Firebase initialization (singleton)
_firebase_initialized = False


def _ensure_firebase_initialized():
    """Initialize Firebase Admin SDK if not already done."""
    global _firebase_initialized
    if _firebase_initialized:
        return
    
    import firebase_admin
    from firebase_admin import credentials
    import os
    
    # Check if already initialized (e.g., by another thread)
    if firebase_admin._apps:
        _firebase_initialized = True
        return
    
    cred_path = os.path.join(settings.BASE_DIR.parent, 'firebase_details.json')
    if not os.path.exists(cred_path):
        logger.warning(f"[FCM] Firebase credentials not found at {cred_path}")
        raise FileNotFoundError(f"Firebase credentials not found: {cred_path}")
    
    cred = credentials.Certificate(cred_path)
    firebase_admin.initialize_app(cred)
    _firebase_initialized = True
    logger.info("[FCM] Firebase Admin SDK initialized")


def notify_booking_event(booking, event_type, extra_message=''):
    """
    Unified notification dispatcher for all booking events.
    Creates in-app notifications AND sends FCM push to relevant parties.
    
    Args:
        booking: Booking instance
        event_type: one of the Notification.NOTIFICATION_TYPES values
        extra_message: optional extra text appended to the message
    """
    config = _get_notification_config(booking, event_type, extra_message)
    if not config:
        logger.warning(f"[Notify] Unknown event type: {event_type}")
        return
    
    for target in config['targets']:
        user = target['user']
        if user is None:
            continue
        
        # In-app notification
        create_notification(
            user=user,
            notification_type=event_type,
            title=target['title'],
            message=target['message'],
            booking=booking,
            category=target.get('category', 'info'),
        )
        
        # FCM push (async)
        send_fcm_push(
            user=user,
            title=target['title'],
            body=target['push_body'],
            data={
                'type': event_type,
                'booking_id': str(booking.id),
                'futsal_id': str(booking.futsal_id),
            },
        )


def _get_notification_config(booking, event_type, extra_message=''):
    """
    Build notification content for each event type.
    Returns dict with 'targets' list, each having user, title, message, push_body.
    """
    customer = booking.customer
    owner = booking.futsal.owner
    futsal_name = booking.futsal.name
    slot_info = f"{booking.booking_date.strftime('%b %d')} {booking.slot.start_time.strftime('%I:%M %p')}"
    customer_name = customer.full_name if customer else 'Walk-in customer'
    
    configs = {
        'booking_created': {
            'targets': [
                {
                    'user': owner,
                    'title': f'📅 New booking: {customer_name}',
                    'message': f'{customer_name} booked a slot at {futsal_name} on {slot_info}. Please review and respond.',
                    'push_body': f'{customer_name} booked {slot_info}',
                    'category': 'info',
                },
            ],
        },
        'booking_accepted': {
            'targets': [
                {
                    'user': customer,
                    'title': f'✅ Booking confirmed!',
                    'message': f'Your booking at {futsal_name} on {slot_info} has been confirmed. See you there!',
                    'push_body': f'Booking at {futsal_name} confirmed!',
                    'category': 'success',
                },
            ],
        },
        'payment_requested': {
            'targets': [
                {
                    'user': customer,
                    'title': f'💳 Payment requested',
                    'message': (
                        f'{futsal_name} requires a minimum payment of Rs.{booking.payment_min_amount} '
                        f'for your slot on {slot_info}. Please submit payment within 30 minutes.'
                        + (f' {extra_message}' if extra_message else '')
                    ),
                    'push_body': f'Payment Rs.{booking.payment_min_amount} needed for {slot_info}',
                    'category': 'warning',
                },
            ],
        },
        'payment_submitted': {
            'targets': [
                {
                    'user': owner,
                    'title': f'💰 Payment submitted: {customer_name}',
                    'message': f'{customer_name} submitted payment for {slot_info}. Please verify.',
                    'push_body': f'{customer_name} submitted payment for {slot_info}',
                    'category': 'info',
                },
            ],
        },
        'payment_verified': {
            'targets': [
                {
                    'user': customer,
                    'title': f'✅ Payment verified!',
                    'message': f'Your payment for {futsal_name} on {slot_info} has been verified. Booking confirmed!',
                    'push_body': f'Payment verified — booking confirmed!',
                    'category': 'success',
                },
            ],
        },
        'booking_cancelled': {
            'targets': [],
        },
        'booking_expired': {
            'targets': [
                {
                    'user': customer,
                    'title': f'⏰ Booking expired',
                    'message': f'Your booking at {futsal_name} for {slot_info} was cancelled — payment window expired.',
                    'push_body': f'Booking expired — payment not submitted',
                    'category': 'warning',
                },
                {
                    'user': owner,
                    'title': f'⏰ Booking expired: {customer_name}',
                    'message': f'{customer_name}\'s booking for {slot_info} expired — payment not submitted. Slot is now open.',
                    'push_body': f'{customer_name}\'s booking expired',
                    'category': 'warning',
                },
            ],
        },
        'booking_completed': {
            'targets': [
                {
                    'user': customer,
                    'title': f'🏁 Booking completed!',
                    'message': f'Your session at {futsal_name} on {slot_info} is complete. Leave a review!',
                    'push_body': f'Session at {futsal_name} complete — leave a review!',
                    'category': 'success',
                },
            ],
        },
        'new_review': {
            'targets': [
                {
                    'user': owner,
                    'title': f'⭐ New review from {customer_name}',
                    'message': f'{customer_name} left a review for {futsal_name}.',
                    'push_body': f'New review from {customer_name}',
                    'category': 'info',
                },
            ],
        },
        'review_updated': {
            'targets': [
                {
                    'user': owner,
                    'title': f'✏️ Review updated by {customer_name}',
                    'message': f'{customer_name} updated their review for {futsal_name}.',
                    'push_body': f'Review updated by {customer_name}',
                    'category': 'info',
                },
            ],
        },
    }
    
    # Special handling for cancellation (notify the other party)
    if event_type == 'booking_cancelled':
        reason_text = f' Reason: {booking.cancellation_reason}' if booking.cancellation_reason else ''
        
        if booking.cancelled_by == 'customer':
            configs['booking_cancelled']['targets'] = [
                {
                    'user': owner,
                    'title': f'❌ Booking cancelled by {customer_name}',
                    'message': f'{customer_name} cancelled their booking for {slot_info}.{reason_text}',
                    'push_body': f'{customer_name} cancelled booking for {slot_info}',
                    'category': 'danger',
                },
            ]
        elif booking.cancelled_by == 'owner':
            configs['booking_cancelled']['targets'] = [
                {
                    'user': customer,
                    'title': f'❌ Booking cancelled',
                    'message': f'Your booking at {futsal_name} for {slot_info} was cancelled by the owner.{reason_text}',
                    'push_body': f'Booking at {futsal_name} cancelled',
                    'category': 'danger',
                },
            ]
        else:
            # System cancellation (expiry) — handled by booking_expired event
            pass
    
    return configs.get(event_type)
