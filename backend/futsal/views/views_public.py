"""
Public-facing futsal endpoints for authenticated customers.

Endpoints:
    GET /futsal/explore/homepage/   — Hottest 4 + Featured 3
    GET /futsal/explore/search/?q=  — Search by name/location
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
    HomepageResponseSerializer,
    SearchResponseSerializer,
)

logger = logging.getLogger(__name__)


@extend_schema_view(
    homepage=extend_schema(tags=['Futsal (Explore)']),
    search=extend_schema(tags=['Futsal (Explore)']),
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
        summary="Search futsals",
        description="Search active futsals by name or location. Max 10 results.",
        parameters=[
            OpenApiParameter(
                'q', OpenApiTypes.STR, OpenApiParameter.QUERY,
                description='Search query (court name or location)',
                required=False,
            ),
        ],
        responses={200: SearchResponseSerializer},
    )
    @action(detail=False, methods=['get'], url_path='search')
    def search(self, request):
        """Search futsals by name or location."""
        q = request.query_params.get('q', '').strip()

        qs = self._active_futsals()

        if q:
            qs = qs.filter(
                Q(name__icontains=q) | Q(location__icontains=q)
            )

        results = list(qs.order_by('-avg_rating')[:10])

        return Response({
            'success': True,
            'message': f'{len(results)} court(s) found.',
            'data': {
                'results': FutsalCardSerializer(results, many=True).data,
                'total': len(results),
            }
        })
