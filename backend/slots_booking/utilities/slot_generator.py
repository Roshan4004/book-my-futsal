"""
Slot generation engine.

Generates 1-hour SlotInstances from WeeklySchedule for active futsals.
Window: [tomorrow, tomorrow+6] — always 7 future days, never today.

Functions:
    generate_slots_for_futsal(futsal, target_date)  — Generate slots for one futsal on one date
    daily_slot_cron()                                — Daily job: generate day+7, cleanup past
    generate_initial_slots(futsal)                   — One-shot: generate full 7-day window for new futsal
"""

import logging
from datetime import date, datetime, time, timedelta

from django.db.models import Q

from futsal.models import Futsal
from slots_booking.models import SlotInstance, Closure

logger = logging.getLogger(__name__)

# Day mapping: Python weekday() → our 0=Sun format
# Python: 0=Mon, 1=Tue, 2=Wed, 3=Thu, 4=Fri, 5=Sat, 6=Sun
# Ours:   0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat
PYTHON_TO_OUR_DAY = {
    0: 1,  # Mon → 1
    1: 2,  # Tue → 2
    2: 3,  # Wed → 3
    3: 4,  # Thu → 4
    4: 5,  # Fri → 5
    5: 6,  # Sat → 6
    6: 0,  # Sun → 0
}

# Day names for email formatting
DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']


def generate_slots_for_futsal(futsal, target_date):
    """
    Generate 1-hour SlotInstances for a single futsal on a single date.
    
    Steps:
    1. Get the WeeklySchedule for the target_date's day_of_week
    2. Skip if day is inactive
    3. Get applicable closures (one-time + recurring)
    4. Generate 1-hour slots from opening_time to closing_time
    5. Mark overlapping closure slots as 'blocked'
    
    Uses bulk_create with ignore_conflicts=True for idempotency.
    
    Args:
        futsal: Futsal instance (with prefetched weekly_schedules)
        target_date: date object
    
    Returns:
        dict: {
            'created': int,
            'open': int,
            'blocked': int,
            'slots': list of created SlotInstance objects
        }
    """
    our_day = PYTHON_TO_OUR_DAY[target_date.weekday()]
    
    # 1. Get schedule for this day
    try:
        schedule = futsal.weekly_schedules.get(day_of_week=our_day)
    except Exception:
        logger.debug(f"[{futsal.name}] No schedule for day {our_day} on {target_date}")
        return {'created': 0, 'open': 0, 'blocked': 0, 'slots': []}
    
    if not schedule.is_active:
        logger.debug(f"[{futsal.name}] Day {our_day} is inactive, skipping {target_date}")
        return {'created': 0, 'open': 0, 'blocked': 0, 'slots': []}
    
    # 2. Get effective price (day override > futsal default)
    price = schedule.get_effective_price()
    if price is None:
        logger.warning(f"[{futsal.name}] No price set for day {our_day}, skipping {target_date}")
        return {'created': 0, 'open': 0, 'blocked': 0, 'slots': []}
    
    # 3. Get closures for this date
    closures = list(Closure.objects.filter(
        futsal=futsal,
        is_active=True,
    ).filter(
        Q(is_recurring=False, closure_date=target_date) |
        Q(is_recurring=True, day_of_week=our_day)
    ))
    
    # Check for full-day closure
    full_day_closure = next(
        (c for c in closures if c.start_time is None and c.end_time is None),
        None
    )
    if full_day_closure:
        logger.info(f"[{futsal.name}] Full day closure on {target_date}, skipping")
        return {'created': 0, 'open': 0, 'blocked': 0, 'slots': []}
    
    # Intra-day closures only (for overlap checking)
    intraday_closures = [c for c in closures if c.start_time and c.end_time]
    
    # 4. Generate 1-hour slots
    current_time = schedule.opening_time
    slots_to_create = []
    open_count = 0
    blocked_count = 0
    
    while current_time < schedule.closing_time:
        end_time = (datetime.combine(date.min, current_time) + timedelta(hours=1)).time()
        
        # Don't create partial slots
        if end_time > schedule.closing_time:
            break
        
        # 5. Check if this slot overlaps any intra-day closure
        is_blocked = False
        block_reason = ''
        for closure in intraday_closures:
            if closure.start_time < end_time and closure.end_time > current_time:
                is_blocked = True
                block_reason = closure.reason or 'Blocked by owner'
                break
        
        if is_blocked:
            blocked_count += 1
        else:
            open_count += 1
        
        slots_to_create.append(SlotInstance(
            futsal=futsal,
            date=target_date,
            start_time=current_time,
            end_time=end_time,
            price=price,
            state='blocked' if is_blocked else 'open',
            blocked_reason=block_reason,
        ))
        
        current_time = end_time
    
    if slots_to_create:
        created = SlotInstance.objects.bulk_create(
            slots_to_create,
            ignore_conflicts=True,
        )
        logger.info(
            f"[{futsal.name}] Generated {len(created)} slots for {target_date} "
            f"({open_count} open, {blocked_count} blocked)"
        )
        return {
            'created': len(created),
            'open': open_count,
            'blocked': blocked_count,
            'slots': slots_to_create,
        }
    
    return {'created': 0, 'open': 0, 'blocked': 0, 'slots': []}


def daily_slot_cron():
    """
    Daily cron job — run at midnight via system crontab or Django management command.
    
    Window: [tomorrow, tomorrow+6] — always 7 future days.
    
    Actions:
    1. Generate slots for ALL days in [tomorrow, tomorrow+6] that are missing
       (uses ignore_conflicts so existing slots are untouched)
    2. Clean up past non-booked slots (date < today)
    3. Mark elapsed booked slots as completed
    4. Send email notification for newly created slots
    
    This handles the case where cron missed runs — it backfills all gaps.
    """
    today = date.today()
    tomorrow = today + timedelta(days=1)
    
    logger.info(f"[Cron] Starting daily slot generation for window {tomorrow} to {tomorrow + timedelta(days=6)}")
    
    # Get all active futsals
    active_futsals = Futsal.objects.filter(
        is_onboarding_complete=True,
        publish_status='active',
    ).prefetch_related('weekly_schedules')
    
    total_created = 0
    for futsal in active_futsals:
        # Generate slots for ALL 7 days in the window (idempotent — ignore_conflicts)
        for offset in range(7):
            target_date = tomorrow + timedelta(days=offset)
            result = generate_slots_for_futsal(futsal, target_date)
            total_created += result['created']
            
            # Send daily email only for the furthest day (newly extended window)
            if offset == 6 and result['created'] > 0:
                _send_daily_slot_email_async(futsal, target_date, result)
    
    logger.info(f"[Cron] Generated {total_created} slots across {active_futsals.count()} futsals")
    
    # Cleanup: delete past non-booked/non-completed slots
    deleted_count, _ = SlotInstance.objects.filter(
        date__lt=today,
        state__in=['open', 'pending', 'blocked', 'elapsed'],
    ).exclude(
        bookings__isnull=False  # Keep any slot that has a booking
    ).delete()
    
    if deleted_count:
        logger.info(f"[Cron] Cleaned up {deleted_count} past non-booked slots")
        
    # Mark elapsed booked slots as completed (both booking AND slot)
    from slots_booking.models import Booking
    booked_past = Booking.objects.filter(
        status='booked',
        slot__date__lt=today,
    )
    completed_count = booked_past.count()
    if completed_count:
        # Mark the slots as completed
        slot_ids = list(booked_past.values_list('slot_id', flat=True))
        SlotInstance.objects.filter(
            pk__in=slot_ids,
            state='booked',
        ).update(state='completed')
        # Mark the bookings as completed
        booked_past.update(status='completed')
        logger.info(f"[Cron] Marked {completed_count} past bookings and their slots as completed")
    
    return total_created


def generate_initial_slots(futsal):
    """
    Generate the full 7-day window of slots for a newly activated futsal.
    Called asynchronously from the go-live endpoint via threading.Thread.
    
    Window: [tomorrow, tomorrow+6] — 7 days, starting from TOMORROW.
    Never generates today's slots to avoid creating elapsed time slots.
    
    After generation, sends a summary email to the owner.
    
    Args:
        futsal: Futsal instance (must be active + onboarding complete)
    """
    today = date.today()
    tomorrow = today + timedelta(days=1)
    total_created = 0
    all_results = {}  # date → result dict
    
    logger.info(f"[InitialSlots] Generating 7-day window (from {tomorrow}) for {futsal.name}")
    
    # Prefetch schedules for efficiency
    if not hasattr(futsal, '_prefetched_objects_cache') or 'weekly_schedules' not in futsal._prefetched_objects_cache:
        futsal = Futsal.objects.prefetch_related('weekly_schedules').get(pk=futsal.pk)
    
    for offset in range(7):
        target_date = tomorrow + timedelta(days=offset)
        result = generate_slots_for_futsal(futsal, target_date)
        total_created += result['created']
        all_results[target_date] = result
    
    logger.info(f"[InitialSlots] Done — {total_created} slots created for {futsal.name}")
    
    # Send initial summary email (async within async — already in background thread)
    _send_initial_slot_email(futsal, all_results)
    
    return total_created


# ─────────────────────────────────────────────────────────
# Email Helpers
# ─────────────────────────────────────────────────────────

def _format_time(t):
    """Format time as '6 AM', '2 PM', etc."""
    hour = t.hour
    if hour == 0:
        return '12 AM'
    elif hour < 12:
        return f'{hour} AM'
    elif hour == 12:
        return '12 PM'
    else:
        return f'{hour - 12} PM'


def _merge_slot_ranges(slots):
    """
    Merge consecutive same-state slots into ranges.
    
    Input:  [6-7 open, 7-8 open, 8-9 open, 9-10 blocked, 10-11 blocked, 11-12 open]
    Output: [('6 AM - 9 AM', 'open', 3), ('9 AM - 11 AM', 'blocked', 2), ('11 AM - 12 PM', 'open', 1)]
    """
    if not slots:
        return []
    
    # Sort by start_time
    sorted_slots = sorted(slots, key=lambda s: s.start_time)
    
    merged = []
    current_start = sorted_slots[0].start_time
    current_end = sorted_slots[0].end_time
    current_state = sorted_slots[0].state
    current_count = 1
    
    for slot in sorted_slots[1:]:
        if slot.state == current_state and slot.start_time == current_end:
            # Extend the range
            current_end = slot.end_time
            current_count += 1
        else:
            # Save current range, start new one
            merged.append({
                'range': f"{_format_time(current_start)} – {_format_time(current_end)}",
                'state': current_state,
                'slots': current_count,
            })
            current_start = slot.start_time
            current_end = slot.end_time
            current_state = slot.state
            current_count = 1
    
    # Don't forget the last range
    merged.append({
        'range': f"{_format_time(current_start)} – {_format_time(current_end)}",
        'state': current_state,
        'slots': current_count,
    })
    
    return merged


def _build_day_summary_text(target_date, result):
    """Build a text summary for one day's slots."""
    if result['created'] == 0:
        return f"  {target_date.strftime('%A, %b %d')}: Closed / No schedule\n"
    
    merged = _merge_slot_ranges(result['slots'])
    lines = [f"  {target_date.strftime('%A, %b %d')} ({result['open']} open, {result['blocked']} blocked):"]
    for entry in merged:
        icon = '🟢' if entry['state'] == 'open' else '🔴'
        lines.append(f"    {icon} {entry['range']} — {entry['state'].capitalize()} ({entry['slots']} slot{'s' if entry['slots'] > 1 else ''})")
    
    return '\n'.join(lines) + '\n'


def _send_daily_slot_email_async(futsal, target_date, result):
    """Send async email to futsal contact about new day's slots being generated."""
    import threading
    
    def _send():
        try:
            import datetime as dt
            from django.template.loader import render_to_string
            from accounts.utilities.django_email_helpers import send_email_django
            
            day_summary = _build_day_summary_text(target_date, result)
            merged_ranges = _merge_slot_ranges(result['slots'])
            
            context = {
                'futsal_name': futsal.name,
                'owner_name': futsal.owner.full_name or futsal.owner.email,
                'target_date': target_date.strftime('%A, %B %d, %Y'),
                'total_slots': result['created'],
                'open_slots': result['open'],
                'blocked_slots': result['blocked'],
                'merged_ranges': merged_ranges,
                'day_summary': day_summary,
            }
            
            html = render_to_string('slots_booking/emails/daily_slots.html', context)
            subject = f"📅 New slots open: {target_date.strftime('%A, %b %d')} — {futsal.name}"
            
            # Send to futsal contact email via Django SMTP
            recipient = futsal.contact_email or futsal.owner.email
            send_email_django(subject, html, recipient)
            logger.info(f"[SlotEmail] Daily email sent to {recipient} for {target_date}")
            
        except Exception as e:
            logger.error(f"[SlotEmail] Failed to send daily email: {e}")
    
    thread = threading.Thread(target=_send, daemon=True)
    thread.start()


def _send_initial_slot_email(futsal, all_results):
    """
    Send summary email to futsal contact after initial slot generation.
    Already running in a background thread from generate_initial_slots,
    so this is synchronous (no extra thread needed).
    """
    try:
        import datetime as dt
        from django.template.loader import render_to_string
        from accounts.utilities.django_email_helpers import send_email_django
        
        # Build summary for all 7 days
        total_open = 0
        total_blocked = 0
        total_created = 0
        day_summaries = []
        
        for target_date in sorted(all_results.keys()):
            result = all_results[target_date]
            total_open += result['open']
            total_blocked += result['blocked']
            total_created += result['created']
            
            if result['created'] > 0:
                merged = _merge_slot_ranges(result['slots'])
                day_summaries.append({
                    'date': target_date.strftime('%A, %B %d'),
                    'date_short': target_date.strftime('%a, %b %d'),
                    'open': result['open'],
                    'blocked': result['blocked'],
                    'total': result['created'],
                    'ranges': merged,
                })
            else:
                day_summaries.append({
                    'date': target_date.strftime('%A, %B %d'),
                    'date_short': target_date.strftime('%a, %b %d'),
                    'open': 0,
                    'blocked': 0,
                    'total': 0,
                    'ranges': [],
                    'closed': True,
                })
        
        context = {
            'futsal_name': futsal.name,
            'owner_name': futsal.owner.full_name or futsal.owner.email,
            'total_slots': total_created,
            'total_open': total_open,
            'total_blocked': total_blocked,
            'day_summaries': day_summaries,
        }
        
        html = render_to_string('slots_booking/emails/initial_slots.html', context)
        subject = f"🎉 Your futsal is live! — {futsal.name}"
        
        # Send to futsal contact email via Django SMTP
        recipient = futsal.contact_email or futsal.owner.email
        send_email_django(subject, html, recipient)
        logger.info(f"[SlotEmail] Initial summary email sent to {recipient}")
        
    except Exception as e:
        logger.error(f"[SlotEmail] Failed to send initial email: {e}")
