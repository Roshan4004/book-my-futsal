from django.urls import path, include
from rest_framework.routers import DefaultRouter

from .views.views_owner_application import OwnerApplicationViewSet
from .views.views_futsal_onboarding import FutsalOnboardingViewSet
from .views.views_owner_dashboard import OwnerDashboardViewSet
from .views.views_public import PublicFutsalViewSet


app_name = 'futsal'

# Create router and register viewsets
router = DefaultRouter()
router.register(r'owner', OwnerApplicationViewSet, basename='owner')
router.register(r'me', FutsalOnboardingViewSet, basename='me')
router.register(r'me/dashboard', OwnerDashboardViewSet, basename='dashboard')
router.register(r'explore', PublicFutsalViewSet, basename='explore')

urlpatterns = [
    path('', include(router.urls)),
]
