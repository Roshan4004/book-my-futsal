"""
Geocoding utility using OpenStreetMap Nominatim API.

Provides:
    geocode_address(address) — Returns (latitude, longitude) or (None, None)
    geocode_futsal(futsal)   — Geocodes a Futsal instance and saves lat/lng
    haversine_km(lat1, lon1, lat2, lon2) — Distance in km between two points
    
Uses Nominatim (free, no API key). Rate limit: 1 req/sec.
"""

import logging
import time
from math import radians, cos, sin, asin, sqrt

import requests

logger = logging.getLogger(__name__)

# Nominatim requires a descriptive User-Agent
_NOMINATIM_URL = 'https://nominatim.openstreetmap.org/search'
_USER_AGENT = 'BookMyFutsal/1.0 (info.bookmyfutsal@gmail.com)'
_LAST_REQUEST_TIME = 0  # For rate limiting


def geocode_address(address):
    """
    Geocode a text address using Nominatim.
    
    Args:
        address: str — e.g. "New Road, Pokhara"
    
    Returns:
        (latitude, longitude) as floats, or (None, None) on failure
    """
    global _LAST_REQUEST_TIME
    
    if not address or not address.strip():
        return None, None
    
    # Rate limit: 1 request per second
    now = time.time()
    elapsed = now - _LAST_REQUEST_TIME
    if elapsed < 1.0:
        time.sleep(1.0 - elapsed)
    
    try:
        response = requests.get(
            _NOMINATIM_URL,
            params={
                'q': address,
                'format': 'json',
                'limit': 1,
                'countrycodes': 'np',  # Nepal
            },
            headers={'User-Agent': _USER_AGENT},
            timeout=10,
        )
        _LAST_REQUEST_TIME = time.time()
        
        if response.status_code == 200:
            results = response.json()
            if results:
                lat = float(results[0]['lat'])
                lon = float(results[0]['lon'])
                logger.info(f"[Geocode] '{address}' -> ({lat}, {lon})")
                return lat, lon
            else:
                logger.warning(f"[Geocode] No results for '{address}'")
        else:
            logger.warning(f"[Geocode] HTTP {response.status_code} for '{address}'")
    except Exception as e:
        logger.error(f"[Geocode] Error geocoding '{address}': {e}")
    
    return None, None


def geocode_futsal(futsal, force=False):
    """
    Geocode a Futsal instance using its location field.
    Only geocodes if lat/lng is missing or force=True.
    
    Args:
        futsal: Futsal model instance
        force: re-geocode even if lat/lng already set
    
    Returns:
        True if geocoded successfully, False otherwise
    """
    if not force and futsal.latitude and futsal.longitude:
        return True  # Already geocoded
    
    if not futsal.location:
        return False
    
    lat, lon = geocode_address(futsal.location)
    if lat is not None and lon is not None:
        futsal.latitude = lat
        futsal.longitude = lon
        futsal.save(update_fields=['latitude', 'longitude'])
        return True
    
    return False


def geocode_futsal_async(futsal_id):
    """
    Geocode a futsal in a background thread.
    Called after futsal location is updated.
    """
    import threading
    
    def _geocode():
        from futsal.models import Futsal
        try:
            futsal = Futsal.objects.get(pk=futsal_id)
            geocode_futsal(futsal, force=True)
        except Exception as e:
            logger.error(f"[Geocode] Async geocoding failed for {futsal_id}: {e}")
    
    thread = threading.Thread(target=_geocode, daemon=True)
    thread.start()


def haversine_km(lat1, lon1, lat2, lon2):
    """
    Calculate the great-circle distance between two points on Earth.
    
    Args:
        lat1, lon1: Coordinates of point 1 (degrees)
        lat2, lon2: Coordinates of point 2 (degrees)
    
    Returns:
        Distance in kilometers (float)
    """
    lat1, lon1, lat2, lon2 = map(radians, [lat1, lon1, lat2, lon2])
    dlat = lat2 - lat1
    dlon = lon2 - lon1
    a = sin(dlat / 2) ** 2 + cos(lat1) * cos(lat2) * sin(dlon / 2) ** 2
    return 2 * 6371 * asin(sqrt(a))
