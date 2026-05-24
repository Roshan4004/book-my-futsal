"""
Appwrite helpers for the futsal app.

Key design: We store Appwrite FILE IDs (not full URLs) in the database.
URLs are built deterministically using build_appwrite_url() — NO API call needed.
URL pattern: {endpoint}/storage/buckets/{bucket_id}/files/{file_id}/view?project={project_id}

Functions:
- build_appwrite_url: Build view URL from file_id (no API call)
- upload_futsal_image_to_appwrite: Upload image, returns file_id
- delete_futsal_image_from_appwrite: Delete image by file_id
"""

from appwrite.client import Client
from appwrite.services.storage import Storage
from appwrite.input_file import InputFile
from appwrite.id import ID
import os
from dotenv import load_dotenv

load_dotenv()


def _get_appwrite_client():
    """Create and return a configured Appwrite client."""
    client = Client()
    (client
        .set_endpoint(os.getenv('APPWRITE_API_ENDPOINT'))
        .set_project(os.getenv('APPWRITE_PROJECT_ID'))
        .set_key(os.getenv('APPWRITE_API_KEY'))
    )
    return client


def build_appwrite_url(file_id, bucket_id=None):
    """
    Build a deterministic Appwrite file view URL from a file ID.
    No API call needed — the URL pattern is predictable.
    
    URL: {endpoint}/storage/buckets/{bucket_id}/files/{file_id}/view?project={project_id}
    
    Args:
        file_id: Appwrite file ID
        bucket_id: Optional bucket ID. Defaults to APPWRITE_FUTSAL_BUCKET_ID.
        
    Returns:
        str: Full view URL, or empty string if file_id is falsy
    """
    if not file_id:
        return ''
    
    endpoint = os.getenv('APPWRITE_API_ENDPOINT')
    project_id = os.getenv('APPWRITE_PROJECT_ID')
    bucket_id = bucket_id or os.getenv('APPWRITE_FUTSAL_BUCKET_ID')
    
    return f"{endpoint}/storage/buckets/{bucket_id}/files/{file_id}/view?project={project_id}"


def upload_futsal_image_to_appwrite(image_file):
    """
    Upload a futsal image to Appwrite Storage (APPWRITE_FUTSAL_BUCKET_ID).
    Returns the FILE ID (not the full URL).
    
    Args:
        image_file: Django UploadedFile or file-like object with .read() and .name
        
    Returns:
        str: Appwrite file ID of the uploaded file
        
    Raises:
        Exception: If upload fails
    """
    try:
        client = _get_appwrite_client()
        storage = Storage(client)
        bucket_id = os.getenv('APPWRITE_FUTSAL_BUCKET_ID')
        
        # Read file content and create InputFile
        file_content = image_file.read()
        input_file = InputFile.from_bytes(file_content, filename=image_file.name)
        
        result = storage.create_file(
            bucket_id=bucket_id,
            file_id=ID.unique(),
            file=input_file
        )
        
        # Return just the file ID — URL can be built via build_appwrite_url()
        return result['$id']
    
    except Exception as e:
        print(f"Failed to upload futsal image to Appwrite: {str(e)}")
        raise e


def delete_futsal_image_from_appwrite(file_id):
    """
    Delete a futsal image from Appwrite Storage using its file ID.
    Fails silently on error (non-critical operation).
    
    Args:
        file_id: The Appwrite file ID to delete
    """
    if not file_id:
        return
    
    try:
        bucket_id = os.getenv('APPWRITE_FUTSAL_BUCKET_ID')
        client = _get_appwrite_client()
        storage = Storage(client)
        storage.delete_file(bucket_id=bucket_id, file_id=file_id)
    
    except Exception as e:
        # Fail silently — missing image isn't critical
        print(f"Failed to delete futsal image from Appwrite (Silent): {str(e)}")
        pass
