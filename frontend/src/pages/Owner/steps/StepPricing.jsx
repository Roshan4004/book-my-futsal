/**
 * StepPricing.jsx — Step 2: Pricing
 * Fields: price_per_hour (required), min_booking_payment, qr_code (if min > 0)
 */
import React, { useState, useEffect } from 'react';
import { uploadImage, getImageUrl, deleteImage } from '../../../services/appwrite';

const StepPricing = ({ profile, onSave, saving }) => {
  const [form, setForm] = useState({
    price_per_hour: '',
    min_booking_payment: '0',
  });
  const [qrFileId, setQrFileId] = useState('');
  const [qrPreview, setQrPreview] = useState('');
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (profile) {
      setForm({
        price_per_hour: profile.price_per_hour || '',
        min_booking_payment: profile.min_booking_payment || '0',
      });
      if (profile.qr_code_file_id) {
        setQrFileId(profile.qr_code_file_id);
        setQrPreview(getImageUrl(profile.qr_code_file_id));
      }
    }
  }, [profile]);

  const minPayment = parseFloat(form.min_booking_payment) || 0;
  const needsQr = minPayment > 0;

  const validate = () => {
    const e = {};
    const price = parseFloat(form.price_per_hour);
    if (!form.price_per_hour || isNaN(price) || price <= 0) e.price_per_hour = 'Price per hour is required and must be > 0';
    if (needsQr && !qrFileId) e.qr_code = 'QR code image is required when minimum payment is set';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleQrUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setErrors({});
    try {
      // Delete old QR if exists
      if (qrFileId) await deleteImage(qrFileId);

      const newFileId = await uploadImage(file);
      setQrFileId(newFileId);
      setQrPreview(getImageUrl(newFileId));
    } catch (err) {
      setErrors({ qr_code: err.message || 'Upload failed' });
    } finally {
      setUploading(false);
    }
  };

  const removeQr = async () => {
    if (qrFileId) {
      try { await deleteImage(qrFileId); } catch (_) {}
    }
    setQrFileId('');
    setQrPreview('');
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!validate()) return;

    const data = {
      price_per_hour: form.price_per_hour,
      min_booking_payment: form.min_booking_payment || '0',
    };
    if (qrFileId) data.qr_code_file_id = qrFileId;

    onSave(data);
  };

  const inputClass = (field) =>
    `w-full px-4 py-3 rounded-xl border text-sm transition focus:outline-none focus:ring-2 ${
      errors[field]
        ? 'border-red-300 focus:ring-red-400 bg-red-50'
        : 'border-gray-200 focus:ring-green-400 bg-gray-50 focus:bg-white'
    }`;

  return (
    <form onSubmit={handleSubmit} className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-800 mb-1">Pricing</h2>
        <p className="text-sm text-gray-500">Set your hourly rate and payment requirements</p>
      </div>

      {/* Price per hour */}
      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-1.5">Price per Hour (Rs.) *</label>
        <div className="relative">
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 text-sm font-medium">Rs.</span>
          <input
            type="number"
            min="0"
            step="50"
            value={form.price_per_hour}
            onChange={(e) => setForm({ ...form, price_per_hour: e.target.value })}
            className={`${inputClass('price_per_hour')} pl-12`}
            placeholder="1200"
          />
        </div>
        {errors.price_per_hour && <p className="text-xs text-red-500 mt-1">{errors.price_per_hour}</p>}
      </div>

      {/* Min booking payment */}
      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-1.5">Minimum Booking Payment (Rs.)</label>
        <p className="text-xs text-gray-400 mb-2">Set to 0 if no advance payment is needed. If &gt; 0, a QR code is required for customers.</p>
        <div className="relative">
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 text-sm font-medium">Rs.</span>
          <input
            type="number"
            min="0"
            step="50"
            value={form.min_booking_payment}
            onChange={(e) => setForm({ ...form, min_booking_payment: e.target.value })}
            className={`${inputClass('min_booking_payment')} pl-12`}
            placeholder="0"
          />
        </div>
      </div>

      {/* QR Code — shown when min > 0 */}
      {needsQr && (
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1.5">Payment QR Code *</label>
          <p className="text-xs text-gray-400 mb-3">Upload your payment QR code (eSewa, Khalti, bank QR, etc.)</p>

          {qrPreview ? (
            <div className="relative inline-block">
              <img
                src={qrPreview}
                alt="QR Code"
                className="h-48 w-48 object-contain rounded-xl border border-gray-200 shadow-sm"
              />
              <button
                type="button"
                onClick={removeQr}
                className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-red-500 text-white flex items-center justify-center text-xs shadow-md hover:bg-red-600 transition"
              >
                ✕
              </button>
            </div>
          ) : (
            <label className="flex flex-col items-center justify-center h-48 w-full sm:w-48 border-2 border-dashed border-green-300 rounded-xl cursor-pointer hover:bg-green-50 transition">
              {uploading ? (
                <div className="h-8 w-8 rounded-full border-3 border-green-200 border-t-green-600 animate-spin" />
              ) : (
                <>
                  <svg className="h-8 w-8 text-green-400 mb-2" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 4v16m8-8H4" />
                  </svg>
                  <span className="text-xs text-green-600 font-medium">Upload QR</span>
                </>
              )}
              <input type="file" accept="image/*" onChange={handleQrUpload} className="hidden" />
            </label>
          )}
          {errors.qr_code && <p className="text-xs text-red-500 mt-1">{errors.qr_code}</p>}
        </div>
      )}

      {/* Submit */}
      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={saving || uploading}
          className="w-full sm:w-auto px-8 py-3 rounded-xl bg-gradient-to-r from-green-600 to-green-700 text-white font-bold text-sm shadow-md hover:shadow-xl active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {saving ? 'Saving...' : 'Save & Next →'}
        </button>
      </div>
    </form>
  );
};

export default StepPricing;
