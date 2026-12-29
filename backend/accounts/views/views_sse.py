"""
Generic SSE (Server-Sent Events) stream for all authenticated users.

Endpoint: GET /accounts/sse/stream/?token=<jwt_access_token>

Role-aware change detection:
  - ALL users:  notifications
  - Owners:     slots + bookings (for their futsal)
  - Customers:  their personal bookings

Events:
  - event: connected              → initial handshake
  - event: notifications_changed  → new/updated notifications
  - event: slots_changed          → owner's futsal slot changes
  - event: bookings_changed       → booking changes (owner: all, customer: own)
  - event: heartbeat              → keep-alive
  - event: reconnect              → server-requested reconnect
"""

import time
import json
import logging
from datetime import date

from django.conf import settings
from django.http import JsonResponse, StreamingHttpResponse
from django.db.models import Max, Count, Q
from drf_spectacular.utils import extend_schema
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import AccessToken
from rest_framework_simplejwt.exceptions import TokenError

from accounts.models import User
from slots_booking.models import SlotInstance, Booking, Notification

logger = logging.getLogger(__name__)

CHECK_INTERVAL = 5       # seconds between DB checks
HEARTBEAT_INTERVAL = 25  # seconds between heartbeats
MAX_LIFETIME = 300       # 5 min max connection, then client reconnects


def _sse(event, data=None):
    """Format a single SSE message."""
    return f"event: {event}\ndata: {json.dumps(data or {})}\n\n"


def _auth(token_str):
    """Validate JWT access token. Returns User or None."""
    if not token_str:
        return None
    try:
        validated = AccessToken(token_str)
        user_id = validated.get('user_id')
        if not user_id:
            return None
        return User.objects.select_related('futsal').get(pk=user_id, is_active=True)
    except (TokenError, User.DoesNotExist, Exception) as e:
        logger.debug(f"SSE auth failed: {e}")
        return None


def _get_hashes(user):
    """
    Build change-detection hashes scoped to the user's role.
    Returns dict of {key: hash_string}.
    """
    hashes = {}

    # ── Notifications (all users) ─────────────────
    notif_agg = Notification.objects.filter(user=user).aggregate(
        latest=Max('created_at'),
        unread=Count('id', filter=Q(is_read=False)),
    )
    hashes['notifications'] = f"{notif_agg['latest'] or ''}-{notif_agg['unread']}"

    # ── Owner: futsal slots + all futsal bookings ─
    is_owner = user.is_owner() if hasattr(user, 'is_owner') else False
    futsal = getattr(user, 'futsal', None)

    if is_owner and futsal:
        today = date.today()
        slot_agg = SlotInstance.objects.filter(
            futsal=futsal, date__gte=today
        ).aggregate(
            latest=Max('updated_at'),
            total=Count('id'),
        )
        hashes['slots'] = f"{slot_agg['latest'] or ''}-{slot_agg['total']}"

        booking_agg = Booking.objects.filter(futsal=futsal).aggregate(
            latest=Max('updated_at'),
            total=Count('id'),
            pending=Count('id', filter=Q(status='pending')),
        )
        hashes['bookings'] = f"{booking_agg['latest'] or ''}-{booking_agg['total']}-{booking_agg['pending']}"
    else:
        # ── Customer: their own bookings + any slot changes (for live detail page) ──
        booking_agg = Booking.objects.filter(customer=user).aggregate(
            latest=Max('updated_at'),
            total=Count('id'),
        )
        hashes['bookings'] = f"{booking_agg['latest'] or ''}-{booking_agg['total']}"

        # Track slot changes on futsals the customer has active/recent bookings at
        today = date.today()
        relevant_futsal_ids = list(
            Booking.objects.filter(customer=user)
            .exclude(status='cancelled')
            .values_list('futsal_id', flat=True)
            .distinct()
        )
        if relevant_futsal_ids:
            slot_agg = SlotInstance.objects.filter(
                futsal_id__in=relevant_futsal_ids,
                date__gte=today,
            ).aggregate(
                latest=Max('updated_at'),
                total=Count('id'),
            )
        else:
            # No bookings yet — still track global slot changes (any futsal)
            slot_agg = SlotInstance.objects.filter(
                date__gte=today,
            ).aggregate(
                latest=Max('updated_at'),
                total=Count('id'),
            )
        hashes['slots'] = f"{slot_agg['latest'] or ''}-{slot_agg['total']}"

    return hashes


# Event name mapping: hash key → SSE event name
_EVENT_MAP = {
    'notifications': 'notifications_changed',
    'slots': 'slots_changed',
    'bookings': 'bookings_changed',
}


def sse_stream(request):
    """
    Generic SSE endpoint for all authenticated users.
    GET /accounts/sse/stream/?token=<access_token>
    """
    # Each open stream holds a worker, so small hosts turn this off and poll instead.
    if not settings.ENABLE_SSE:
        return JsonResponse({'message': 'Live stream is disabled'}, status=404)

    token = request.GET.get('token', '')
    user = _auth(token)

    if not user:
        def err():
            yield _sse('error', {'message': 'Authentication failed'})
        resp = StreamingHttpResponse(err(), content_type='text/event-stream')
        resp['Cache-Control'] = 'no-cache'
        resp.status_code = 401
        return resp

    is_owner = user.is_owner() if hasattr(user, 'is_owner') else False

    def stream():
        prev = _get_hashes(user)
        last_hb = time.time()
        t0 = time.time()

        yield _sse('connected', {
            'user_id': str(user.pk),
            'role': 'owner' if is_owner else 'customer',
        })

        while True:
            if time.time() - t0 > MAX_LIFETIME:
                yield _sse('reconnect', {'reason': 'max_lifetime'})
                return

            time.sleep(CHECK_INTERVAL)

            try:
                curr = _get_hashes(user)

                for key, event_name in _EVENT_MAP.items():
                    if key in curr and curr[key] != prev.get(key):
                        yield _sse(event_name, {'timestamp': time.time()})

                prev = curr

                now = time.time()
                if now - last_hb >= HEARTBEAT_INTERVAL:
                    yield _sse('heartbeat', {'t': now})
                    last_hb = now

            except GeneratorExit:
                logger.debug(f"SSE disconnect: {user.username}")
                return
            except Exception as e:
                logger.error(f"SSE error: {e}")
                yield _sse('error', {'message': 'Internal error'})
                return

    resp = StreamingHttpResponse(stream(), content_type='text/event-stream')
    resp['Cache-Control'] = 'no-cache'
    resp['X-Accel-Buffering'] = 'no'
    return resp


class LiveChangesView(APIView):
    """
    Polling alternative to the SSE stream.
    GET /accounts/sse/changes/

    Returns the same change hashes the stream compares. The client polls this and
    refetches only the parts whose hash changed.
    """
    permission_classes = [IsAuthenticated]

    @extend_schema(exclude=True)
    def get(self, request):
        return Response({'success': True, 'data': _get_hashes(request.user)})
