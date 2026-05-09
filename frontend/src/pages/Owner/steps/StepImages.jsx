/**
 * StepImages.jsx — Step 3: Images
 * - Main image (required) → Appwrite upload → PATCH main_image_file_id
 * - Gallery images (optional) → Appwrite upload → POST /futsal/me/images/add/
 * - Load existing gallery via GET /futsal/me/images/
 * - Delete gallery images via DELETE /futsal/me/{id}/delete_image/
 */
import React, { useState, useEffect } from 'react';
import { uploadImage, getImageUrl, deleteImage as deleteAppwriteImage } from '../../../services/appwrite';
import api from '../../../services/api';

const StepImages = ({ profile, onSave, refreshProfile }) => {
  const [mainFileId, setMainFileId] = useState('');
  const [mainPreview, setMainPreview] = useState('');
  const [gallery, setGallery] = useState([]);
  const [uploading, setUploading] = useState(false);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const [error, setError] = useState(null);

  // Pre-fill from profile
  useEffect(() => {
    if (profile) {
      if (profile.main_image_file_id) {
        setMainFileId(profile.main_image_file_id);
        setMainPreview(profile.main_image_url || getImageUrl(profile.main_image_file_id));
      }
    }
  }, [profile]);

  // Load gallery images
  useEffect(() => {
    const fetchImages = async () => {
      try {
        const res = await api.get('/futsal/me/images/');
        if (res.data?.success) {
          setGallery(res.data.data.images || []);
        }
      } catch (_) {}
    };
    fetchImages();
  }, []);

  // ── Main image upload ────────────────────────────────────
  const handleMainUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setError(null);
    try {
      // Delete old if exists
      if (mainFileId) {
        try { await deleteAppwriteImage(mainFileId); } catch (_) {}
      }

      const newFileId = await uploadImage(file);

      // Save to backend
      const res = await api.patch('/futsal/me/update/', { main_image_file_id: newFileId });
      if (res.data?.success) {
        setMainFileId(newFileId);
        setMainPreview(getImageUrl(newFileId));
        await refreshProfile();
      } else {
        throw new Error(res.data?.message || 'Failed to save');
      }
    } catch (err) {
      setError(err.message || 'Main image upload failed');
    } finally {
      setUploading(false);
    }
  };

  // ── Gallery image upload ─────────────────────────────────
  const handleGalleryUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;

    setUploadingGallery(true);
    setError(null);
    try {
      for (const file of files) {
        const fileId = await uploadImage(file);

        // Register in backend
        const res = await api.post('/futsal/me/images/add/', {
          appwrite_file_id: fileId,
          display_order: gallery.length,
        });

        if (res.data?.success) {
          setGallery((prev) => [...prev, res.data.data.image]);
        }
      }
    } catch (err) {
      setError(err.message || 'Gallery upload failed');
    } finally {
      setUploadingGallery(false);
    }
  };

  // ── Delete gallery image ─────────────────────────────────
  const handleDeleteGallery = async (image) => {
    setDeleting(image.id);
    try {
      await api.delete(`/futsal/me/${image.id}/delete_image/`);
      setGallery((prev) => prev.filter((img) => img.id !== image.id));
    } catch (err) {
      setError('Failed to delete image');
    } finally {
      setDeleting(null);
    }
  };

  const hasMain = Boolean(mainFileId);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-gray-800 mb-1">Images</h2>
        <p className="text-sm text-gray-500">Upload your futsal's main image and gallery photos</p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>
      )}

      {/* ── Main Image ──────────────────────────────────────── */}
      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-2">Main Image *</label>
        <p className="text-xs text-gray-400 mb-3">This is the primary image customers will see</p>

        {mainPreview ? (
          <div className="relative inline-block">
            <img
              src={mainPreview}
              alt="Main"
              className="h-56 w-full sm:w-80 object-cover rounded-2xl border border-gray-200 shadow-md"
            />
            <label className="absolute bottom-3 right-3 px-3 py-1.5 rounded-lg bg-white/90 text-xs font-semibold text-green-700 cursor-pointer hover:bg-white transition shadow-sm">
              Change
              <input type="file" accept="image/*" onChange={handleMainUpload} className="hidden" />
            </label>
          </div>
        ) : (
          <label className="flex flex-col items-center justify-center h-56 w-full sm:w-80 border-2 border-dashed border-green-300 rounded-2xl cursor-pointer hover:bg-green-50 transition">
            {uploading ? (
              <div className="h-10 w-10 rounded-full border-4 border-green-200 border-t-green-600 animate-spin" />
            ) : (
              <>
                <svg className="h-10 w-10 text-green-400 mb-3" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 21h16.5A2.25 2.25 0 0022.5 18.75V5.25A2.25 2.25 0 0020.25 3H3.75A2.25 2.25 0 001.5 5.25v13.5A2.25 2.25 0 003.75 21z" />
                </svg>
                <span className="text-sm text-green-600 font-semibold">Click to upload main image</span>
                <span className="text-xs text-gray-400 mt-1">JPG, PNG up to 5MB</span>
              </>
            )}
            <input type="file" accept="image/*" onChange={handleMainUpload} className="hidden" />
          </label>
        )}
      </div>

      {/* ── Gallery Images ──────────────────────────────────── */}
      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-2">Gallery Images (Optional)</label>
        <p className="text-xs text-gray-400 mb-3">Add more photos of your venue, courts, facilities, etc.</p>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          {gallery.map((img) => (
            <div key={img.id} className="relative group rounded-xl overflow-hidden border border-gray-200 shadow-sm">
              <img
                src={img.image_url || getImageUrl(img.appwrite_file_id)}
                alt="Gallery"
                className="h-32 w-full object-cover"
              />
              <button
                type="button"
                onClick={() => handleDeleteGallery(img)}
                disabled={deleting === img.id}
                className="absolute top-1.5 right-1.5 h-6 w-6 rounded-full bg-red-500/90 text-white flex items-center justify-center text-xs opacity-0 group-hover:opacity-100 transition hover:bg-red-600 disabled:opacity-50"
              >
                {deleting === img.id ? '…' : '✕'}
              </button>
            </div>
          ))}

          {/* Upload new gallery */}
          <label className="flex flex-col items-center justify-center h-32 border-2 border-dashed border-gray-300 rounded-xl cursor-pointer hover:bg-green-50 hover:border-green-300 transition">
            {uploadingGallery ? (
              <div className="h-6 w-6 rounded-full border-3 border-green-200 border-t-green-600 animate-spin" />
            ) : (
              <>
                <svg className="h-6 w-6 text-gray-400 mb-1" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                </svg>
                <span className="text-xs text-gray-500">Add photos</span>
              </>
            )}
            <input type="file" accept="image/*" multiple onChange={handleGalleryUpload} className="hidden" />
          </label>
        </div>
      </div>

      {/* ── Next Button ─────────────────────────────────────── */}
      <div className="flex justify-end pt-2">
        <button
          type="button"
          onClick={onSave}
          disabled={!hasMain}
          className="w-full sm:w-auto px-8 py-3 rounded-xl bg-gradient-to-r from-green-600 to-green-700 text-white font-bold text-sm shadow-md hover:shadow-xl active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {hasMain ? 'Next →' : 'Upload main image first'}
        </button>
      </div>
    </div>
  );
};

export default StepImages;
