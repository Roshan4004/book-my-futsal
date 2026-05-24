/**
 * StepBasics.jsx — Step 1: Profile Basics
 * Fields: name, description, location, contact_phone, contact_email
 */
import React, { useState, useEffect } from 'react';

const StepBasics = ({ profile, onSave, saving }) => {
  const [form, setForm] = useState({
    name: '',
    description: '',
    location: '',
    contact_phone: '',
    contact_email: '',
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    if (profile) {
      setForm({
        name: profile.name || '',
        description: profile.description || '',
        location: profile.location || '',
        contact_phone: profile.contact_phone || '',
        contact_email: profile.contact_email || '',
      });
    }
  }, [profile]);

  const validate = () => {
    const e = {};
    if (!form.name.trim()) e.name = 'Futsal name is required';
    if (!form.description.trim()) e.description = 'Description is required';
    if (!form.location.trim() || form.location.trim().length < 5) e.location = 'Address must be at least 5 characters';
    if (!form.contact_phone.trim() || !/^\d{10}$/.test(form.contact_phone.trim())) e.contact_phone = 'Phone must be exactly 10 digits';
    if (!form.contact_email.trim() || !/\S+@\S+\.\S+/.test(form.contact_email.trim())) e.contact_email = 'Valid email is required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    if (validate()) onSave(form);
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
        <h2 className="text-xl font-bold text-gray-800 mb-1">Profile Basics</h2>
        <p className="text-sm text-gray-500">Tell us about your futsal venue</p>
      </div>

      {/* Name */}
      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-1.5">Futsal Name *</label>
        <input
          type="text"
          value={form.name}
          onChange={(e) => setForm({ ...form, name: e.target.value })}
          className={inputClass('name')}
          placeholder="e.g. Central Futsal Arena"
        />
        {errors.name && <p className="text-xs text-red-500 mt-1">{errors.name}</p>}
      </div>

      {/* Description */}
      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-1.5">Description *</label>
        <textarea
          rows={3}
          value={form.description}
          onChange={(e) => setForm({ ...form, description: e.target.value })}
          className={inputClass('description')}
          placeholder="Describe your futsal venue, facilities, and what makes it special..."
        />
        {errors.description && <p className="text-xs text-red-500 mt-1">{errors.description}</p>}
      </div>

      {/* Location */}
      <div>
        <label className="block text-sm font-semibold text-gray-700 mb-1.5">Address / Location *</label>
        <input
          type="text"
          value={form.location}
          onChange={(e) => setForm({ ...form, location: e.target.value })}
          className={inputClass('location')}
          placeholder="e.g. Thamel, Kathmandu"
        />
        {errors.location && <p className="text-xs text-red-500 mt-1">{errors.location}</p>}
      </div>

      {/* Phone & Email row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1.5">Contact Phone *</label>
          <input
            type="text"
            value={form.contact_phone}
            onChange={(e) => setForm({ ...form, contact_phone: e.target.value.replace(/\D/g, '').slice(0, 10) })}
            className={inputClass('contact_phone')}
            placeholder="9812345678"
            maxLength={10}
          />
          {errors.contact_phone && <p className="text-xs text-red-500 mt-1">{errors.contact_phone}</p>}
        </div>
        <div>
          <label className="block text-sm font-semibold text-gray-700 mb-1.5">Contact Email *</label>
          <input
            type="email"
            value={form.contact_email}
            onChange={(e) => setForm({ ...form, contact_email: e.target.value })}
            className={inputClass('contact_email')}
            placeholder="info@yourfutsal.com"
          />
          {errors.contact_email && <p className="text-xs text-red-500 mt-1">{errors.contact_email}</p>}
        </div>
      </div>

      {/* Submit */}
      <div className="flex justify-end pt-2">
        <button
          type="submit"
          disabled={saving}
          className="w-full sm:w-auto px-8 py-3 rounded-xl bg-gradient-to-r from-green-600 to-green-700 text-white font-bold text-sm shadow-md hover:shadow-xl active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {saving ? 'Saving...' : 'Save & Next →'}
        </button>
      </div>
    </form>
  );
};

export default StepBasics;
