"""
OAuth token validation helpers for Google and Facebook.

Handles:
- Validating OAuth tokens with proper error handling
- Extracting user information from OAuth providers
- Sanitizing errors for user-facing responses
"""

import requests
import urllib
import os, json
import logging
from dotenv import load_dotenv

load_dotenv()

GOOGLE_CLIENT_ID = os.getenv('GOOGLE_OAUTH2_CLIENT_ID')
FACEBOOK_APP_ID = os.getenv('FACEBOOK_APP_ID')
logger = logging.getLogger(__name__)


def validate_google_token(token):
    """
    Validate Google token and get user details.
    
    Args:
        token (str): Google access token
        
    Returns:
        dict: {
            'id': Google user ID,
            'email': User email,
            'name': User full name,
            'picture': Profile picture URL,
            'given_name': First name,
            'family_name': Last name,
            'locale': User locale
        }
        
    Raises:
        Exception: If token validation fails (sanitized message)
    """
    try:
        url = 'https://oauth2.googleapis.com/tokeninfo'
        params = {'id_token': token}
        
        response = requests.get(url, params=params, timeout=5)
        
        if response.status_code != 200:
            logger.warning(f"Google token validation failed with status {response.status_code}")
            raise Exception("Google authentication failed")
        
        user_info = response.json()
        
        # Check for error in response
        if 'error' in user_info:
            logger.warning(f"Google token error: {user_info.get('error')}")
            raise Exception("Google authentication failed")
        
        # Validate required fields
        if 'email' not in user_info or 'sub' not in user_info:
            logger.warning("Google token missing required fields")
            raise Exception("Google authentication failed")
        
        # Validate app client ID
        if user_info.get('azp', '') != GOOGLE_CLIENT_ID:
            logger.warning(f"Google token app ID mismatch")
            raise Exception("Google authentication failed")
        
        return {
            'id': user_info.get('sub'),
            'email': user_info.get('email'),
            'name': user_info.get('name', ''),
            'picture': user_info.get('picture', ''),
            'given_name': user_info.get('given_name', ''),
            'family_name': user_info.get('family_name', '')
        }
    except requests.exceptions.RequestException as e:
        logger.error(f"Google OAuth request failed: {str(e)}")
        raise Exception("Google authentication failed. Please try again.")
    except Exception as e:
        if "authentication failed" in str(e):
            raise
        logger.error(f"Google OAuth validation error: {str(e)}")
        raise Exception("Google authentication failed. Please try again.")


def validate_facebook_token(token):
    """
    Validate Facebook token and get user details.
    
    Args:
        token (str): Facebook access token
        
    Returns:
        dict: {
            'id': Facebook user ID,
            'email': User email (may be None if permission denied),
            'name': User full name,
            'picture': Profile picture URL,
            'location': City/country info
        }
        
    Raises:
        Exception: If token validation fails (sanitized message)
    """
    try:
        # Build batch request - 2 calls in 1 HTTP request for performance
        batch_request = '[{"method":"GET","relative_url":"me?fields=id,email,name,picture.type(large),location"}, {"method":"GET","relative_url":"app?fields=id,name"}]'
        batch_request_encoded = urllib.parse.quote_plus(batch_request)

        # Prepare batch params
        data_params = f'access_token={token}&batch={batch_request_encoded}'
        data_params_encoded = data_params.encode()
        fb_url = 'https://graph.facebook.com/'

        # POST the batch request
        response = urllib.request.urlopen(fb_url, data_params_encoded, timeout=5)
        batch_data = response.read()
        batch_responses = json.loads(batch_data.decode("utf-8"))
        
        # Validate we got 2 responses
        if not isinstance(batch_responses, list) or len(batch_responses) < 2:
            logger.warning("Invalid batch response structure from Facebook")
            raise Exception("Facebook authentication failed")
        
        user_response = batch_responses[0]
        app_response = batch_responses[1]
        
        # Check user request status
        if user_response.get('code') != 200:
            logger.warning(f"Facebook user request failed with code {user_response.get('code')}")
            raise Exception("Facebook authentication failed")
        
        # Check app request status
        if app_response.get('code') != 200:
            logger.warning(f"Facebook app request failed with code {app_response.get('code')}")
            raise Exception("Facebook authentication failed")
        
        # Parse user details from response body (body is stringified JSON)
        user_info = json.loads(user_response['body'])
        
        # Parse app info from response body
        app_info = json.loads(app_response['body'])
        
        # Validate app ID matches our configuration
        if app_info.get('id') != FACEBOOK_APP_ID:
            logger.warning(f"Facebook app ID mismatch")
            raise Exception("Facebook authentication failed")
        
        # Check for errors in user info
        if 'error' in user_info:
            logger.warning(f"Facebook user API error")
            raise Exception("Facebook authentication failed")
        
        # Validate required fields (ID is required, email is optional)
        if 'id' not in user_info:
            logger.warning("Facebook token missing user ID")
            raise Exception("Facebook authentication failed")
        
        # Extract picture URL
        picture_url = ''
        if 'picture' in user_info and 'data' in user_info['picture']:
            picture_url = user_info['picture']['data'].get('url', '')
        
        # Extract location info if available
        location_str = ''
        if 'location' in user_info:
            location_str = user_info['location'].get('name', '')
        
        return {
            'id': user_info.get('id'),
            'email': user_info.get('email'),  # May be None if permission denied
            'name': user_info.get('name', ''),
            'picture': picture_url,
            'location': location_str,
        }
    except urllib.error.URLError as e:
        logger.error(f"Facebook OAuth network error: {str(e)}")
        raise Exception("Facebook authentication failed. Please try again.")
    except json.JSONDecodeError as e:
        logger.error(f"Facebook OAuth JSON parse error: {str(e)}")
        raise Exception("Facebook authentication failed. Please try again.")
    except Exception as e:
        if "authentication failed" in str(e):
            raise
        logger.error(f"Facebook OAuth validation error: {str(e)}")
        raise Exception("Facebook authentication failed. Please try again.")


def get_oauth_user_info(token, provider):
    """
    Get user info from OAuth provider.
    
    Args:
        token (str): OAuth access token
        provider (str): 'google' or 'facebook'
        
    Returns:
        dict: User info from provider
        
    Raises:
        Exception: If validation fails (sanitized message)
    """
    try:
        provider_lower = provider.lower()
        
        if provider_lower == 'google':
            return validate_google_token(token)
        elif provider_lower == 'facebook':
            return validate_facebook_token(token)
        else:
            raise Exception(f"Unsupported provider: {provider}")
    except Exception as e:
        # Re-raise with sanitized message
        raise
