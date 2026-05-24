"""
Lazy elapsed slot marker.

Called at read-time (not cron) to mark slots whose time has passed as 'elapsed'.
Uses a single bulk UPDATE — negligible overhead on reads.

Rules:
  - Past dates: ALL non-completed, non-booked slots → elapsed
  - Today: slots where start_time <= now → elapsed
  - Future dates: no change

Only updates open, pending, blocked slots. Booked/completed are untouched.
"""

from datetime import date, datetime
from django.utils import timezone
from django.db.models import Q

from slots_booking.models import SlotInstance

import logging
logger = logging.getLogger(__name__)


def mark_elapsed_slots(futsal_id, query_date):
    """
    Lazily mark passed slots as 'elapsed' for a given futsal and date.
    
    Called before returning slot data from any endpoint.
    Uses a single UPDATE query — fast and idempotent.
    
    Returns the number of slots updated.
    """
    today = date.today()
    
    # Future date — nothing to do
    if query_date > today:
        return 0
    
    # Base filter: this futsal, this date, only markable states
    base_q = Q(
        futsal_id=futsal_id,
        date=query_date,
        state__in=['open', 'pending', 'blocked'],
    )
    
    if query_date < today:
        # Past date: mark ALL non-booked/completed slots as elapsed
        count = SlotInstance.objects.filter(base_q).update(
            state='elapsed',
            blocked_reason='',
        )
    else:
        # Today: mark slots where start_time < now + 1 hour
        # (prevent bookings for imminent slots)
        from datetime import datetime, timedelta
        now_dt = timezone.localtime()
        cutoff_dt = now_dt + timedelta(hours=1)
        cutoff = cutoff_dt.time()
        # Handle midnight wraparound: if cutoff crosses midnight, mark all remaining
        if cutoff < now_dt.time():
            count = SlotInstance.objects.filter(base_q).update(state='elapsed')
        else:
            count = SlotInstance.objects.filter(
                base_q,
                start_time__lt=cutoff,
            ).update(state='elapsed')
    
    if count > 0:
        logger.info(f"[ElapsedMarker] Marked {count} slot(s) as elapsed for futsal {futsal_id} on {query_date}")
    
    return count
