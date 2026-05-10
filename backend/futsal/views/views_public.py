"""
Public-facing futsal endpoints for authenticated customers.

Endpoints:
    GET /futsal/explore/homepage/       — Hottest 4 + Featured 3
    GET /futsal/explore/search/?q=      — Search with filters + pagination
    GET /futsal/explore/{id}/detail/    — Full futsal detail page data
"""

import logging
from django.db.models import Q
from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from drf_spectacular.utils import extend_schema, OpenApiParameter, OpenApiTypes, extend_schema_view

from futsal.models import Futsal
from futsal.serializers.public_serializers import (
    FutsalCardSerializer,
    FutsalDetailSerializer,
    HomepageResponseSerializer,
    SearchResponseSerializer,
)

logger = logging.getLogger(__name__)


@extend_schema_view(
    homepage=extend_schema(tags=['Futsal (Explore)']),
    search=extend_schema(tags=['Futsal (Explore)']),
    futsal_detail=extend_schema(tags=['Futsal (Explore)']),
)
class PublicFutsalViewSet(viewsets.ViewSet):
    """
    Authenticated endpoints for customers to browse futsals.
    Protected by JWT — only logged-in users can see listings.
    """
    permission_classes = [permissions.IsAuthenticated]

    def _active_futsals(self):
        """Base queryset: only active, onboarding-complete futsals."""
        return Futsal.objects.filter(
            publish_status='active',
            is_onboarding_complete=True,
        )

    @extend_schema(
        summary="Homepage data",
        description=(
            "Returns hottest courts (top 4 by avg_rating) and "
            "featured courts (3 newest) for the customer homepage."
        ),
        responses={200: HomepageResponseSerializer},
    )
    @action(detail=False, methods=['get'], url_path='homepage')
    def homepage(self, request):
        """Homepage: hottest 4 + featured 3 + platform stats."""
        from django.contrib.auth import get_user_model
        from django.db.models import Avg
        from slots_booking.models import Booking

        qs = self._active_futsals()

        hottest = list(qs.order_by('-avg_rating', '-total_reviews')[:4])
        featured = list(qs.order_by('-created_at')[:3])

        # Platform stats
        User = get_user_model()
        total_courts = qs.count()
        total_customers = User.objects.filter(role='user').count()
        total_bookings = Booking.objects.filter(status__in=['booked', 'completed']).count()
        platform_avg = qs.exclude(avg_rating=0).aggregate(avg=Avg('avg_rating'))['avg']

        return Response({
            'success': True,
            'message': 'Homepage data loaded.',
            'data': {
                'hottest': FutsalCardSerializer(hottest, many=True).data,
                'featured': FutsalCardSerializer(featured, many=True).data,
                'stats': {
                    'total_courts': total_courts,
                    'total_customers': total_customers,
                    'total_bookings': total_bookings,
                    'avg_rating': round(platform_avg, 1) if platform_avg else 0,
                },
            }
        })

    @extend_schema(
        summary="Search & filter futsals",
        description=(
            "Search active futsals with filters, sorting, and pagination.\n\n"
            "**Sort:** rating (default), price_asc, price_desc, reviews, popular, newest\n"
            "**Filters:** available (today/tomorrow/YYYY-MM-DD), no_advance, price_min, price_max, has_reviews\n"
            "**Pagination:** page (1-indexed), 10 results per page"
        ),
        parameters=[
            OpenApiParameter('q', OpenApiTypes.STR, OpenApiParameter.QUERY, required=False),
            OpenApiParameter('sort', OpenApiTypes.STR, OpenApiParameter.QUERY, required=False),
            OpenApiParameter('available', OpenApiTypes.STR, OpenApiParameter.QUERY, required=False),
            OpenApiParameter('no_advance', OpenApiTypes.BOOL, OpenApiParameter.QUERY, required=False),
            OpenApiParameter('price_min', OpenApiTypes.NUMBER, OpenApiParameter.QUERY, required=False),
            OpenApiParameter('price_max', OpenApiTypes.NUMBER, OpenApiParameter.QUERY, required=False),
            OpenApiParameter('has_reviews', OpenApiTypes.BOOL, OpenApiParameter.QUERY, required=False),
            OpenApiParameter('page', OpenApiTypes.INT, OpenApiParameter.QUERY, required=False),
        ],
        responses={200: SearchResponseSerializer},
    )
    @action(detail=False, methods=['get'], url_path='search')
    def search(self, request):
        """Search futsals with filters, sorting, and pagination."""
        from datetime import date, datetime, timedelta
        from django.db.models import Count, Exists, OuterRef
        from django.utils import timezone
        from slots_booking.models import SlotInstance

        params = request.query_params
        q = params.get('q', '').strip()
        sort = params.get('sort', 'rating').strip()
        available = params.get('available', '').strip()
        no_advance = params.get('no_advance', '').lower() in ('true', '1')
        price_min = params.get('price_min', '')
        price_max = params.get('price_max', '')
        has_reviews = params.get('has_reviews', '').lower() in ('true', '1')
        page = max(int(params.get('page', 1)), 1) if params.get('page', '').isdigit() else 1

        PAGE_SIZE = 10
        qs = self._active_futsals()

        # ── Text search ──────────────────────────────────────
        if q:
            qs = qs.filter(Q(name__icontains=q) | Q(location__icontains=q))

        # ── Availability filter ──────────────────────────────
        if available:
            today = timezone.localdate()
            now_time = timezone.localtime().time()

            if available == 'today':
                target_date = today
            elif available == 'tomorrow':
                target_date = today + timedelta(days=1)
            else:
                try:
                    target_date = datetime.strptime(available, '%Y-%m-%d').date()
                except ValueError:
                    target_date = None

            if target_date:
                slot_filter = SlotInstance.objects.filter(
                    futsal=OuterRef('pk'),
                    date=target_date,
                    state='open',
                )
                # For today, only show slots that haven't started yet
                if target_date == today:
                    slot_filter = slot_filter.filter(start_time__gt=now_time)

                qs = qs.filter(Exists(slot_filter))

        # ── No advance payment ───────────────────────────────
        if no_advance:
            qs = qs.filter(min_booking_payment=0)

        # ── Price range ──────────────────────────────────────
        if price_min:
            try:
                qs = qs.filter(price_per_hour__gte=float(price_min))
            except ValueError:
                pass
        if price_max:
            try:
                qs = qs.filter(price_per_hour__lte=float(price_max))
            except ValueError:
                pass

        # ── Has reviews ──────────────────────────────────────
        if has_reviews:
            qs = qs.filter(total_reviews__gt=0)

        # ── Sorting ──────────────────────────────────────────
        SORT_MAP = {
            'rating': ['-avg_rating', '-total_reviews'],
            'price_asc': ['price_per_hour'],
            'price_desc': ['-price_per_hour'],
            'reviews': ['-total_reviews', '-avg_rating'],
            'newest': ['-created_at'],
        }

        if sort == 'popular':
            from slots_booking.models import Booking
            qs = qs.annotate(
                booking_count=Count(
                    'bookings',
                    filter=Q(bookings__status__in=['booked', 'completed']),
                )
            ).order_by('-booking_count', '-avg_rating')
        else:
            qs = qs.order_by(*SORT_MAP.get(sort, SORT_MAP['rating']))

        # ── Pagination ───────────────────────────────────────
        total = qs.count()
        start = (page - 1) * PAGE_SIZE
        results = list(qs[start:start + PAGE_SIZE])

        return Response({
            'success': True,
            'message': f'{total} court(s) found.',
            'data': {
                'results': FutsalCardSerializer(results, many=True).data,
                'total': total,
                'page': page,
                'page_size': PAGE_SIZE,
                'has_next': (start + PAGE_SIZE) < total,
            }
        })

    @extend_schema(
        summary="Futsal detail",
        description="Full detail page data for a single futsal: info, gallery, schedule, user's last booking.",
    )
    @action(detail=True, methods=['get'], url_path='detail')
    def futsal_detail(self, request, pk=None):
        """Full futsal detail for the customer detail page."""
        from accounts.exceptions import CustomDetailedError
        try:
            futsal = self._active_futsals().get(pk=pk)
        except Futsal.DoesNotExist:
            raise CustomDetailedError(
                message='Futsal not found or not active.',
                error_reason='futsal_not_found',
                status_code=status.HTTP_404_NOT_FOUND,
            )

        return Response({
            'success': True,
            'message': 'Futsal detail loaded.',
            'data': FutsalDetailSerializer(futsal, context={'request': request}).data,
        })
