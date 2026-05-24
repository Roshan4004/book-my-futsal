from django.utils import timezone
from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from drf_spectacular.utils import extend_schema, OpenApiParameter, OpenApiTypes, extend_schema_view
from django.db.models import Avg, Count

from slots_booking.models import Review, ReviewReply, Booking
from futsal.models import Futsal
from slots_booking.serializers.review_serializers import (
    ReviewSerializer, ReviewCreateUpdateSerializer, ReviewReplyCreateSerializer,
    ReviewPinSerializer, ReviewListResponseSerializer, ReviewDetailResponseSerializer
)
from accounts.exceptions import CustomDetailedError


@extend_schema_view(
    list_for_futsal=extend_schema(tags=['Reviews (Public)']),
    create_or_update=extend_schema(tags=['Reviews (Customer)']),
)
class ReviewViewSet(viewsets.GenericViewSet):
    """
    API for customers to create/update reviews and for anyone to list reviews.
    """
    # Public can list, authenticated can create/update
    permission_classes = [permissions.IsAuthenticatedOrReadOnly]
    serializer_class = ReviewSerializer
    queryset = Review.objects.none()
    
    def get_queryset(self):
        return Review.objects.select_related('customer', 'reply', 'reply__owner').all()
    
    @extend_schema(
        summary="List reviews for a futsal",
        description="Publicly list reviews for a specific futsal.",
        parameters=[
            OpenApiParameter("futsal_id", OpenApiTypes.UUID, OpenApiParameter.PATH, description="Futsal UUID")
        ],
        responses={200: ReviewListResponseSerializer}
    )
    @action(detail=False, methods=['get'], url_path='futsal/(?P<futsal_id>[^/.]+)')
    def list_for_futsal(self, request, futsal_id=None):
        """List reviews for a given futsal."""
        queryset = self.get_queryset().filter(futsal_id=futsal_id)
        
        # Calculate stats
        total = queryset.count()
        avg_rating = queryset.aggregate(Avg('rating'))['rating__avg']
        
        # Apply sorting: pinned first, then by created_at
        queryset = queryset.order_by('-is_pinned', '-created_at')
        
        reviews = ReviewSerializer(queryset, many=True, context={'request': request}).data
        
        # Build review eligibility info for authenticated users
        eligibility = None
        if request.user and request.user.is_authenticated:
            latest_booking = Booking.objects.filter(
                futsal_id=futsal_id,
                customer=request.user,
                status='completed',
            ).order_by('-booking_date', '-slot__start_time').first()
            
            existing_review = Review.objects.filter(
                futsal_id=futsal_id,
                customer=request.user,
            ).first()
            
            has_completed = latest_booking is not None
            
            eligibility = {
                'can_review': has_completed and not existing_review,
                'can_edit': has_completed and existing_review is not None,
                'has_reviewed': existing_review is not None,
                'window_expired': False,
                'existing_review_id': str(existing_review.id) if existing_review else None,
                'latest_booking_date': latest_booking.booking_date.isoformat() if latest_booking else None,
            }
        
        return Response({
            'success': True,
            'message': 'Reviews fetched successfully.',
            'data': {
                'reviews': reviews,
                'total': total,
                'average_rating': round(avg_rating, 1) if avg_rating else None,
                'review_eligibility': eligibility,
            }
        })

    @extend_schema(
        summary="Create or update a review",
        description="Create a new review or update an existing one if the user has a completed booking.",
        request=ReviewCreateUpdateSerializer,
        responses={200: ReviewDetailResponseSerializer}
    )
    @action(detail=False, methods=['post'], url_path='create')
    def create_or_update(self, request):
        """Create or update a review."""
        serializer = ReviewCreateUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        
        futsal_id = serializer.validated_data['futsal_id']
        rating = serializer.validated_data['rating']
        review_text = serializer.validated_data.get('review_text', '')
        
        # Check for completed booking
        latest_booking = Booking.objects.filter(
            futsal_id=futsal_id,
            customer=request.user,
            status='completed'
        ).order_by('-booking_date', '-slot__start_time').first()
        
        if not latest_booking:
            raise CustomDetailedError(
                message='You must have at least one completed booking at this futsal to leave a review.',
                error_reason='no_completed_booking',
                status_code=status.HTTP_403_FORBIDDEN
            )
            
        # Try to find existing review
        try:
            review = Review.objects.get(futsal_id=futsal_id, customer=request.user)

            review.rating = rating
            review.review_text = review_text
            review.booking = latest_booking  # Update to latest booking
            review.save()
            message = 'Review updated successfully.'

            # Notify owner about the update
            from slots_booking.utilities.notification_helpers import notify_booking_event
            notify_booking_event(latest_booking, 'review_updated')
            
        except Review.DoesNotExist:
            review = Review.objects.create(
                futsal_id=futsal_id,
                customer=request.user,
                booking=latest_booking,
                rating=rating,
                review_text=review_text
            )
            message = 'Review created successfully.'
            
            # Notify owner
            from slots_booking.utilities.notification_helpers import notify_booking_event
            notify_booking_event(latest_booking, 'new_review')
            
        # Lazy-update futsal's cached avg_rating and total_reviews
        futsal = Futsal.objects.get(pk=futsal_id)
        stats = Review.objects.filter(futsal_id=futsal_id).aggregate(
            avg=Avg('rating'),
            cnt=Count('id'),
        )
        futsal.avg_rating = round(stats['avg'] or 0, 2)
        futsal.total_reviews = stats['cnt'] or 0
        futsal.save(update_fields=['avg_rating', 'total_reviews', 'updated_at'])

        return Response({
            'success': True,
            'message': message,
            'data': ReviewSerializer(review).data
        })


@extend_schema_view(
    list=extend_schema(tags=['Reviews (Owner)']),
    reply=extend_schema(tags=['Reviews (Owner)']),
    pin=extend_schema(tags=['Reviews (Owner)']),
)
class OwnerReviewViewSet(viewsets.GenericViewSet):
    """
    API for owners to reply to reviews and pin/unpin them.
    """
    permission_classes = [permissions.IsAuthenticated]
    serializer_class = ReviewSerializer
    queryset = Review.objects.none()
    
    def get_queryset(self):
        if not hasattr(self.request.user, 'futsal'):
            return Review.objects.none()
        return Review.objects.filter(futsal__owner=self.request.user).select_related('customer', 'reply', 'reply__owner')
        
    def check_futsal_ownership(self):
        if not self.request.user.is_owner() or not hasattr(self.request.user, 'futsal'):
            raise CustomDetailedError(
                message='You must be an owner with a registered futsal.',
                error_reason='futsal_required',
                status_code=status.HTTP_403_FORBIDDEN
            )

    @extend_schema(
        summary="List all reviews for owner's futsal",
        description="List all reviews for the owner's futsal.",
        responses={200: ReviewListResponseSerializer}
    )
    def list(self, request):
        """List all reviews for owner's futsal."""
        self.check_futsal_ownership()
        queryset = self.get_queryset()
        
        # Calculate stats
        total = queryset.count()
        avg_rating = queryset.aggregate(Avg('rating'))['rating__avg']
        
        # Sort by pinned first, then by created_at
        queryset = queryset.order_by('-is_pinned', '-created_at')
        
        reviews = ReviewSerializer(queryset, many=True, context={'request': request}).data
        
        return Response({
            'success': True,
            'message': 'Reviews fetched successfully.',
            'data': {
                'reviews': reviews,
                'total': total,
                'average_rating': round(avg_rating, 1) if avg_rating else None,
            }
        })

    @extend_schema(
        summary="Reply to a review",
        description="Add or update an owner reply to a customer review.",
        request=ReviewReplyCreateSerializer,
        responses={200: ReviewDetailResponseSerializer}
    )
    @action(detail=True, methods=['post'])
    def reply(self, request, pk=None):
        """Owner replies to a review."""
        self.check_futsal_ownership()
        review = self.get_object()
        
        serializer = ReviewReplyCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        
        reply, created = ReviewReply.objects.update_or_create(
            review=review,
            defaults={
                'owner': request.user,
                'reply_text': serializer.validated_data['reply_text']
            }
        )
        
        return Response({
            'success': True,
            'message': 'Reply added successfully.',
            'data': ReviewSerializer(review).data
        })

    @extend_schema(
        summary="Pin/Unpin a review",
        description="Pin a helpful review to the top of the list.",
        request=ReviewPinSerializer,
        responses={200: ReviewDetailResponseSerializer}
    )
    @action(detail=True, methods=['patch'])
    def pin(self, request, pk=None):
        """Pin or unpin a review."""
        self.check_futsal_ownership()
        review = self.get_object()
        
        serializer = ReviewPinSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        
        review.is_pinned = serializer.validated_data['is_pinned']
        review.save(update_fields=['is_pinned'])
        
        action_word = "pinned" if review.is_pinned else "unpinned"
        return Response({
            'success': True,
            'message': f'Review {action_word} successfully.',
            'data': ReviewSerializer(review).data
        })
