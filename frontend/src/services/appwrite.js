/**
 * Appwrite Service — Direct image uploads via REST API.
 *
 * Uses the Appwrite REST API with the server-side API key for uploads.
 * No SDK dependency — just fetch().
 *
 * Functions:
 * - uploadImage(file)     → upload to futsal bucket, returns file_id
 * - deleteImage(fileId)   → delete from bucket
 * - getImageUrl(fileId)   → build deterministic view URL
 */

const ENDPOINT = import.meta.env.VITE_APPWRITE_ENDPOINT;
const PROJECT_ID = import.meta.env.VITE_APPWRITE_PROJECT_ID;
const API_KEY = import.meta.env.VITE_APPWRITE_API_KEY;
const BUCKET_ID = import.meta.env.VITE_APPWRITE_FUTSAL_BUCKET_ID;

/**
 * Build a deterministic Appwrite file view URL (no API call).
 * @param {string} fileId
 * @returns {string} Full view URL, or '' if fileId is falsy
 */
export function getImageUrl(fileId) {
  if (!fileId) return '';
  return `${ENDPOINT}/storage/buckets/${BUCKET_ID}/files/${fileId}/view?project=${PROJECT_ID}`;
}

/**
 * Upload an image file to Appwrite Storage.
 * @param {File} file — browser File object
 * @returns {Promise<string>} file_id of the uploaded file
 */
export async function uploadImage(file) {
  const fileId = `unique_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;

  const formData = new FormData();
  formData.append('fileId', fileId);
  formData.append('file', file);

  const res = await fetch(
    `${ENDPOINT}/storage/buckets/${BUCKET_ID}/files`,
    {
      method: 'POST',
      headers: {
        'X-Appwrite-Project': PROJECT_ID,
        'X-Appwrite-Key': API_KEY,
      },
      body: formData,
    }
  );

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `Upload failed (${res.status})`);
  }

  const data = await res.json();
  return data['$id'];
}

/**
 * Delete an image from Appwrite Storage.
 * @param {string} fileId
 */
export async function deleteImage(fileId) {
  if (!fileId) return;

  const res = await fetch(
    `${ENDPOINT}/storage/buckets/${BUCKET_ID}/files/${fileId}`,
    {
      method: 'DELETE',
      headers: {
        'X-Appwrite-Project': PROJECT_ID,
        'X-Appwrite-Key': API_KEY,
      },
    }
  );

  if (!res.ok) {
    console.warn(`[Appwrite] Delete failed for ${fileId}: ${res.status}`);
  }
}
