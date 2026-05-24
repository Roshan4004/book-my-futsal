import re
from ipaddress import ip_address


def parse_device_from_user_agent(user_agent: str) -> dict:
    """
    Parse User-Agent header to extract device_type, device_os, and device_browser.
    
    Returns:
        {
            'device_type': 'mobile|tablet|desktop',
            'device_os': 'iOS|Android|Windows|macOS|Linux|Unknown',
            'device_browser': 'Chrome|Firefox|Safari|Edge|Unknown'
        }
    """
    if not user_agent:
        return {
            'device_type': 'unknown',
            'device_os': 'unknown',
            'device_browser': 'unknown'
        }
    
    user_agent_lower = user_agent.lower()
    
    # Detect device type
    device_type = 'desktop'
    if re.search(r'mobile|android|iphone|ipod|blackberry|windows phone', user_agent_lower):
        device_type = 'mobile'
    elif re.search(r'tablet|ipad|playbook|kindle', user_agent_lower):
        device_type = 'tablet'
    
    # Detect OS
    device_os = 'unknown'
    if re.search(r'iphone|ipad|ipod', user_agent_lower):
        device_os = 'iOS'
    elif re.search(r'android', user_agent_lower):
        device_os = 'Android'
    elif re.search(r'windows nt', user_agent_lower):
        device_os = 'Windows'
    elif re.search(r'mac os|macintosh', user_agent_lower):
        device_os = 'macOS'
    elif re.search(r'linux', user_agent_lower):
        device_os = 'Linux'
    
    # Detect browser
    device_browser = 'unknown'
    if re.search(r'edg', user_agent_lower):
        device_browser = 'Edge'
    elif re.search(r'chrome', user_agent_lower):
        device_browser = 'Chrome'
    elif re.search(r'safari', user_agent_lower):
        device_browser = 'Safari'
    elif re.search(r'firefox', user_agent_lower):
        device_browser = 'Firefox'
    elif re.search(r'opera|opr', user_agent_lower):
        device_browser = 'Opera'
    
    return {
        'device_type': device_type,
        'device_os': device_os,
        'device_browser': device_browser
    }


def extract_client_ip(request) -> str:
    """
    Extract client IP address from request headers.
    Checks X-Forwarded-For, X-Real-IP, then REMOTE_ADDR.
    
    Returns:
        Client IP address as string, or '0.0.0.0' if not found
    """
    if not request:
        return '0.0.0.0'
    
    # Check X-Forwarded-For header (for proxies/load balancers)
    x_forwarded_for = request.META.get('HTTP_X_FORWARDED_FOR')
    if x_forwarded_for:
        ip = x_forwarded_for.split(',')[0].strip()
        try:
            ip_address(ip)
            return ip
        except ValueError:
            pass
    
    # Check X-Real-IP header
    x_real_ip = request.META.get('HTTP_X_REAL_IP')
    if x_real_ip:
        try:
            ip_address(x_real_ip)
            return x_real_ip
        except ValueError:
            pass
    
    # Fall back to REMOTE_ADDR
    remote_addr = request.META.get('REMOTE_ADDR', '0.0.0.0')
    try:
        ip_address(remote_addr)
        return remote_addr
    except ValueError:
        return '0.0.0.0'

def create_session_and_tokens(user, request, location=None):
    """
    Shared helper for creating device, session, and JWT tokens.
    Used by both local login and OAuth login serializers.
    
    Args:
        user: User instance to login
        request: Django request object (for User-Agent, IP)
        location: Optional location dict {city, country, latitude, longitude}
    
    Returns:
        {
            'user': User instance,
            'session': Session instance,
            'device': Device instance,
            'access_token': JWT access token string,
            'refresh_token': Plain refresh token string (to send to client),
            'device_info': {device_type, device_os, device_browser},
        }
    
    Flow:
        1. Extract device info from User-Agent
        2. Extract IP address from request
        3. Create/get device with fingerprint
        4. Generate plain refresh token + hash
        5. Create session with hashed refresh token
        6. Generate JWT access token with session_id claim
        7. Fetch location async if not provided
    """
    import hashlib
    import secrets
    import threading
    from datetime import timedelta
    from django.utils import timezone
    from rest_framework_simplejwt.tokens import RefreshToken
    from ..models import Device, Session
    from core.settings import DEBUG
    
    # Extract User-Agent
    user_agent = request.META.get('HTTP_USER_AGENT', '')
    
    # Parse device info from User-Agent
    device_info = parse_device_from_user_agent(user_agent)
    device_type = device_info.get('device_type', 'unknown')
    device_os = device_info.get('device_os', 'unknown')
    device_browser = device_info.get('device_browser', 'unknown')
    
    # Extract IP address
    ip_address = extract_client_ip(request)
    
    # Create device fingerprint: MD5 hash of browser|OS|device_type
    fingerprint_string = f"{device_browser}|{device_os}|{device_type}"
    device_fingerprint = hashlib.md5(fingerprint_string.encode()).hexdigest()
    
    # Get or create device
    device, _ = Device.objects.get_or_create(
        device_fingerprint=device_fingerprint,
        user=user,
        is_deleted=False,
        defaults={
            'device_os': f"{device_os}",
            'device_browser': f"{device_browser}",
            'device_type': device_type,
            'user_agent': user_agent,
            'ip_address': ip_address,
            'is_active': True
        }
    )
    
    # Generate refresh token: random 32-byte string, Base64 encoded
    refresh_token_plain = secrets.token_urlsafe(32)
    refresh_token_hash = hashlib.sha256(refresh_token_plain.encode()).hexdigest()
    
    # Create session with hashed refresh token and location
    session = Session.objects.create(
        user=user,
        device=device,
        refresh_token_hash=refresh_token_hash,
        refresh_token_expires_at=timezone.now() + timedelta(days=7),
        status='active',
        location=location  # Save provided location
    )
    
    # If location not provided, fetch it async in background
    if not location:
        thread = threading.Thread(
            target=_fetch_and_update_location,
            args=(session, ip_address),
            daemon=True
        )
        thread.start()
    
    # Generate JWT access token (5 min TTL) with session_id embedded
    refresh_jwt = RefreshToken.for_user(user)
    refresh_jwt['session_id'] = str(session.id)
    access_token = str(refresh_jwt.access_token)
    
    user.last_login = timezone.now()
    user.save(update_fields=['last_login'])

    return {
        'user': user,
        'session': session,
        'device': device,
        'access_token': access_token,
        'refresh_token': refresh_token_plain,  # Send plain token to client only
        'device_info': device_info,
    }


def _fetch_and_update_location(session, ip_address):
    """
    Fetch location from geo IP API in background and update session.
    Uses https://ip-api.com/.
    """
    import requests
    from django.utils import timezone
    from ..models import Session
    from core.settings import DEBUG
    
    if DEBUG != True:
        try:
            response = requests.get(
                f'http://ip-api.com/json/{ip_address}',
                timeout=5
            )
            
            if response.status_code == 200:
                data = response.json()
                location = {
                    'city': data.get('city', 'Unknown'),
                    'country': data.get('country', 'Unknown'),
                    'country_code': data.get('countryCode', 'Unknown'),
                    'latitude': data.get('lat'),
                    'longitude': data.get('lon'),
                    'timezone': data.get('timezone'),
                    'isp': data.get('org'),
                }
                
                # Update session with fetched location
                session.location = location
                session.save(update_fields=['location'])
        except Exception as e:
            # Silently fail - location is optional
            pass
    else:
        # In DEBUG mode: hardcoded Kathmandu location for localhost
        location = {
            "isp": "Cloudflare WARP",
            "city": "Kathmandu",
            "country": "Nepal",
            "latitude": 27.7108,
            "timezone": "Asia/Kathmandu",
            "longitude": 85.3251,
            "country_code": "NP"
        }
        
        # Update session with fetched location
        session.location = location
        session.save(update_fields=['location'])


def generate_unique_username(name, provider=None):
    """
    Generate a unique username with random UUID suffix for privacy.
    """
    import random
    from ..models import User
    
    # Clear spaces and convert to lowercase
    base_username = name.replace(' ', '').lower() if name else (provider or 'user')
    
    # Remove any special characters, keep only alphanumeric and underscore
    base_username = ''.join(c for c in base_username if c.isalnum() or c == '_')
    
    # If still empty after sanitization, use provider or default
    if not base_username:
        base_username = provider or 'user'
    
    # Check if base username exists
    if not User.objects.filter(username=base_username).exists():
        return base_username
    
    # Base username exists, try with random 8-digit suffix (3 attempts)
    for attempt in range(3):
        random_suffix = str(random.randint(10000000, 99999999))  # 8 digits
        username_with_suffix = f"{base_username}_{random_suffix}"
        
        if not User.objects.filter(username=username_with_suffix).exists():
            return username_with_suffix
    
    # If all 3 attempts collide (ultra-rare), use 12-digit suffix
    random_suffix = str(random.randint(100000000000, 999999999999))  # 12 digits
    return f"{base_username}_{random_suffix}"

