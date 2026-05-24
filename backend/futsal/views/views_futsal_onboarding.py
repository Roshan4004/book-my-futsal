from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import extend_schema, OpenApiParameter
from drf_spectacular.types import OpenApiTypes
from django.db import transaction

from accounts.permissions import IsOwner
from accounts.exceptions import CustomDetailedError
from futsal.models import Futsal, FutsalImage, WeeklySchedule
from futsal.serializers.futsal_onboarding_serializers import (
    FutsalProfileSerializer,
    FutsalOnboardingUpdateSerializer,
    FutsalImageSerializer,
    FutsalImageAddSerializer,
    WeeklyScheduleSerializer,
    WeeklyScheduleBulkUpdateSerializer,
    FutsalProfileResponseSerializer,
    FutsalImageListResponseSerializer,
    FutsalImageAddResponseSerializer,
    WeeklyScheduleResponseSerializer,
    OnboardingCompleteResponseSerializer,
    GenericSuccessResponseSerializer,
    GenericErrorResponseSerializer,
)
from futsal.utilities.appwrite_futsal_helpers import delete_futsal_image_from_appwrite
from futsal.utilities.onboarding_validator import validate_onboarding


def _get_owner_futsal(user):
    """
    Get the Futsal record for the current owner.
    Raises CustomDetailedError if not found (shouldn't happen if approval flow is correct).
    """
    try:
        return Futsal.objects.prefetch_related('images', 'weekly_schedules').get(owner=user)
    except Futsal.DoesNotExist:
        raise CustomDetailedError(
            message='No futsal found for your account. Contact admin if you believe this is an error.',
            error_reason='no_futsal',
            status_code=status.HTTP_404_NOT_FOUND,
        )


class FutsalOnboardingViewSet(viewsets.ViewSet):
    """
    Futsal onboarding endpoints for owners.
    
    Endpoints:
    - GET    /futsal/me/profile/              — Get own futsal profile
    - PUT    /futsal/me/update/               — Full update futsal profile
    - PATCH  /futsal/me/update/               — Partial update futsal profile
    - GET    /futsal/me/onboarding-checklist/ — Get onboarding progress + current step
    - POST   /futsal/me/onboarding-complete/  — Validate & go live
    - GET    /futsal/me/images/               — List gallery images
    - POST   /futsal/me/images/add/           — Add gallery image (send Appwrite file_id)
    - DELETE /futsal/me/{id}/                 — Delete a gallery image
    - GET    /futsal/me/schedule/             — Get weekly schedule
    - PUT    /futsal/me/schedule/update/      — Bulk update weekly schedule
    """
    
    serializer_class = FutsalProfileSerializer  # Default for drf-spectacular
    
    # ─────────────────────────────────────────────────────────
    # Futsal Profile
    # ─────────────────────────────────────────────────────────
    
    @extend_schema(
        responses={200: FutsalProfileResponseSerializer},
        description="Get the owner's futsal profile with images and weekly schedule.",
        tags=['Futsal Onboarding'],
    )
    @action(detail=False, methods=['get'], url_path='', permission_classes=[IsAuthenticated, IsOwner])
    def profile(self, request):
        """Get own futsal profile."""
        futsal = _get_owner_futsal(request.user)
        
        return Response(
            {
                'success': True,
                'message': 'Futsal profile retrieved',
                'data': {
                    'futsal': FutsalProfileSerializer(futsal).data
                }
            },
            status=status.HTTP_200_OK
        )
    
    @extend_schema(
        request=FutsalOnboardingUpdateSerializer,
        responses={200: FutsalProfileResponseSerializer},
        description="Update the futsal profile. All fields are optional for partial updates.",
        tags=['Futsal Onboarding'],
    )
    @action(detail=False, methods=['put', 'patch'], url_path='update', permission_classes=[IsAuthenticated, IsOwner])
    def update_profile(self, request):
        """Update futsal profile (full or partial)."""
        futsal = _get_owner_futsal(request.user)
        
        serializer = FutsalOnboardingUpdateSerializer(
            futsal,
            data=request.data,
            partial=(request.method == 'PATCH')
        )
        
        if not serializer.is_valid():
            return Response(
                {
                    'success': False,
                    'message': 'Profile update failed',
                    'data': {'errors': serializer.errors}
                },
                status=status.HTTP_400_BAD_REQUEST
            )
        
        serializer.save()
        
        # Re-fetch with prefetches for full response
        futsal.refresh_from_db()
        futsal = _get_owner_futsal(request.user)
        
        return Response(
            {
                'success': True,
                'message': 'Futsal profile updated',
                'data': {
                    'futsal': FutsalProfileSerializer(futsal).data
                }
            },
            status=status.HTTP_200_OK
        )
    
    # ─────────────────────────────────────────────────────────
    # Onboarding Checklist
    # ─────────────────────────────────────────────────────────
    
    @extend_schema(
        responses={200: OnboardingCompleteResponseSerializer},
        description=(
            "Get the onboarding checklist for the owner's futsal. "
            "Returns which steps are completed and which are still required. "
            "Use this to show a progress tracker and resume from the correct step.\n\n"
            "Steps:\n"
            "1. Profile basics — name, description, location, contact_phone, contact_email\n"
            "2. Pricing — price_per_hour (required), qr_code (required if min_booking_payment > 0)\n"
            "3. Main image — main_image_file_id (required)\n"
            "4. Schedule — all 7 days must be populated (is_active=false is fine)"
        ),
        tags=['Futsal Onboarding'],
    )
    @action(detail=False, methods=['get'], url_path='onboarding-checklist', permission_classes=[IsAuthenticated, IsOwner])
    def onboarding_checklist(self, request):
        """
        Get onboarding checklist — uses centralized validate_onboarding().
        Frontend uses current_step to resume from where the owner left off.
        """
        futsal = _get_owner_futsal(request.user)
        result = validate_onboarding(futsal)
        
        return Response(
            {
                'success': True,
                'message': f"Onboarding progress: {result['completed_steps']}/{result['total_steps']} steps completed",
                'data': result,
            },
            status=status.HTTP_200_OK
        )
    
    # ─────────────────────────────────────────────────────────
    # Onboarding Complete
    # ─────────────────────────────────────────────────────────
    
    @extend_schema(
        responses={
            200: OnboardingCompleteResponseSerializer,
            400: OnboardingCompleteResponseSerializer,
        },
        description=(
            "Mark futsal onboarding as complete. Uses the same validation as the checklist.\n\n"
            "Required:\n"
            "- Step 1: name, description, location, contact_phone, contact_email\n"
            "- Step 2: price_per_hour; qr_code_file_id if min_booking_payment > 0\n"
            "- Step 3: main_image_file_id\n"
            "- Step 4: all 7 days of weekly_schedule populated\n\n"
            "On success: publish_status → 'active', is_onboarding_complete → True."
        ),
        tags=['Futsal Onboarding'],
    )
    @action(detail=False, methods=['post'], url_path='onboarding-complete', permission_classes=[IsAuthenticated, IsOwner])
    def onboarding_complete(self, request):
        """
        Validate all required fields and mark onboarding as complete.
        Uses centralized validate_onboarding() — same logic as checklist.
        """
        futsal = _get_owner_futsal(request.user)
        
        # Already complete?
        if futsal.is_onboarding_complete:
            return Response(
                {
                    'success': True,
                    'message': 'Onboarding is already complete.',
                    'data': {}
                },
                status=status.HTTP_200_OK
            )
        
        # Run centralized validation
        result = validate_onboarding(futsal)
        
        if not result['all_required_done']:
            return Response(
                {
                    'success': False,
                    'message': 'Onboarding cannot be completed. Some required fields are missing.',
                    'data': {
                        'missing_fields': result['missing_fields'],
                        'current_step': result['current_step'],
                        'completed_steps': result['completed_steps'],
                    }
                },
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # All good — mark onboarding as complete (but NOT yet live)
        # Owner must separately call go-live to generate slots and become visible
        futsal.is_onboarding_complete = True
        futsal.save(update_fields=['is_onboarding_complete', 'updated_at'])
        
        return Response(
            {
                'success': True,
                'message': 'Onboarding complete! You can now set up closures and go live when ready.',
                'data': {}
            },
            status=status.HTTP_200_OK
        )
    
    # ─────────────────────────────────────────────────────────
    # Go Live
    # ─────────────────────────────────────────────────────────
    
    @extend_schema(
        responses={
            200: OnboardingCompleteResponseSerializer,
            400: GenericErrorResponseSerializer,
        },
        description=(
            "Make the futsal publicly visible and generate initial booking slots.\n\n"
            "Prerequisites:\n"
            "- Onboarding must be complete (POST /futsal/me/onboarding-complete/ first)\n"
            "- Futsal must NOT already be active\n\n"
            "What happens:\n"
            "- publish_status → 'active'\n"
            "- Initial 7-day slot window generated asynchronously from WeeklySchedule\n"
            "- Futsal becomes visible to customers"
        ),
        tags=['Futsal Onboarding'],
    )
    @action(detail=False, methods=['post'], url_path='go-live', permission_classes=[IsAuthenticated, IsOwner])
    def go_live(self, request):
        """
        Make futsal publicly visible + generate initial slots.
        
        Must be called AFTER onboarding-complete.
        Owner can set up closures between onboarding and going live.
        Slot generation happens asynchronously (same pattern as emails).
        """
        futsal = _get_owner_futsal(request.user)
        
        # Must complete onboarding first
        if not futsal.is_onboarding_complete:
            return Response(
                {
                    'success': False,
                    'message': 'Complete onboarding first before going live.',
                    'data': {'error_reason': 'onboarding_incomplete'}
                },
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Already live?
        if futsal.publish_status == 'active':
            return Response(
                {
                    'success': True,
                    'message': 'Your futsal is already live.',
                    'data': {}
                },
                status=status.HTTP_200_OK
            )
        
        # Go live
        futsal.publish_status = 'active'
        futsal.save(update_fields=['publish_status', 'updated_at'])
        
        # Generate initial slots async (7-day window)
        import threading
        try:
            from slots_booking.utilities.slot_generator import generate_initial_slots
            thread = threading.Thread(
                target=generate_initial_slots,
                args=(futsal,),
                daemon=True,
            )
            thread.start()
        except ImportError:
            # slots_booking app not yet installed — skip slot generation
            pass
        
        return Response(
            {
                'success': True,
                'message': 'Your futsal is now live! Booking slots are being generated.',
                'data': {}
            },
            status=status.HTTP_200_OK
        )
    
    # ─────────────────────────────────────────────────────────
    # Futsal Images
    # ─────────────────────────────────────────────────────────
    
    @extend_schema(
        responses={200: FutsalImageListResponseSerializer},
        description="List all images for the owner's futsal, ordered by display_order.",
        tags=['Futsal Onboarding'],
    )
    @action(detail=False, methods=['get'], url_path='images', permission_classes=[IsAuthenticated, IsOwner])
    def list_images(self, request):
        """List futsal images."""
        futsal = _get_owner_futsal(request.user)
        images = futsal.images.all()
        
        return Response(
            {
                'success': True,
                'message': f'{images.count()} image(s) found',
                'data': {
                    'images': FutsalImageSerializer(images, many=True).data
                }
            },
            status=status.HTTP_200_OK
        )
    
    @extend_schema(
        request=FutsalImageAddSerializer,
        responses={
            201: FutsalImageAddResponseSerializer,
            400: GenericErrorResponseSerializer,
        },
        description=(
            "Add a gallery image. Frontend uploads the image to Appwrite bucket directly, "
            "then sends the file_id here. Backend just stores the metadata."
        ),
        tags=['Futsal Onboarding'],
    )
    @action(detail=False, methods=['post'], url_path='images/add', permission_classes=[IsAuthenticated, IsOwner])
    def add_image(self, request):
        """Add a gallery image by file_id (frontend uploads to Appwrite directly)."""
        futsal = _get_owner_futsal(request.user)
        
        serializer = FutsalImageAddSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {
                    'success': False,
                    'message': 'Failed to add image',
                    'data': {'errors': serializer.errors}
                },
                status=status.HTTP_400_BAD_REQUEST
            )
        
        file_id = serializer.validated_data['appwrite_file_id']
        display_order = serializer.validated_data.get('display_order', 0)
        
        # Save to DB
        futsal_image = FutsalImage.objects.create(
            futsal=futsal,
            appwrite_file_id=file_id,
            display_order=display_order,
        )
        
        return Response(
            {
                'success': True,
                'message': 'Image added successfully',
                'data': {
                    'image': FutsalImageSerializer(futsal_image).data
                }
            },
            status=status.HTTP_201_CREATED
        )
    
    @extend_schema(
        parameters=[
            OpenApiParameter(
                name='id',
                type=OpenApiTypes.UUID,
                location=OpenApiParameter.PATH,
                description='UUID of the gallery image to delete',
            ),
        ],
        responses={
            200: GenericSuccessResponseSerializer,
            404: GenericErrorResponseSerializer,
        },
        description="Delete a futsal gallery image by its UUID. Removes from both Appwrite storage and the database.",
        tags=['Futsal Onboarding'],
    )
    @action(detail=False, methods=['delete'], url_path=r'images/(?P<image_id>[^/.]+)', permission_classes=[IsAuthenticated, IsOwner])
    def delete_image(self, request, image_id=None):
        """Delete a futsal image from Appwrite and DB."""
        futsal = _get_owner_futsal(request.user)
        
        try:
            image = FutsalImage.objects.get(id=image_id, futsal=futsal)
        except FutsalImage.DoesNotExist:
            raise CustomDetailedError(
                message='Image not found.',
                error_reason='image_not_found',
                status_code=status.HTTP_404_NOT_FOUND,
            )
        
        # Delete from Appwrite using file_id (silent failure)
        delete_futsal_image_from_appwrite(image.appwrite_file_id)
        
        # Delete from DB
        image.delete()
        
        return Response(
            {
                'success': True,
                'message': 'Image deleted successfully',
            },
            status=status.HTTP_200_OK
        )
    
    # ─────────────────────────────────────────────────────────
    # Weekly Schedule
    # ─────────────────────────────────────────────────────────
    
    @extend_schema(
        responses={200: WeeklyScheduleResponseSerializer},
        description="Get the weekly schedule for the owner's futsal (7 entries, one per day).",
        tags=['Futsal Onboarding'],
    )
    @action(detail=False, methods=['get'], url_path='schedule', permission_classes=[IsAuthenticated, IsOwner])
    def get_schedule(self, request):
        """Get weekly schedule."""
        futsal = _get_owner_futsal(request.user)
        schedules = futsal.weekly_schedules.all()
        
        return Response(
            {
                'success': True,
                'message': 'Weekly schedule retrieved',
                'data': {
                    'schedules': WeeklyScheduleSerializer(schedules, many=True).data
                }
            },
            status=status.HTTP_200_OK
        )
    
    @extend_schema(
        request=WeeklyScheduleBulkUpdateSerializer,
        responses={200: WeeklyScheduleResponseSerializer},
        description=(
            "Bulk update weekly schedule. Send a list of schedule entries (one per day, day_of_week 0-6). "
            "Existing entries for the given days are updated; new entries are created."
        ),
        tags=['Futsal Onboarding'],
    )
    @action(detail=False, methods=['put'], url_path='schedule/update', permission_classes=[IsAuthenticated, IsOwner])
    def update_schedule(self, request):
        """Bulk update weekly schedule."""
        futsal = _get_owner_futsal(request.user)
        
        serializer = WeeklyScheduleBulkUpdateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {
                    'success': False,
                    'message': 'Schedule update failed',
                    'data': {'errors': serializer.errors}
                },
                status=status.HTTP_400_BAD_REQUEST
            )
        
        schedules_data = serializer.validated_data['schedules']
        
        with transaction.atomic():
            updated_schedules = []
            for entry in schedules_data:
                defaults = {
                    'is_active': entry.get('is_active', True),
                    'opening_time': entry['opening_time'],
                    'closing_time': entry['closing_time'],
                }
                # Include price_per_hour if provided (dynamic pricing per day)
                if 'price_per_hour' in entry:
                    defaults['price_per_hour'] = entry['price_per_hour']
                
                schedule, created = WeeklySchedule.objects.update_or_create(
                    futsal=futsal,
                    day_of_week=entry['day_of_week'],
                    defaults=defaults,
                )
                updated_schedules.append(schedule)
        
        # Fetch all schedules (including any that weren't in the update)
        all_schedules = futsal.weekly_schedules.all()
        
        return Response(
            {
                'success': True,
                'message': f'{len(schedules_data)} schedule(s) updated',
                'data': {
                    'schedules': WeeklyScheduleSerializer(all_schedules, many=True).data
                }
            },
            status=status.HTTP_200_OK
        )
