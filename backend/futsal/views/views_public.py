"""
Public-facing futsal endpoints for authenticated customers.

Endpoints:
    GET /futsal/explore/homepage/       — Hottest 4 + Featured 3 + Near You
    GET /futsal/explore/search/?q=      — Search with filters + pagination + sort=nearest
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
        """Homepage: hottest 4 + featured 3 + near you (if lat/lng) + stats."""
        from django.contrib.auth import get_user_model
        from django.db.models import Avg
        from slots_booking.models import Booking
        from futsal.utilities.geocoding import haversine_km, geocode_futsal

        qs = self._active_futsals()

        hottest = list(qs.order_by('-avg_rating', '-total_reviews')[:4])
        featured = list(qs.order_by('-created_at')[:3])

        # Near You — optional, based on lat/lng query params
        near_you = []
        user_lat = request.query_params.get('lat')
        user_lng = request.query_params.get('lng')

        if user_lat and user_lng:
            try:
                user_lat, user_lng = float(user_lat), float(user_lng)
                geocoded = list(qs.filter(
                    latitude__isnull=False, longitude__isnull=False,
                ))

                # Lazy-geocode any futsals missing coords
                ungeo = list(qs.filter(
                    latitude__isnull=True, location__isnull=False,
                ).exclude(location=''))
                for f in ungeo:
                    if geocode_futsal(f):
                        geocoded.append(f)

                # Calculate distances and sort
                with_dist = []
                for f in geocoded:
                    dist = haversine_km(user_lat, user_lng, f.latitude, f.longitude)
                    with_dist.append((f, round(dist, 1)))

                with_dist.sort(key=lambda x: x[1])
                near_you = [
                    {**FutsalCardSerializer(f).data, 'distance_km': d}
                    for f, d in with_dist[:4]
                ]
            except (ValueError, TypeError):
                pass

        # Platform stats
        User = get_user_model()
        total_courts = qs.count()
        total_customers = User.objects.filter(role='user').count()
        total_bookings = Booking.objects.filter(status__in=['booked', 'completed']).count()
        platform_avg = qs.exclude(avg_rating=0).aggregate(avg=Avg('avg_rating'))['avg']

        data = {
            'hottest': FutsalCardSerializer(hottest, many=True).data,
            'featured': FutsalCardSerializer(featured, many=True).data,
            'stats': {
                'total_courts': total_courts,
                'total_customers': total_customers,
                'total_bookings': total_bookings,
                'avg_rating': round(platform_avg, 1) if platform_avg else 0,
            },
        }
        if near_you:
            data['near_you'] = near_you

        return Response({
            'success': True,
            'message': 'Homepage data loaded.',
            'data': data,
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
        from futsal.utilities.geocoding import haversine_km, geocode_futsal

        params = request.query_params
        q = params.get('q', '').strip()
        sort = params.get('sort', 'rating').strip()
        available = params.get('available', '').strip()
        no_advance = params.get('no_advance', '').lower() in ('true', '1')
        price_min = params.get('price_min', '')
        price_max = params.get('price_max', '')
        has_reviews = params.get('has_reviews', '').lower() in ('true', '1')
        page = max(int(params.get('page', 1)), 1) if params.get('page', '').isdigit() else 1
        user_lat = params.get('lat')
        user_lng = params.get('lng')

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

        # Handle 'nearest' sort separately (Python-side distance calc)
        if sort == 'nearest' and user_lat and user_lng:
            try:
                u_lat, u_lng = float(user_lat), float(user_lng)
                all_futsals = list(qs)

                # Lazy-geocode any missing coords
                for f in all_futsals:
                    if not f.latitude or not f.longitude:
                        geocode_futsal(f)

                # Calculate distances
                with_dist = []
                for f in all_futsals:
                    if f.latitude and f.longitude:
                        dist = haversine_km(u_lat, u_lng, f.latitude, f.longitude)
                    else:
                        dist = 99999  # No coords — push to end
                    with_dist.append((f, round(dist, 1)))

                with_dist.sort(key=lambda x: x[1])
                total = len(with_dist)
                start = (page - 1) * PAGE_SIZE
                page_results = with_dist[start:start + PAGE_SIZE]

                results_data = [
                    {**FutsalCardSerializer(f).data, 'distance_km': d}
                    for f, d in page_results
                ]

                return Response({
                    'success': True,
                    'message': f'{total} court(s) found.',
                    'data': {
                        'results': results_data,
                        'total': total,
                        'page': page,
                        'page_size': PAGE_SIZE,
                        'has_next': (start + PAGE_SIZE) < total,
                    }
                })
            except (ValueError, TypeError):
                pass  # Fall through to normal sorting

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

        # If lat/lng provided (but not sort=nearest), still include distance
        if user_lat and user_lng:
            try:
                u_lat, u_lng = float(user_lat), float(user_lng)
                results_data = []
                for f in results:
                    card = FutsalCardSerializer(f).data
                    if f.latitude and f.longitude:
                        card['distance_km'] = round(
                            haversine_km(u_lat, u_lng, f.latitude, f.longitude), 1
                        )
                    results_data.append(card)

                return Response({
                    'success': True,
                    'message': f'{total} court(s) found.',
                    'data': {
                        'results': results_data,
                        'total': total,
                        'page': page,
                        'page_size': PAGE_SIZE,
                        'has_next': (start + PAGE_SIZE) < total,
                    }
                })
            except (ValueError, TypeError):
                pass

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
