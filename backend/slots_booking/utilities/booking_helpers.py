"""
Booking business logic utilities.

Handles:
- Atomic booking creation with SELECT FOR UPDATE (double-booking prevention)
- Payment expiry (lazy check + threading.Timer)
- Booking cancellation with slot revert
- Status transitions with validation
"""

import logging
import threading
from datetime import timedelta

from django.db import transaction
from django.template.loader import render_to_string
from django.utils import timezone

from accounts.exceptions import CustomDetailedError
from rest_framework import status

logger = logging.getLogger(__name__)


def create_booking_atomic(customer, slot_id):
    """
    Atomically create a booking for a slot.
    
    Uses SELECT FOR UPDATE to prevent double booking:
    - Acquires a row-level lock on the slot
    - Validates slot is 'open'
    - Creates booking + updates slot state in one transaction
    - Second concurrent request blocks until first commits, then sees state='pending'
    
    Args:
        customer: User instance (the customer booking)
        slot_id: UUID of the SlotInstance to book
    
    Returns:
        Booking instance
    
    Raises:
        CustomDetailedError if slot unavailable, past date, self-booking, etc.
    """
    from slots_booking.models import SlotInstance, Booking
    
    with transaction.atomic():
        # Row-level lock — blocks other transactions
        try:
            slot = SlotInstance.objects.select_for_update().get(id=slot_id)
        except SlotInstance.DoesNotExist:
            raise CustomDetailedError(
                message='Slot not found.',
                error_reason='slot_not_found',
                status_code=status.HTTP_404_NOT_FOUND,
            )
        
        # Validate slot is open
        if slot.state != 'open':
            state_messages = {
                'pending': 'This slot is already being booked by another customer.',
                'booked': 'This slot is already booked.',
                'blocked': 'This slot is blocked by the owner.',
                'elapsed': 'This slot has already passed.',
            }
            raise CustomDetailedError(
                message=state_messages.get(slot.state, 'Slot is not available.'),
                error_reason='slot_not_available',
                status_code=status.HTTP_409_CONFLICT,
                extra_data={'current_state': slot.state},
            )
        
        # Prevent owner self-booking
        if customer == slot.futsal.owner:
            raise CustomDetailedError(
                message='You cannot book your own futsal.',
                error_reason='self_booking',
                status_code=status.HTTP_403_FORBIDDEN,
            )
        
        # Create booking
        booking = Booking.objects.create(
            slot=slot,
            customer=customer,
            futsal=slot.futsal,
            status='pending',
            booking_date=slot.date,
            final_price=slot.price,
        )
        
        # Lock the slot
        slot.state = 'pending'
        slot.save(update_fields=['state', 'updated_at'])
    
    # Outside transaction: send notifications async
    from slots_booking.utilities.notification_helpers import notify_booking_event
    notify_booking_event(booking, 'booking_created')
    
    logger.info(f"[Booking] Created {booking.id} — {customer.email} → {slot.futsal.name} {slot.date} {slot.start_time}")
    return booking


def create_manual_booking(owner, slot_id, customer_name=None):
    """
    Create a manual/walk-in booking by the owner.
    Goes directly to 'booked' status — no payment flow.
    
    Args:
        owner: User instance (the futsal owner)
        slot_id: UUID of the SlotInstance
        customer_name: optional walk-in customer name (stored in cancellation_reason as note)
    
    Returns:
        Booking instance
    """
    from slots_booking.models import SlotInstance, Booking
    
    with transaction.atomic():
        try:
            slot = SlotInstance.objects.select_for_update().get(id=slot_id)
        except SlotInstance.DoesNotExist:
            raise CustomDetailedError(
                message='Slot not found.',
                error_reason='slot_not_found',
                status_code=status.HTTP_404_NOT_FOUND,
            )
        
        # Verify ownership
        if slot.futsal.owner != owner:
            raise CustomDetailedError(
                message='You can only create manual bookings for your own futsal.',
                error_reason='not_owner',
                status_code=status.HTTP_403_FORBIDDEN,
            )
        
        if slot.state != 'open':
            raise CustomDetailedError(
                message='Slot is not available for booking.',
                error_reason='slot_not_available',
                status_code=status.HTTP_409_CONFLICT,
            )
        
        booking = Booking.objects.create(
            slot=slot,
            customer=None,
            futsal=slot.futsal,
            status='booked',
            booking_date=slot.date,
            final_price=slot.price,
            is_manual=True,
        )
        
        slot.state = 'booked'
        slot.save(update_fields=['state', 'updated_at'])
    
    logger.info(f"[Booking] Manual booking {booking.id} — {owner.email} for {slot.date} {slot.start_time}")
    return booking


def cancel_booking(booking, cancelled_by, reason=''):
    """
    Cancel a booking and revert slot to 'open'.
    
    Args:
        booking: Booking instance
        cancelled_by: 'owner', 'customer', or 'system'
        reason: optional cancellation reason
    """
    with transaction.atomic():
        booking.status = 'cancelled'
        booking.cancelled_by = cancelled_by
        booking.cancellation_reason = reason
        booking.save(update_fields=['status', 'cancelled_by', 'cancellation_reason', 'updated_at'])
        
        # Revert slot
        slot = booking.slot
        slot.state = 'open'
        slot.save(update_fields=['state', 'updated_at'])
    
    # Notify
    from slots_booking.utilities.notification_helpers import notify_booking_event
    notify_booking_event(booking, 'booking_cancelled')

    def _send_cancellation_email():
        from accounts.utilities.django_email_helpers import send_email_django_async

        customer_email = booking.customer.email if booking.customer else None
        owner_email = booking.futsal.owner.email if booking.futsal and booking.futsal.owner else None
        recipient_email = customer_email if cancelled_by == 'owner' else owner_email
        if not recipient_email:
            return

        html = render_to_string('slots_booking/cancellation_notification.html', {
            'booking': booking,
            'cancelled_by': cancelled_by,
            'reason': reason,
            'recipient_is_customer': cancelled_by == 'owner',
            'recipient_is_owner': cancelled_by == 'customer',
            'refund_note': 'No refund will be issued for the minimum payment.' if cancelled_by == 'customer' else 'If a minimum payment was collected, please handle the refund manually and keep the reference for records.',
        })
        subject = f'Booking cancelled: {booking.futsal.name} on {booking.booking_date}'
        send_email_django_async(subject, html, recipient_email)

    transaction.on_commit(_send_cancellation_email)
    
    logger.info(f"[Booking] Cancelled {booking.id} by {cancelled_by}: {reason}")


def accept_booking(booking):
    """Accept a pending booking → booked."""
    if booking.status != 'pending':
        raise CustomDetailedError(
            message=f'Cannot accept a booking in "{booking.status}" status.',
            error_reason='invalid_status_transition',
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    
    with transaction.atomic():
        booking.status = 'booked'
        booking.save(update_fields=['status', 'updated_at'])
        
        booking.slot.state = 'booked'
        booking.slot.save(update_fields=['state', 'updated_at'])
    
    from slots_booking.utilities.notification_helpers import notify_booking_event
    notify_booking_event(booking, 'booking_accepted')
    
    logger.info(f"[Booking] Accepted {booking.id}")


def request_payment(booking, amount):
    """
    Set booking to payment_requested.
    Starts 30-minute expiry timer.
    """
    if booking.status != 'pending':
        raise CustomDetailedError(
            message=f'Cannot request payment for a booking in "{booking.status}" status.',
            error_reason='invalid_status_transition',
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    
    booking.status = 'payment_requested'
    booking.payment_min_amount = amount
    booking.expires_at = timezone.now() + timedelta(minutes=30)
    booking.save(update_fields=['status', 'payment_min_amount', 'expires_at', 'updated_at'])
    
    from slots_booking.utilities.notification_helpers import notify_booking_event
    notify_booking_event(booking, 'payment_requested')
    
    # Schedule expiry timer (backup — lazy check is primary)
    _schedule_payment_expiry(booking)
    
    logger.info(f"[Booking] Payment requested for {booking.id}: Rs.{amount}, expires at {booking.expires_at}")


def verify_payment(booking, verified_by_user):
    """Verify payment → booked."""
    if booking.status != 'payment_requested':
        raise CustomDetailedError(
            message='Booking is not in payment_requested status.',
            error_reason='invalid_status_transition',
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    
    # Check that payment record exists
    if not hasattr(booking, 'payment_record') or booking.payment_record is None:
        try:
            booking.payment_record
        except Exception:
            raise CustomDetailedError(
                message='No payment submission found for this booking.',
                error_reason='no_payment_record',
                status_code=status.HTTP_400_BAD_REQUEST,
            )
    
    with transaction.atomic():
        booking.status = 'booked'
        booking.expires_at = None  # Clear expiry
        booking.save(update_fields=['status', 'expires_at', 'updated_at'])
        
        booking.slot.state = 'booked'
        booking.slot.save(update_fields=['state', 'updated_at'])
        
        # Mark payment as verified
        payment = booking.payment_record
        payment.verified_at = timezone.now()
        payment.verified_by = verified_by_user
        payment.save(update_fields=['verified_at', 'verified_by'])
    
    from slots_booking.utilities.notification_helpers import notify_booking_event
    notify_booking_event(booking, 'payment_verified')
    
    logger.info(f"[Booking] Payment verified for {booking.id} by {verified_by_user.email}")


def reject_booking(booking, reason=''):
    """Reject/cancel booking by owner."""
    if booking.status not in ('pending', 'payment_requested'):
        raise CustomDetailedError(
            message=f'Cannot reject a booking in "{booking.status}" status.',
            error_reason='invalid_status_transition',
            status_code=status.HTTP_400_BAD_REQUEST,
        )
    
    cancel_booking(booking, cancelled_by='owner', reason=reason)


def check_and_expire_booking(booking):
    """
    Lazy expiry check — called on slot/booking queries.
    If payment_requested and expired and no payment submitted → auto-cancel.
    
    Returns True if expired and cancelled, False otherwise.
    """
    if (
        booking.status == 'payment_requested'
        and booking.expires_at
        and timezone.now() > booking.expires_at
    ):
        # Check if payment was submitted
        try:
            if booking.payment_record:
                return False  # Payment submitted, don't expire
        except Exception:
            pass  # No payment record
        
        cancel_booking(booking, cancelled_by='system', reason='Payment window expired (30 minutes)')
        
        # Send specific expiry notification
        from slots_booking.utilities.notification_helpers import notify_booking_event
        notify_booking_event(booking, 'booking_expired')
        
        logger.info(f"[Booking] Auto-expired {booking.id}")
        return True
    
    return False


def check_all_expired_bookings():
    """
    Batch check for expired bookings.
    Called by cron management command as backup.
    """
    from slots_booking.models import Booking
    
    expired_bookings = Booking.objects.filter(
        status='payment_requested',
        expires_at__lt=timezone.now(),
    ).select_related('slot', 'futsal', 'customer', 'futsal__owner')
    
    count = 0
    for booking in expired_bookings:
        # Check if payment was submitted
        try:
            if booking.payment_record:
                continue  # Payment submitted, don't expire
        except Exception:
            pass
        
        cancel_booking(booking, cancelled_by='system', reason='Payment window expired (30 minutes)')
        from slots_booking.utilities.notification_helpers import notify_booking_event
        notify_booking_event(booking, 'booking_expired')
        count += 1
    
    if count:
        logger.info(f"[Expiry] Auto-expired {count} bookings")
    
    return count


def _schedule_payment_expiry(booking):
    """
    Schedule a threading.Timer to expire the booking after 30 minutes.
    This is a backup — the lazy check is the primary mechanism.
    The timer also triggers push notifications on expiry.
    """
    def _expire():
        from slots_booking.models import Booking
        try:
            b = Booking.objects.select_related(
                'slot', 'futsal', 'customer', 'futsal__owner'
            ).get(id=booking.id)
            check_and_expire_booking(b)
        except Booking.DoesNotExist:
            pass
        except Exception as e:
            logger.error(f"[Expiry Timer] Error: {e}")
    
    timer = threading.Timer(1800, _expire)  # 30 minutes
    timer.daemon = True
    timer.start()
    logger.debug(f"[Expiry Timer] Scheduled for booking {booking.id}")
