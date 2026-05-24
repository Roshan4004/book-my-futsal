"""
Email helpers for the futsal app.

Single unified function for all application-related emails:
- FReq: New application → admin notification (via Appwrite — admin has Appwrite user)
- FApr: Application approved → owner notification (via Django SMTP — to contact_email)
- FRej: Application rejected → owner notification (via Django SMTP — to contact_email)

Owner emails use Django SMTP because we send to the futsal contact_email,
not the Appwrite user ID. Appwrite only accepts user IDs for messaging,
but the futsal contact email may differ from the owner's account email.
"""

import os
import threading
import datetime
from django.template.loader import render_to_string
from accounts.utilities.appwrite_helpers import send_email_appwrite
from accounts.utilities.django_email_helpers import send_email_django


# ─────────────────────────────────────────────────────────
# Config: action → (template, subject builder, prefix, recipient)
# ─────────────────────────────────────────────────────────

EMAIL_CONFIG = {
    'request': {
        'template': 'futsal/emails/new_application_admin.html',
        'subject': lambda app, futsal: f"New Owner Application: {app.futsal_name}",
        'prefix': 'FReq',
        'to': 'admin',  # send to APPWRITE_ADMIN_USER_ID via Appwrite
    },
    'approve': {
        'template': 'futsal/emails/application_approved.html',
        'subject': lambda app, futsal: f"🎉 Your Futsal Application is Approved — {futsal.name if futsal else app.futsal_name}",
        'prefix': 'FApr',
        'to': 'owner',  # send to contact_email via Django SMTP
    },
    'reject': {
        'template': 'futsal/emails/application_rejected.html',
        'subject': lambda app, futsal: f"Update on Your Futsal Application — {app.futsal_name}",
        'prefix': 'FRej',
        'to': 'owner',  # send to contact_email via Django SMTP
    },
}


def send_application_email_async(application, action, futsal=None, request=None):
    """
    Unified email sender for all application actions.
    Runs in a background thread (non-blocking).
    
    - Admin emails → Appwrite (admin has Appwrite user ID)
    - Owner emails → Django SMTP (sent to application.contact_email)
    
    Args:
        application: OwnerApplication instance
        action: 'request' | 'approve' | 'reject'
        futsal: Futsal instance (only needed for 'approve', optional for others)
        request: Django request object (for template context like frontend URL)
    """
    if action not in EMAIL_CONFIG:
        print(f"[FUTSAL EMAIL] Unknown action: {action}")
        return
    
    def _send():
        try:
            config = EMAIL_CONFIG[action]
            user = application.user
            
            # Build context (shared base + action-specific)
            context = _build_context(application, action, futsal, request)
            
            # Render HTML
            html_message = render_to_string(config['template'], context, request)
            
            # Build subject
            subject = config['subject'](application, futsal)
            
            if config['to'] == 'admin':
                # ── Admin notification via Appwrite ──────────────
                user_unique = user.email.split("@")[0] if user.email else str(user.id)[:8]
                email_id = f"{config['prefix']}-{user_unique[:18]}-{datetime.datetime.now().timestamp():.0f}"
                print(f"[FUTSAL EMAIL] Sending {action} email via Appwrite: {email_id}")
                
                admin_user_id = os.getenv('APPWRITE_ADMIN_USER_ID')
                if admin_user_id:
                    send_email_appwrite(email_id, subject, html_message, admin_user_id)
                else:
                    print(f"[FUTSAL EMAIL] APPWRITE_ADMIN_USER_ID not set — skipping admin notification for '{application.futsal_name}'")
            else:
                # ── Owner notification via Django SMTP ───────────
                # Send to the application contact_email (futsal contact email)
                recipient = application.contact_email or user.email
                print(f"[FUTSAL EMAIL] Sending {action} email via Django SMTP to: {recipient}")
                
                ok = send_email_django(subject, html_message, recipient)
                if ok:
                    print(f"[FUTSAL EMAIL] Successfully sent {action} email to {recipient}")
                else:
                    print(f"[FUTSAL EMAIL] Failed to send {action} email to {recipient}")
            
        except Exception as e:
            print(f"[FUTSAL EMAIL] Failed to send {action} email: {str(e)}")
    
    thread = threading.Thread(target=_send, daemon=True)
    thread.start()


def _build_context(application, action, futsal=None, request=None):
    """
    Build template context based on action type.
    Shared fields + action-specific fields.
    """
    user = application.user
    
    # Shared context
    context = {
        'applicant_name': user.full_name or user.email,
        'applicant_email': user.email,
        'futsal_name': application.futsal_name,
        'phone_number': application.phone_number,
        'address': application.address,
        'contact_email': application.contact_email,
        'admin_notes': application.admin_notes or '',
        'COMPANY_NAME': os.getenv('COMPANY_NAME', 'BookMyFutsal'),
    }
    
    if action == 'request':
        context['message'] = application.message or 'No additional message'
        context['applied_at'] = application.created_at
    
    elif action == 'approve':
        from accounts.utilities.context_data import get_frontend_url
        frontend_url = get_frontend_url(request) if request else 'http://localhost:3000'
        context['owner_name'] = user.full_name or user.email
        context['futsal_name'] = futsal.name if futsal else application.futsal_name
        context['dashboard_url'] = f"{frontend_url}futsal/onboarding"
    
    elif action == 'reject':
        context['owner_name'] = user.full_name or user.email
    
    return context
