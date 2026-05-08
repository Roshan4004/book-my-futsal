from django.urls import path, include
from rest_framework.routers import DefaultRouter

from .views.views_slots import PublicSlotViewSet, OwnerSlotViewSet
from .views.views_closures import ClosureViewSet
from .views.views_bookings import CustomerBookingViewSet, OwnerBookingViewSet
from .views.views_reviews import ReviewViewSet, OwnerReviewViewSet
from .views.views_notifications import NotificationViewSet


app_name = 'slots_booking'

router = DefaultRouter()
router.register(r'public', PublicSlotViewSet, basename='public-slots')
router.register(r'owner', OwnerSlotViewSet, basename='owner-slots')
router.register(r'closures', ClosureViewSet, basename='closures')

# Booking routers
router.register(r'bookings', CustomerBookingViewSet, basename='customer-bookings')
router.register(r'bookings/owner', OwnerBookingViewSet, basename='owner-bookings')

# Review routers
router.register(r'reviews', ReviewViewSet, basename='reviews')
router.register(r'reviews/owner', OwnerReviewViewSet, basename='owner-reviews')

# Notification router
router.register(r'notifications', NotificationViewSet, basename='notifications')

urlpatterns = [
    path('', include(router.urls)),
]
