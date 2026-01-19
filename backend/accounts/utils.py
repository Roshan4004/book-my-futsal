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
