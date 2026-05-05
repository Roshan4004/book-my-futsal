from django.urls import path, include
from rest_framework.routers import DefaultRouter

from .views.views_slots import PublicSlotViewSet, OwnerSlotViewSet
from .views.views_closures import ClosureViewSet


app_name = 'slots_booking'

router = DefaultRouter()
router.register(r'public', PublicSlotViewSet, basename='public-slots')
router.register(r'owner', OwnerSlotViewSet, basename='owner-slots')
router.register(r'closures', ClosureViewSet, basename='closures')

urlpatterns = [
    path('', include(router.urls)),
]
