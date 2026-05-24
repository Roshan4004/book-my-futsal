from appwrite.client import Client
from appwrite.services.messaging import Messaging
from appwrite.services.users import Users
from appwrite.services.storage import Storage
from appwrite.input_file import InputFile
from appwrite.id import ID
import os, datetime, re
from dotenv import load_dotenv
from django.template.loader import render_to_string
from django.utils.html import strip_tags

load_dotenv()


def create_appwrite_user(user_id, email, full_name):
    """
    Create Appwrite shadow user synchronously.
    Should be called from async context (background thread).
    
    Args:
        user_id (str): Django user ID (as string for Appwrite)
        email (str): User email address
        full_name (str): User full name
    """
    try:
        client = Client()
        (client
            .set_endpoint(os.getenv('APPWRITE_API_ENDPOINT'))
            .set_project(os.getenv('APPWRITE_PROJECT_ID'))
            .set_key(os.getenv('APPWRITE_API_KEY'))
        )
        
        users = Users(client)
        
        # Create Appwrite user with Django user ID as userId
        appwrite_user = users.create(
            user_id=user_id,
            email=email,
            name=full_name
        )
        
        return appwrite_user
    
    except Exception as e:
        print(f"Failed to create Appwrite user: {str(e)}")
        return None


def send_email_appwrite(message_id, subject, html, user_id):
    """Send email via Appwrite Messaging service."""
    try:
        client = Client()

        (client
        .set_endpoint(os.getenv('APPWRITE_API_ENDPOINT'))
        .set_project(os.getenv('APPWRITE_PROJECT_ID'))
        .set_key(os.getenv('APPWRITE_API_KEY'))
        )

        messaging = Messaging(client)

        result = messaging.create_email(
            message_id = message_id,
            subject = subject,
            content = html,
            topics = [],                                # optional
            users = [user_id],                                 # optional
            targets = [],                               # optional
            cc = [],                                    # optional
            bcc = [],                                   # optional
            attachments = [],
            draft = False,                              # optional
            html = True,                               # optional
            scheduled_at = None                           # optional
        )
        return result
    except Exception as e:
        print(f"Failed to send email via Appwrite: {str(e)}")
        return None

def upload_image_to_appwrite(image_file):
    """
    Upload an image to Appwrite Storage bucket.
    Returns the view URL of the uploaded file.
    """
    try:
        client = Client()
        (client
            .set_endpoint(os.getenv('APPWRITE_API_ENDPOINT'))
            .set_project(os.getenv('APPWRITE_PROJECT_ID'))
            .set_key(os.getenv('APPWRITE_API_KEY'))
        )
        
        storage = Storage(client)
        bucket_id = os.getenv('APPWRITE_USER_BUCKET_ID')
        
        # Read file content and create InputFile
        file_content = image_file.read()
        input_file = InputFile.from_bytes(file_content, filename=image_file.name)
        
        result = storage.create_file(
            bucket_id=bucket_id,
            file_id=ID.unique(),
            file=input_file
        )
        
        file_id = result['$id']
        project_id = os.getenv('APPWRITE_PROJECT_ID')
        endpoint = os.getenv('APPWRITE_API_ENDPOINT')
        
        # Construct View URL manually to avoid extra API call if possible, 
        # or we could use storage.get_file_view(bucket_id, file_id) but that returns binary usually or a redirect.
        # Format: {endpoint}/storage/buckets/{bucketId}/files/{fileId}/view?project={projectId}&mode=admin
        
        # Using the standard URL pattern for Appwrite Cloud/Self-hosted
        view_url = f"{endpoint}/storage/buckets/{bucket_id}/files/{file_id}/view?project={project_id}&mode=admin"
        return view_url

    except Exception as e:
        print(f"Failed to upload image to Appwrite: {str(e)}")
        raise e

def delete_image_from_appwrite(image_url):
    """
    Delete an image from Appwrite Storage using its URL.
    Extracts file_id from URL using regex.
    Fails silently on error.
    """
    if not image_url:
        return
        
    try:
        # Extract file_id from URL
        # URL pattern: .../files/{file_id}/view...
        match = re.search(r'/files/([^/]+)/view', image_url)
        if not match:
            return

        file_id = match.group(1)
        bucket_id = os.getenv('APPWRITE_USER_BUCKET_ID')
        
        client = Client()
        (client
            .set_endpoint(os.getenv('APPWRITE_API_ENDPOINT'))
            .set_project(os.getenv('APPWRITE_PROJECT_ID'))
            .set_key(os.getenv('APPWRITE_API_KEY'))
        )
        
        storage = Storage(client)
        storage.delete_file(bucket_id=bucket_id, file_id=file_id)
        
    except Exception as e:
        # Fail silently
        print(f"Failed to delete image from Appwrite (Silent): {str(e)}")
        pass

# WILL REMOVE LATER
def test(request):
    from django.utils import timezone
    
    context = {
        'username': "Roshan",
        'code': 123121,
        'verification_link': "https://google.com",
    }
                
    # Render HTML template
    html_message = render_to_string('accounts/verification_email.html', context, request)
    # with open("output.html", "w", encoding='utf-8') as f:
    #     f.write(html_message)
            # plain_message = strip_tags(html_message)
    current_timestamp = f"{datetime.datetime.now().timestamp():.0f}"
    email_code=f"{current_timestamp}-test-email-verification"
    ok=send_email_appwrite(email_code, "Account Email Verification", html_message, "696cd92800325901f2dc")
    # print(ok)

