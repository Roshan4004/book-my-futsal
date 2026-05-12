"""
Futsal signals — auto-geocode on location change.

When a Futsal's location field is updated, trigger async geocoding
to populate latitude/longitude from Nominatim.
"""

import logging
from django.db.models.signals import pre_save
from django.dispatch import receiver

from futsal.models import Futsal

logger = logging.getLogger(__name__)


@receiver(pre_save, sender=Futsal)
def auto_geocode_on_location_change(sender, instance, **kwargs):
    """
    If the location field changed, clear lat/lng and trigger async geocode.
    Uses pre_save to detect changes by comparing with DB value.
    """
    if not instance.pk:
        # New futsal — geocode after save
        return
    
    try:
        old = Futsal.objects.get(pk=instance.pk)
    except Futsal.DoesNotExist:
        return
    
    # Only re-geocode if location actually changed
    if old.location != instance.location and instance.location:
        # Clear old coords — will be populated async
        instance.latitude = None
        instance.longitude = None
        
        # Schedule async geocode (runs after save completes)
        from django.db.models.signals import post_save
        
        def _trigger_geocode(sender, instance, **kw):
            from futsal.utilities.geocoding import geocode_futsal_async
            geocode_futsal_async(instance.pk)
            # Disconnect to avoid running on every future save
            post_save.disconnect(_trigger_geocode, sender=Futsal)
        
        post_save.connect(_trigger_geocode, sender=Futsal)
