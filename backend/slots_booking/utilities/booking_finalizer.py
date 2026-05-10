"""
Lazy booking status finalizer.

Called at read-time to auto-complete or auto-cancel bookings whose slot time
has already passed. Uses bulk queries — negligible overhead on reads.

Rules (when slot end_time < now for today, or date < today):
  - booked → completed
  - pending → cancelled (by system, reason: auto-expired)
  - payment_requested → cancelled (by system, reason: auto-expired)
  - cancelled / completed → untouched

Also releases the slot back to 'open' for auto-cancelled bookings
(pending/payment_requested) so the slot shows correctly as elapsed
(the elapsed_marker handles that separately).

Sends async email notification to the futsal owner for any auto-cancelled
bookings that were pending (owner missed them).
"""

import threading
from datetime import date
from django.db.models import Q
from django.utils import timezone

from slots_booking.models import Booking, SlotInstance

import logging
logger = logging.getLogger(__name__)


def finalize_elapsed_bookings(futsal_id, query_date):
    """
    Lazily finalize bookings for elapsed slots.
    
    Called before returning booking/slot data from dashboard endpoints.
    Uses targeted queries — fast and idempotent.
    
    Returns dict with counts: {completed, cancelled}.
    """
    today = date.today()
    now_time = timezone.localtime().time()
    
    result = {'completed': 0, 'cancelled': 0}
    
    # ── Build the time condition ──────────────────────────
    # For past dates: ALL bookings on that date
    # For today: bookings on slots where end_time <= now
    if query_date > today:
        return result  # Future — nothing to do

    if query_date < today:
        # Past date: all slots have ended
        elapsed_booking_q = Q(futsal_id=futsal_id, booking_date=query_date)
    else:
        # Today: only slots that have already ended
        elapsed_slot_ids = list(
            SlotInstance.objects.filter(
                futsal_id=futsal_id,
                date=today,
                end_time__lte=now_time,
            ).values_list('id', flat=True)
        )
        if not elapsed_slot_ids:
            return result
        elapsed_booking_q = Q(futsal_id=futsal_id, slot_id__in=elapsed_slot_ids)

    # ── 1. booked → completed ────────────────────────────
    # Fetch before bulk update so we can send notifications
    completed_bookings = list(
        Booking.objects.filter(
            elapsed_booking_q,
            status='booked',
        ).select_related('slot', 'futsal', 'customer', 'futsal__owner')
    )

    if completed_bookings:
        completed_ids = [b.pk for b in completed_bookings]
        result['completed'] = Booking.objects.filter(
            pk__in=completed_ids,
        ).update(status='completed')

        # Also mark the slots as completed
        completed_slot_ids = [b.slot_id for b in completed_bookings]
        SlotInstance.objects.filter(
            pk__in=completed_slot_ids,
            state='booked',
        ).update(state='completed')

        # Send completion notifications (async)
        _notify_completed_async(completed_bookings)

    # ── 2. pending / payment_requested → cancelled ───────
    auto_cancel_bookings = list(
        Booking.objects.filter(
            elapsed_booking_q,
            status__in=['pending', 'payment_requested'],
        ).select_related('slot', 'futsal', 'customer')
    )

    if auto_cancel_bookings:
        cancel_ids = [b.pk for b in auto_cancel_bookings]
        result['cancelled'] = Booking.objects.filter(
            pk__in=cancel_ids,
        ).update(
            status='cancelled',
            cancelled_by='system',
            cancellation_reason='Auto-cancelled: slot time has passed.',
        )

        # Release the slots back (so elapsed marker can handle them)
        slot_ids_to_release = [b.slot_id for b in auto_cancel_bookings]
        SlotInstance.objects.filter(
            pk__in=slot_ids_to_release,
            state__in=['pending', 'booked'],
        ).update(state='open')

        # ── Send async email notification to owner ─────────────
        _notify_owner_cancelled_async(auto_cancel_bookings)

    if result['completed'] or result['cancelled']:
        logger.info(
            f"[BookingFinalizer] futsal={futsal_id} date={query_date}: "
            f"{result['completed']} completed, {result['cancelled']} auto-cancelled"
        )

    return result


def _notify_completed_async(bookings):
    """
    Create in-app notifications for auto-completed bookings.
    Notifies both customer and owner.
    """
    if not bookings:
        return

    def _send():
        try:
            from slots_booking.utilities.notification_helpers import create_notification

            for b in bookings:
                futsal_name = b.futsal.name
                slot_info = f"{b.booking_date.strftime('%b %d')} {b.slot.start_time.strftime('%I:%M %p')}"

                # Notify customer (if not a walk-in)
                if b.customer:
                    create_notification(
                        user=b.customer,
                        notification_type='booking_completed',
                        title='Booking completed',
                        message=f'Your booking at {futsal_name} on {slot_info} has been completed. Hope you enjoyed your game!',
                        booking=b,
                        category='success',
                    )

                # Notify owner
                customer_name = b.customer.full_name if b.customer else 'Walk-in'
                create_notification(
                    user=b.futsal.owner,
                    notification_type='booking_completed',
                    title='Booking completed',
                    message=f'Booking by {customer_name} on {slot_info} has been auto-completed.',
                    booking=b,
                    category='success',
                )
        except Exception as e:
            logger.error(f"[BookingFinalizer] Failed to send completion notifications: {e}")

    thread = threading.Thread(target=_send, daemon=True)
    thread.start()


def _notify_owner_cancelled_async(bookings):
    """
    Send a single notification email to the futsal owner listing
    all auto-cancelled bookings. Runs in a background thread.
    """
    if not bookings:
        return

    def _send():
        try:
            from accounts.utilities.django_email_helpers import send_email_django

            futsal = bookings[0].futsal
            email = futsal.contact_email
            if not email:
                return

            # Build the list of cancelled bookings
            rows = ''
            for b in bookings:
                customer = b.customer.full_name if b.customer else 'Walk-in'
                slot_time = f"{b.slot.start_time.strftime('%I:%M %p')} – {b.slot.end_time.strftime('%I:%M %p')}"
                rows += f"""
                <tr>
                    <td style="padding:8px 12px;border-bottom:1px solid #f0f0f0;">{customer}</td>
                    <td style="padding:8px 12px;border-bottom:1px solid #f0f0f0;">{b.booking_date}</td>
                    <td style="padding:8px 12px;border-bottom:1px solid #f0f0f0;">{slot_time}</td>
                    <td style="padding:8px 12px;border-bottom:1px solid #f0f0f0;">Rs. {b.final_price}</td>
                </tr>"""

            html = f"""
            <div style="font-family:sans-serif;max-width:600px;margin:0 auto;padding:20px;">
                <h2 style="color:#d97706;">⚠️ Auto-Cancelled Bookings</h2>
                <p style="color:#666;">The following <strong>{len(bookings)}</strong> booking(s) at 
                <strong>{futsal.name}</strong> were auto-cancelled because no action was taken 
                before the slot time passed.</p>
                <table style="width:100%;border-collapse:collapse;margin:16px 0;">
                    <thead>
                        <tr style="background:#f9fafb;">
                            <th style="padding:8px 12px;text-align:left;font-size:13px;color:#888;">Customer</th>
                            <th style="padding:8px 12px;text-align:left;font-size:13px;color:#888;">Date</th>
                            <th style="padding:8px 12px;text-align:left;font-size:13px;color:#888;">Time</th>
                            <th style="padding:8px 12px;text-align:left;font-size:13px;color:#888;">Price</th>
                        </tr>
                    </thead>
                    <tbody>{rows}</tbody>
                </table>
                <p style="color:#999;font-size:12px;">These bookings were pending/awaiting payment and expired automatically.
                Please ensure you review incoming bookings promptly.</p>
                <p style="color:#059669;font-weight:bold;font-size:13px;">— BookMyFutsal System</p>
            </div>"""

            send_email_django(
                subject=f"⚠️ {len(bookings)} booking(s) auto-cancelled — {futsal.name}",
                html_content=html,
                recipient_email=email,
            )
            logger.info(f"[BookingFinalizer] Sent auto-cancel notification to {email} ({len(bookings)} bookings)")
        except Exception as e:
            logger.error(f"[BookingFinalizer] Failed to send notification: {e}")

    thread = threading.Thread(target=_send, daemon=True)
    thread.start()
