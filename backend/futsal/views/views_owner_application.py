from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated
from drf_spectacular.utils import extend_schema

from accounts.permissions import IsCustomer
from accounts.exceptions import CustomDetailedError
from futsal.models import OwnerApplication
from futsal.serializers.owner_application_serializers import (
    OwnerApplicationCreateSerializer,
    OwnerApplicationSerializer,
    OwnerApplicationStatusSerializer,
    OwnerApplicationCreateResponseSerializer,
    OwnerApplicationStatusResponseSerializer,
    OwnerApplicationNotFoundResponseSerializer,
)
from futsal.utilities.email_helpers import send_application_email_async
from slots_booking.utilities.notification_service import notify_admin_team


class OwnerApplicationViewSet(viewsets.ViewSet):
    """
    Owner application endpoints.
    
    Endpoints:
    - POST /futsal/owner/apply/ — Submit an application to become a futsal owner
    - GET  /futsal/owner/application-status/ — Check own application status
    """
    
    serializer_class = OwnerApplicationCreateSerializer  # Default for drf-spectacular
    
    @extend_schema(
        request=OwnerApplicationCreateSerializer,
        responses={
            201: OwnerApplicationCreateResponseSerializer,
            400: OwnerApplicationNotFoundResponseSerializer,
        },
        description=(
            "Submit an application to become a futsal owner. "
            "Only users with role='user' can apply. "
            "Each user can have only one application (pending or approved). "
            "On submit, a notification email is sent to the admin team."
        ),
        tags=['Owner Application'],
    )
    @action(detail=False, methods=['post'], permission_classes=[IsAuthenticated, IsCustomer])
    def apply(self, request):
        """
        Submit an owner application.
        
        Validates:
        - User must have role='user' (enforced by IsCustomer permission)
        - User must not already have a pending or approved application
        
        On success: creates OwnerApplication with status='pending'.
        Sends notification email to admin (info.bookmyfutsal@gmail.com).
        Admin reviews via /admin/futsal/ownerapplication/review/.
        """
        user = request.user
        
        # Check for existing application
        existing = OwnerApplication.objects.filter(user=user).first()
        if existing:
            if existing.status == 'pending':
                raise CustomDetailedError(
                    message='You already have a pending application. Please wait for admin review.',
                    error_reason='application_already_pending',
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            elif existing.status == 'approved':
                raise CustomDetailedError(
                    message='Your application has already been approved. You are an owner.',
                    error_reason='application_already_approved',
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            elif existing.status == 'locked':
                raise CustomDetailedError(
                    message='Your application has been locked by an administrator. Please contact support.',
                    error_reason='application_locked',
                    status_code=status.HTTP_400_BAD_REQUEST,
                )
            # If rejected, allow re-application by deleting the old one
            elif existing.status == 'rejected':
                existing.delete()
        
        serializer = OwnerApplicationCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(
                {
                    'success': False,
                    'message': 'Application submission failed',
                    'data': {'errors': serializer.errors}
                },
                status=status.HTTP_400_BAD_REQUEST
            )
        
        # Create the application
        application = OwnerApplication.objects.create(
            user=user,
            futsal_name=serializer.validated_data['futsal_name'],
            phone_number=serializer.validated_data['phone_number'],
            address=serializer.validated_data['address'],
            contact_email=serializer.validated_data['contact_email'],
            message=serializer.validated_data.get('message', ''),
        )
        
        # Send notification to admin team (async, non-blocking)
        send_application_email_async(application, 'request', request=request)
        
        # In-app notification to admin
        notify_admin_team(
            notification_type='application_submitted',
            category='info',
            title=f'📋 New owner application: {application.futsal_name}',
            message=f'{user.full_name} ({user.email}) submitted an application for "{application.futsal_name}". Review it in the admin panel.',
        )
        
        return Response(
            {
                'success': True,
                'message': 'Application submitted successfully. An admin will review it shortly.',
                'data': {
                    'application': OwnerApplicationSerializer(application).data
                }
            },
            status=status.HTTP_201_CREATED
        )
    
    @extend_schema(
        responses={
            200: OwnerApplicationStatusResponseSerializer,
            404: OwnerApplicationNotFoundResponseSerializer,
        },
        description=(
            "Check the status of your owner application. "
            "Returns the current status (pending/approved/rejected) and admin notes if any."
        ),
        tags=['Owner Application'],
    )
    @action(detail=False, methods=['get'], url_path='application-status', permission_classes=[IsAuthenticated])
    def application_status(self, request):
        """
        Check own application status.
        
        Returns the application status with admin notes.
        Any authenticated user can check (user or owner).
        """
        user = request.user
        
        try:
            application = OwnerApplication.objects.get(user=user)
        except OwnerApplication.DoesNotExist:
            raise CustomDetailedError(
                message='No application found. You have not applied to become an owner yet.',
                error_reason='no_application',
                status_code=status.HTTP_404_NOT_FOUND,
            )
        
        return Response(
            {
                'success': True,
                'message': f'Application status: {application.get_status_display()}',
                'data': {
                    'application': OwnerApplicationStatusSerializer(application).data
                }
            },
            status=status.HTTP_200_OK
        )
    
    @extend_schema(
        request=OwnerApplicationCreateSerializer,
        responses={
            200: OwnerApplicationCreateResponseSerializer,
        },
        description=(
            "Update a pending owner application. "
            "Only the applicant can edit, and only if the application is still 'pending'. "
            "Supports partial updates — only send the fields you want to change."
        ),
        tags=['Owner Application'],
    )
    @action(detail=False, methods=['patch'], url_path='edit-application', permission_classes=[IsAuthenticated, IsCustomer])
    def edit_application(self, request):
        """
        Edit an existing pending application.
        
        Only pending applications can be edited.
        Approved/rejected applications are locked.
        """
        user = request.user
        
        try:
            application = OwnerApplication.objects.get(user=user)
        except OwnerApplication.DoesNotExist:
            raise CustomDetailedError(
                message='No application found to edit.',
                error_reason='no_application',
                status_code=status.HTTP_404_NOT_FOUND,
            )
        
        if application.status != 'pending':
            raise CustomDetailedError(
                message=f'Cannot edit an application with status "{application.get_status_display()}". Only pending applications can be edited.',
                error_reason='application_not_editable',
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        
        # Partial update — only update fields that are provided
        editable_fields = ['futsal_name', 'phone_number', 'address', 'contact_email', 'message']
        updated = False
        
        for field in editable_fields:
            if field in request.data:
                setattr(application, field, request.data[field])
                updated = True
        
        if not updated:
            raise CustomDetailedError(
                message='No fields provided to update.',
                error_reason='no_fields_provided',
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        
        application.save()
        
        return Response(
            {
                'success': True,
                'message': 'Application updated successfully.',
                'data': {
                    'application': OwnerApplicationSerializer(application).data
                }
            },
            status=status.HTTP_200_OK
        )
    
    @extend_schema(
        responses={
            200: OwnerApplicationNotFoundResponseSerializer,
        },
        description=(
            "Withdraw/delete a pending owner application. "
            "Only the applicant can delete, and only if the application is still 'pending'. "
            "After deletion, the user can submit a new application."
        ),
        tags=['Owner Application'],
    )
    @action(detail=False, methods=['delete'], url_path='delete-application', permission_classes=[IsAuthenticated, IsCustomer])
    def delete_application(self, request):
        """
        Delete/withdraw a pending application.
        
        Only pending applications can be deleted.
        After deletion, user can re-apply.
        """
        user = request.user
        
        try:
            application = OwnerApplication.objects.get(user=user)
        except OwnerApplication.DoesNotExist:
            raise CustomDetailedError(
                message='No application found to delete.',
                error_reason='no_application',
                status_code=status.HTTP_404_NOT_FOUND,
            )
        
        if application.status != 'pending':
            raise CustomDetailedError(
                message=f'Cannot delete an application with status "{application.get_status_display()}". Only pending applications can be withdrawn.',
                error_reason='application_not_deletable',
                status_code=status.HTTP_400_BAD_REQUEST,
            )
        
        application.delete()
        
        return Response(
            {
                'success': True,
                'message': 'Application withdrawn successfully. You can submit a new one.',
                'data': {}
            },
            status=status.HTTP_200_OK
        )
