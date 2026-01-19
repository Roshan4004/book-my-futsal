from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views.views_sessions import SessionManagementViewSet
from .views.views_devices import DeviceManagementViewSet
from .views.views import AuthViewSet, RegisterValidatorViewSet


app_name = 'accounts'

# Create router and register viewsets
router = DefaultRouter()
router.register(r'auth', AuthViewSet, basename='auth')
router.register(r'sessions', SessionManagementViewSet, basename='sessions')
router.register(r'devices', DeviceManagementViewSet, basename='devices')
router.register(r'register', RegisterValidatorViewSet, basename='register')

urlpatterns = [
    path('', include(router.urls)),
]
