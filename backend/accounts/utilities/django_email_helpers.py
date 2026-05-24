"""
Django SMTP Email Helper — for sending emails to arbitrary email addresses.

Used for futsal-related notifications where we send to the futsal contact_email
(or owner application contact_email), NOT the Appwrite user ID.

Appwrite emails require a user ID → only works for registered Appwrite users.
Django emails go to any email address → perfect for futsal contact emails.

The email body/templates remain the same — only the delivery method changes.
"""

import threading
from django.core.mail import EmailMessage
from django.conf import settings


def send_email_django(subject, html_content, recipient_email, from_email=None):
    """
    Send an HTML email via Django's SMTP backend.
    
    Args:
        subject: Email subject line
        html_content: Full HTML body (rendered template)
        recipient_email: Target email address (string)
        from_email: Optional sender override (defaults to DEFAULT_FROM_EMAIL)
    
    Returns:
        True on success, False on failure
    """
    try:
        email = EmailMessage(
            subject=subject,
            body=html_content,
            from_email=from_email or settings.DEFAULT_FROM_EMAIL,
            to=[recipient_email],
        )
        email.content_subtype = 'html'  # Send as HTML
        email.send(fail_silently=False)
        return True
    except Exception as e:
        print(f"[DJANGO EMAIL] Failed to send to {recipient_email}: {str(e)}")
        return False


def send_email_django_async(subject, html_content, recipient_email, from_email=None):
    """
    Non-blocking wrapper — sends email in a background thread.
    Same args as send_email_django().
    """
    def _send():
        send_email_django(subject, html_content, recipient_email, from_email)
    
    thread = threading.Thread(target=_send, daemon=True)
    thread.start()
