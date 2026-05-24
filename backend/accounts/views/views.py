from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.parsers import MultiPartParser, FormParser
from drf_spectacular.utils import extend_schema

from ..serializers.core_auth_serializers import (
    LoginSerializer,
    MeSerializer,
    LoginResponseSerializer,
    MeResponseSerializer,
    RefreshRequestSerializer,
    RefreshSerializer,
    RefreshResponseSerializer,
    LogoutSerializer,
    LogoutRequestSerializer,
    LogoutResponseSerializer,
    LogoutAllRequestSerializer,
    LogoutAllSerializer,
    LogoutAllResponseSerializer,
    AvatarUploadSerializer,
    OAuthLoginSerializer,
    OAuthLoginResponseSerializer,
    OnboardingDetailSerializer,
    OnboardingUpdateSerializer,
    OnboardingResponseSerializer,
    ProfileUpdateSerializer,
    ChangePasswordSerializer,
    SetPasswordSerializer,
)
from ..utilities.appwrite_helpers import upload_image_to_appwrite, delete_image_from_appwrite
from ..serializers.registration_serializers import (
    RegisterSerializer,
    RegisterResponseSerializer,
    ValidateEmailSerializer,
    ValidateUsernameSerializer,
    EmailVerificationLinkSerializer,
    EmailVerificationCodeSerializer,
    ResendVerificationSerializer
)


class AuthViewSet(viewsets.ViewSet):
    """
    Authentication endpoints.
    
    Endpoints:
    - POST /accounts/auth/login/ - Login with email and password
    """
    
    permission_classes = [AllowAny]
    serializer_class = MeSerializer
    
    @extend_schema(
        request=LoginSerializer,
        responses=LoginResponseSerializer,
        description="Login with email/username and password. Returns JWT access token, refresh token, and session ID.",
        tags=['auth']
    )
    @action(detail=False, methods=['post'], permission_classes=[AllowAny], authentication_classes=[])
    def login(self, request):
        """Login with email/username and password, returns JWT tokens and session."""
        
        serializer = LoginSerializer(data=request.data, context={'request': request})
        
        if not serializer.is_valid():
            return Response(
                {
                    'success': False,
                    'message': 'Login failed',
                    'data': {
                        'errors': serializer.errors
                    }
                },
                status=status.HTTP_400_BAD_REQUEST
            )
        
        result = serializer.save()
        user = result['user']
        session = result['session']
        access_token = result['access_token']
        refresh_token = result['refresh_token']
        
        # Calculate flags
        requires_email_verification = user.auth_provider == 'local' and not user.is_email_verified
        is_onboarding_required = not user.onboarding_complete
        
        # Dynamic token lifetimes from settings
        from django.conf import settings
        try:
            access_expires_in = int(settings.SIMPLE_JWT['ACCESS_TOKEN_LIFETIME'].total_seconds())
        except (AttributeError, KeyError, TypeError):
            access_expires_in = 300  # fallback: 5 minutes
        
        try:
            refresh_expires_in = int(settings.SIMPLE_JWT['REFRESH_TOKEN_LIFETIME'].total_seconds())
        except (AttributeError, KeyError, TypeError):
            refresh_expires_in = 604800  # fallback: 7 days
        
        return Response(
            {
                'success': True,
                'message': 'Login successful',
                'data': {
                    'user': MeSerializer(user).data,
                    'tokens': {
                        'access': access_token,
                        'refresh': refresh_token,
                        'expires_in': access_expires_in,
                        'refresh_expires_in': refresh_expires_in,
                        'token_type': 'Bearer'
                    },
                    'session_id': str(session.id)
                }
            },
            status=status.HTTP_200_OK
        )
    
    @extend_schema(
        request=OAuthLoginSerializer,
        responses=OAuthLoginResponseSerializer,
        description="OAuth login with Google or Facebook. Handles token validation, user lookup, account linking, and session creation.",
        tags=['oauth']
    )
    @action(detail=False, methods=['post'], permission_classes=[AllowAny], authentication_classes=[])
    def oauth_login(self, request):
        """
        OAuth login endpoint.
        
        Accepts: token, provider, optional location
        
        Handles:
        1. Token validation with provider
        2. User lookup by OAuthAccount
        3. Email conflict detection (409 Conflict if needed)
        4. Auto user creation if new
        5. Session and JWT token generation
        
        Returns: User data, access/refresh tokens, session_id, is_new_user flag
        """
        serializer = OAuthLoginSerializer(data=request.data, context={'request': request})
        
        if not serializer.is_valid():
            return Response(
                {
                    'success': False,
                    'message': 'OAuth login failed',
                    'data': serializer.errors
                },
                status=status.HTTP_400_BAD_REQUEST
            )
        
        result = serializer.save()
        
        # Dynamic token lifetimes from settings
        from django.conf import settings
        try:
            access_expires_in = int(settings.SIMPLE_JWT['ACCESS_TOKEN_LIFETIME'].total_seconds())
        except (AttributeError, KeyError, TypeError):
            access_expires_in = 300
        
        try:
            refresh_expires_in = int(settings.SIMPLE_JWT['REFRESH_TOKEN_LIFETIME'].total_seconds())
        except (AttributeError, KeyError, TypeError):
            refresh_expires_in = 604800
        
        return Response(
            {
                'success': True,
                'message': 'OAuth login successful',
                'data': {
                    'user': MeSerializer(result['user']).data,
                    'tokens': {
                        'access': result['access_token'],
                        'refresh': result['refresh_token'],
                        'expires_in': access_expires_in,
                        'refresh_expires_in': refresh_expires_in,
                        'token_type': 'Bearer'
                    },
                    'session_id': result['session_id'],
                    'is_new_user': result['is_new_user'],
                }
            },
            status=status.HTTP_200_OK
        )
    
    @extend_schema(
        request=RegisterSerializer,
        responses=RegisterResponseSerializer,
        description="Register a new user account with local authentication. Email verification required before full access.",
        tags=['auth']
    )
    @action(detail=False, methods=['post'], permission_classes=[AllowAny], authentication_classes=[])
    def register(self, request):
        """
        Register new user account with auto-login.
        
        Process:
        1. Validate registration data (email, username, password, full_name, phone_number)
        2. Create user with is_email_verified=False
        3. Generate and send verification email (async, non-blocking)
        4. Auto-login: create session + JWT tokens
        5. Return user data + tokens (same structure as login)
        
        Frontend uses the tokens for:
        - Authenticated avatar upload
        - Code-based email verification
        """
        
        serializer = RegisterSerializer(data=request.data, context={'request': request})
        
        if not serializer.is_valid():
            return Response(
                {
                    'success': False,
                    'message': 'Registration failed',
                    'data': {
                        'errors': serializer.errors
                    }
                },
                status=status.HTTP_400_BAD_REQUEST
            )
        
        result = serializer.save()
        user = result['user']
        
        # Auto-login: create session and tokens using shared helper
        from ..utilities.auth_helper import create_session_and_tokens
        login_result = create_session_and_tokens(user, request)
        
        # Dynamic token lifetimes from settings
        from django.conf import settings
        try:
            access_expires_in = int(settings.SIMPLE_JWT['ACCESS_TOKEN_LIFETIME'].total_seconds())
        except (AttributeError, KeyError, TypeError):
            access_expires_in = 300
        
        try:
            refresh_expires_in = int(settings.SIMPLE_JWT['REFRESH_TOKEN_LIFETIME'].total_seconds())
        except (AttributeError, KeyError, TypeError):
            refresh_expires_in = 604800
        
        return Response(
            {
                'success': True,
                'message': 'Registration successful. Please verify your email.',
                'data': {
                    'user': MeSerializer(user).data,
                    'tokens': {
                        'access': login_result['access_token'],
                        'refresh': login_result['refresh_token'],
                        'expires_in': access_expires_in,
                        'refresh_expires_in': refresh_expires_in,
                        'token_type': 'Bearer'
                    },
                    'session_id': str(login_result['session'].id)
                }
            },
            status=status.HTTP_200_OK
        )
    @extend_schema(
        request=EmailVerificationLinkSerializer,
        responses={200: {"type": "object", "properties": {"success": {"type": "boolean"}, "message": {"type": "string"}}}},
        description="Verify email using a link token (public).",
        tags=['email-verification']
    )
    @action(detail=False, methods=['post'], permission_classes=[AllowAny], authentication_classes=[])
    def verify_email_link(self, request):
        """Verify email using a link token."""
        serializer = EmailVerificationLinkSerializer(data=request.data)
        
        if not serializer.is_valid():
            return Response(
                {
                    'success': False,
                    'message': 'Verification failed',
                    'data': {'errors': serializer.errors}
                },
                status=status.HTTP_400_BAD_REQUEST
            )
            
        serializer.save()
        return Response({'success': True, 'message': 'Email verified successfully.'}, status=status.HTTP_200_OK)

    @extend_schema(
        request=EmailVerificationCodeSerializer,
        responses={200: {"type": "object", "properties": {"success": {"type": "boolean"}, "message": {"type": "string"}}}},
        description="Verify email using a 6-digit code (authenticated).",
        tags=['email-verification']
    )
    @action(detail=False, methods=['post'], permission_classes=[IsAuthenticated])
    def verify_email_code(self, request):
        """Verify email using a 6-digit code."""
        serializer = EmailVerificationCodeSerializer(data=request.data, context={'request': request})
        
        if not serializer.is_valid():
            return Response(
                {
                    'success': False,
                    'message': 'Verification failed',
                    'data': {'errors': serializer.errors}
                },
                status=status.HTTP_400_BAD_REQUEST
            )
            
        serializer.save()
        return Response({'success': True, 'message': 'Email verified successfully.'}, status=status.HTTP_200_OK)

    @extend_schema(
        request=ResendVerificationSerializer,
        responses={200: {"type": "object", "properties": {"success": {"type": "boolean"}, "message": {"type": "string"}}}},
        description="Resend verification email to the currently logged-in user.",
        tags=['email-verification']
    )
    @action(detail=False, methods=['post'], permission_classes=[IsAuthenticated])
    def resend_verification_email(self, request):
        """Resend verification email."""
        serializer = ResendVerificationSerializer(data=request.data, context={'request': request})
        
        if not serializer.is_valid():
            return Response(
                {
                    'success': False,
                    'message': 'Failed to resend email',
                    'data': {'errors': serializer.errors}
                },
                status=status.HTTP_400_BAD_REQUEST
            )
            
        serializer.save()
        return Response({'success': True, 'message': 'Verification email sent successfully.'}, status=status.HTTP_200_OK)


    @extend_schema(
        request=RefreshRequestSerializer,
        responses=RefreshResponseSerializer,
        description="Rotate and re-issue JWT access/refresh tokens using a valid refresh token.",
        tags=['auth']
    )
    @action(detail=False, methods=['post'], permission_classes=[AllowAny], authentication_classes=[])
    def refresh(self, request):
        """Refresh tokens using a valid refresh token with rotation."""
        
        serializer = RefreshSerializer(data=request.data)
        
        if not serializer.is_valid():
            # Extract first error message
            errors = serializer.errors
            error_msg = 'Invalid refresh token.'
            if 'refresh' in errors:
                error_msg = errors['refresh'][0] if isinstance(errors['refresh'], list) else errors['refresh']
            
            return Response(
                {
                    'success': False,
                    'message': error_msg
                },
                status=status.HTTP_401_UNAUTHORIZED
            )
        
        result = serializer.save()
        
        return Response(
            {
                'success': True,
                'message': 'Token refreshed',
                'data': result
            },
            status=status.HTTP_200_OK
        )
    
    
    @extend_schema(
        request=AvatarUploadSerializer,
        responses={200: {"type": "object", "properties": {"success": {"type": "boolean"}, "message": {"type": "string"}, "data": {"type": "object", "properties": {"photo_url": {"type": "string"}}}}}},
        description="Upload user profile avatar. Updates locally and in Appwrite Storage. Handles cleanup of old avatar.",
        tags=['auth']
    )
    @action(detail=False, methods=['post'], permission_classes=[IsAuthenticated], parser_classes=[MultiPartParser, FormParser])
    def upload_avatar(self, request):
        """Upload and update user avatar."""
        serializer = AvatarUploadSerializer(data=request.data)
        
        if not serializer.is_valid():
            return Response(
                {
                    'success': False,
                    'message': 'Invalid file upload',
                    'data': {'errors': serializer.errors}
                },
                status=status.HTTP_400_BAD_REQUEST
            )
        
        image_file = serializer.validated_data['avatar']
        user = request.user
        old_photo_url = user.profile_photo_url
        
        try:
            # Upload new image to Appwrite
            new_photo_url = upload_image_to_appwrite(image_file)
            
            # Update user profile
            user.profile_photo_url = new_photo_url
            user.save(update_fields=['profile_photo_url'])
            
            # Cleanup old image from Appwrite if it exists
            if old_photo_url:
                delete_image_from_appwrite(old_photo_url)
                
            return Response(
                {
                    'success': True,
                    'message': 'Avatar updated successfully',
                    'data': {'photo_url': new_photo_url}
                },
                status=status.HTTP_200_OK
            )
            
        except Exception as e:
            return Response(
                {
                    'success': False,
                    'message': 'Failed to upload avatar',
                    'data': {'errors': str(e)}
                },
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

    @extend_schema(
        responses=MeResponseSerializer,
        description="Get current authenticated user profile with onboarding status.",
        tags=['auth'],
    )
    @action(detail=False, methods=['get'], permission_classes=[IsAuthenticated])
    def me(self, request):
        """Get current user profile. Requires valid JWT token."""
        
        # Ensure user is authenticated
        if not request.user or not request.user.is_authenticated:
            return Response(
                {
                    'success': False,
                    'message': 'Unauthorized',
                    'data': {'error_reason': 'not_authenticated'}
                },
                status=status.HTTP_401_UNAUTHORIZED
            )
        
        serializer = MeSerializer(request.user)
        
        return Response(
            {
                'success': True,
                'message': 'User profile retrieved',
                'data': serializer.data
            },
            status=status.HTTP_200_OK
        )
    
    @extend_schema(
        responses={200: {"type": "object", "properties": {"success": {"type": "boolean"}, "message": {"type": "string"}, "data": {"type": "object"}}}},
        description="Get onboarding form data with current user state and required field flags.",
        tags=['onboarding'],
    )
    @action(detail=False, methods=['get'], permission_classes=[IsAuthenticated])
    def onboarding(self, request):
        """Get onboarding form data showing current user state and required fields."""
        user = request.user
        
        # Check if onboarding already completed
        if user.onboarding_complete:
            return Response(
                {
                    'success': False,
                    'message': 'Onboarding already complete',
                    'data': {'error_reason': 'onboarding_completed'}
                },
                status=status.HTTP_200_OK
            )
        
        # Determine which fields are required (all required)
        full_name_required = not bool(user.full_name)
        phone_required = not bool(user.phone_number)
        address_required = not bool(user.address)
        avatar_required = not bool(user.profile_photo_url)
        
        # Can set password only if OAuth + has email
        can_set_password = user.auth_provider != 'local' and bool(user.email)
        
        serializer = OnboardingDetailSerializer({
            'full_name': user.full_name or '',
            'username': user.username,
            'phone_number': user.phone_number or '',
            'address': user.address or '',
            'profile_photo_url': user.profile_photo_url,
            'auth_provider': user.auth_provider,
            'email': user.email,
            'full_name_required': full_name_required,
            'phone_required': phone_required,
            'address_required': address_required,
            'avatar_required': avatar_required,
            'can_set_password': can_set_password,
        })
        
        return Response(
            {
                'success': True,
                'message': 'Onboarding form data retrieved',
                'data': serializer.data
            },
            status=status.HTTP_200_OK
        )
    
    @extend_schema(
        request=OnboardingUpdateSerializer,
        responses=OnboardingResponseSerializer,
        description="Submit onboarding form. Updates user profile and marks onboarding as complete. All fields optional - send only what changed.",
        tags=['onboarding'],
    )
    @action(detail=False, methods=['patch'], permission_classes=[IsAuthenticated], parser_classes=[MultiPartParser, FormParser])
    def onboarding_update(self, request):
        """Update onboarding data and mark onboarding as complete."""
        serializer = OnboardingUpdateSerializer(data=request.data, context={'request': request})
        
        if not serializer.is_valid():
            return Response(
                {
                    'success': False,
                    'message': 'Onboarding update failed',
                    'data': {'errors': serializer.errors}
                },
                status=status.HTTP_400_BAD_REQUEST
            )
        
        result = serializer.save()
        user = result['user']
        
        return Response(
            {
                'success': True,
                'message': 'Onboarding completed successfully',
                'data': {
                    'user': MeSerializer(user).data,
                    'onboarding_complete': True
                }
            },
            status=status.HTTP_200_OK
        )

    @extend_schema(
        request=ProfileUpdateSerializer,
        responses=MeResponseSerializer,
        description="Update user profile (name, phone, address).",
        tags=['profile'],
    )
    @action(detail=False, methods=['patch'], permission_classes=[IsAuthenticated])
    def profile(self, request):
        """Update current user's profile information."""
        serializer = ProfileUpdateSerializer(data=request.data, context={'request': request})
        
        if not serializer.is_valid():
            return Response(
                {
                    'success': False,
                    'message': 'Profile update failed',
                    'data': {'errors': serializer.errors}
                },
                status=status.HTTP_400_BAD_REQUEST
            )
            
        user = serializer.save()
        return Response(
            {
                'success': True,
                'message': 'Profile updated successfully',
                'data': MeSerializer(user).data
            },
            status=status.HTTP_200_OK
        )

    @extend_schema(
        request=ChangePasswordSerializer,
        responses={200: {"type": "object", "properties": {"success": {"type": "boolean"}, "message": {"type": "string"}}}},
        description="Change user password (requires current password).",
        tags=['profile'],
    )
    @action(detail=False, methods=['post'], permission_classes=[IsAuthenticated])
    def change_password(self, request):
        """Change password for users that already have one."""
        serializer = ChangePasswordSerializer(data=request.data, context={'request': request})
        
        if not serializer.is_valid():
            return Response(
                {
                    'success': False,
                    'message': 'Failed to change password',
                    'data': {'errors': serializer.errors}
                },
                status=status.HTTP_400_BAD_REQUEST
            )
            
        user = request.user
        user.set_password(serializer.validated_data['new_password'])
        user.save(update_fields=['password'])
        
        return Response(
            {'success': True, 'message': 'Password changed successfully.'},
            status=status.HTTP_200_OK
        )

    @extend_schema(
        request=SetPasswordSerializer,
        responses={200: {"type": "object", "properties": {"success": {"type": "boolean"}, "message": {"type": "string"}}}},
        description="Set password for OAuth users who don't have one yet.",
        tags=['profile'],
    )
    @action(detail=False, methods=['post'], permission_classes=[IsAuthenticated])
    def set_password(self, request):
        """Set password for OAuth users."""
        user = request.user
        
        if user.has_usable_password():
            return Response(
                {'success': False, 'message': 'Password already set. Please use the change password endpoint.'},
                status=status.HTTP_400_BAD_REQUEST
            )
            
        serializer = SetPasswordSerializer(data=request.data)
        
        if not serializer.is_valid():
            return Response(
                {
                    'success': False,
                    'message': 'Failed to set password',
                    'data': {'errors': serializer.errors}
                },
                status=status.HTTP_400_BAD_REQUEST
            )
            
        user.set_password(serializer.validated_data['new_password'])
        user.save(update_fields=['password'])
        
        return Response(
            {'success': True, 'message': 'Password set successfully. You can now login with email and password.'},
            status=status.HTTP_200_OK
        )
    
    @extend_schema(
        request=LogoutRequestSerializer,
        responses=LogoutResponseSerializer,
        description="Logout and revoke the current session. Requires valid JWT access token.",
        tags=['auth']
    )
    @action(detail=False, methods=['post'], permission_classes=[IsAuthenticated])
    def logout(self, request):
        """Logout by revoking the current session."""
        
        serializer = LogoutSerializer(data={}, context={'request': request})
        
        if not serializer.is_valid():
            # Extract first error message
            errors = serializer.errors
            error_msg = 'Logout failed.'
            for field, msgs in errors.items():
                if isinstance(msgs, list) and msgs:
                    error_msg = msgs[0]
                    break
            
            return Response(
                {
                    'success': False,
                    'message': error_msg
                },
                status=status.HTTP_401_UNAUTHORIZED
            )
        
        result = serializer.save()
        
        return Response(
            {
                'success': True,
                'message': 'Logged out successfully',
                'data': result
            },
            status=status.HTTP_200_OK
        )
    
    @extend_schema(
        request=LogoutAllRequestSerializer,
        responses=LogoutAllResponseSerializer,
        description="Logout from all devices/sessions. Optionally keep current session active.",
        tags=['auth']
    )
    @action(detail=False, methods=['post'], permission_classes=[IsAuthenticated])
    def logout_all(self, request):
        """Logout from all sessions. Optionally keep current session active."""
        
        serializer = LogoutAllSerializer(data=request.data, context={'request': request})
        
        if not serializer.is_valid():
            # Extract first error message
            errors = serializer.errors
            error_msg = 'Logout all failed.'
            for field, msgs in errors.items():
                if isinstance(msgs, list) and msgs:
                    error_msg = msgs[0]
                    break
            
            return Response(
                {
                    'success': False,
                    'message': error_msg
                },
                status=status.HTTP_400_BAD_REQUEST
            )
        
        result = serializer.save()
        
        return Response(
            {
                'success': True,
                'message': 'Logged out from all sessions',
                'data': result
            },
            status=status.HTTP_200_OK
        )


class RegisterValidatorViewSet(viewsets.ViewSet):
    """
    Registration validation endpoints.
    
    Provides real-time validation for email and username availability during registration.
    Endpoints:
    - POST /accounts/register/validate-email/ - Check if email is available
    - POST /accounts/register/validate-username/ - Check if username is available
    """
    
    permission_classes = [AllowAny]
    serializer_class = ValidateEmailSerializer  # For drf-spectacular
    
    @extend_schema(
        request=ValidateEmailSerializer,
        description="Validate if email is available for registration. Returns availability status.",
        tags=['pre-registration validation']
    )
    @action(detail=False, methods=['post'], permission_classes=[AllowAny], authentication_classes=[])
    def validate_email(self, request):
        """
        Validate email availability.
        
        Returns:
        - available: True if email can be used, False if already registered
        - message: Descriptive message
        """
        
        serializer = ValidateEmailSerializer(data=request.data)
        
        if not serializer.is_valid():
            # Extract error message
            errors = serializer.errors
            error_msg = 'Invalid email format.'
            if 'email' in errors:
                email_errors = errors['email']
                if isinstance(email_errors, list) and email_errors:
                    error_msg = str(email_errors[0])
            
            return Response(
                {
                    'success': False,
                    'available': False,
                    'message': error_msg
                },
                status=status.HTTP_400_BAD_REQUEST
            )
        
        return Response(
            {
                'success': True,
                'available': True,
                'message': 'Email is available for registration.'
            },
            status=status.HTTP_200_OK
        )
    
    @extend_schema(
        request=ValidateUsernameSerializer,
        description="Validate if username is available for registration. Returns availability status.",
        tags=['pre-registration validation']
    )
    @action(detail=False, methods=['post'], permission_classes=[AllowAny], authentication_classes=[])
    def validate_username(self, request):
        """
        Validate username availability.
        
        Returns:
        - available: True if username can be used, False if already taken
        - message: Descriptive message
        """
        
        serializer = ValidateUsernameSerializer(data=request.data)
        
        if not serializer.is_valid():
            # Extract error message
            errors = serializer.errors
            error_msg = 'Invalid username format.'
            if 'username' in errors:
                username_errors = errors['username']
                if isinstance(username_errors, list) and username_errors:
                    error_msg = str(username_errors[0])
            
            return Response(
                {
                    'success': False,
                    'available': False,
                    'message': error_msg
                },
                status=status.HTTP_400_BAD_REQUEST
            )
        
        return Response(
            {
                'success': True,
                'available': True,
                'message': 'Username is available for registration.'
            },
            status=status.HTTP_200_OK
        )
