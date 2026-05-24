import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import api from '../../services/api';
import { 
  FiMapPin, FiPhone, FiMail, FiDollarSign, FiCreditCard, 
  FiEdit2, FiX, FiCheck, FiImage, FiCalendar, FiClock, FiAlertCircle, FiArrowLeft 
} from 'react-icons/fi';
import { useAuth } from '../../hooks/useAuth';
import { uploadImage } from '../../services/appwrite';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// Helper to format time strings from "HH:MM:SS" to "HH:MM"
const fmtTime = (t) => t ? t.slice(0, 5) : '';

function getClosingOptions(openingTime) {
  if (!openingTime) return [];
  const [openH, openM] = openingTime.split(':').map(Number);
  const min = openM.toString().padStart(2, '0');
  const options = [];
  for (let h = openH + 1; h <= 23; h++) {
    options.push(`${h.toString().padStart(2, '0')}:${min}`);
  }
  return options;
}

const OwnerVenueProfile = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  
  const [loading, setLoading] = useState(true);
  const [futsal, setFutsal] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const [closures, setClosures] = useState([]); // Fetch simple summary
  
  // Basics Editor State
  const [isEditingBasics, setIsEditingBasics] = useState(false);
  const [savingBasics, setSavingBasics] = useState(false);
  const [basicsForm, setBasicsForm] = useState({});
  const [basicsError, setBasicsError] = useState(null);

  // Schedule Modal State
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [scheduleForm, setScheduleForm] = useState([]);
  const [scheduleError, setScheduleError] = useState(null);
  const [copySourceDay, setCopySourceDay] = useState(null);

  // Image Upload State
  const avatarRef = useRef(null);
  const [uploadingImage, setUploadingImage] = useState(false);

  // Gallery Modal State
  const [showGalleryModal, setShowGalleryModal] = useState(false);
  const [galleryImages, setGalleryImages] = useState([]);
  const galleryInputRef = useRef(null);
  const [uploadingGallery, setUploadingGallery] = useState(false);
  const [deletingGalleryId, setDeletingGalleryId] = useState(null);

  // Load Data
  const loadProfile = async () => {
    try {
      setLoading(true);
      const [profileRes, closuresRes] = await Promise.all([
        api.get('/futsal/me/profile/'),
        api.get('/slots/closures/list/')
      ]);
      
      if (profileRes.data?.success) {
        setFutsal(profileRes.data.data.futsal);
        setSchedules(profileRes.data.data.futsal.weekly_schedules || []);
        setGalleryImages(profileRes.data.data.futsal.images || []);
      }
      if (closuresRes.data?.success) {
        setClosures(closuresRes.data.data.closures || []);
      }
      
      return profileRes.data?.data?.futsal?.weekly_schedules || [];
    } catch (error) {
      console.error('Failed to load venue profile', error);
      return [];
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProfile().then((fetchedSchedules) => {
      // Open schedule modal if navigated with state
      if (location.state?.openSchedule) {
        openScheduleModal(fetchedSchedules);
        // clear state so refresh doesn't reopen
        window.history.replaceState({}, document.title);
      }
    });
  }, [location.state]);

  // ── Basics Form Logic ────────────────────────────────────
  const startEditingBasics = () => {
    setBasicsForm({
      name: futsal.name || '',
      description: futsal.description || '',
      location: futsal.location || '',
      contact_phone: futsal.contact_phone || '',
      contact_email: futsal.contact_email || '',
      price_per_hour: futsal.price_per_hour || '',
      min_booking_payment: futsal.min_booking_payment || '0'
    });
    setBasicsError(null);
    setIsEditingBasics(true);
  };

  const saveBasics = async (e) => {
    e.preventDefault();
    setSavingBasics(true);
    setBasicsError(null);
    try {
      const res = await api.patch('/futsal/me/update/', basicsForm);
      if (res.data?.success) {
        setFutsal(res.data.data.futsal);
        setIsEditingBasics(false);
      }
    } catch (err) {
      setBasicsError(err?.response?.data?.message || 'Failed to update details');
    } finally {
      setSavingBasics(false);
    }
  };

  // ── Main Image Logic ─────────────────────────────────────
  const handleImageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    // Quick validation
    if (file.size > 5 * 1024 * 1024) {
      alert("Image must be smaller than 5MB");
      return;
    }

    setUploadingImage(true);
    try {
      const fileId = await uploadImage(file);
      const res = await api.patch('/futsal/me/update/', { main_image_file_id: fileId });
      if (res.data?.success) {
        setFutsal(res.data.data.futsal);
      }
    } catch (err) {
      alert('Failed to upload image');
    } finally {
      setUploadingImage(false);
      e.target.value = null; // reset input
    }
  };

  // ── Gallery Logic ────────────────────────────────────────
  const handleGalleryUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    if (file.size > 5 * 1024 * 1024) {
      alert("Image must be smaller than 5MB");
      return;
    }

    setUploadingGallery(true);
    try {
      const fileId = await uploadImage(file);
      const res = await api.post('/futsal/me/images/add/', { appwrite_file_id: fileId });
      if (res.data?.success) {
        setGalleryImages(prev => [...prev, res.data.data.image]);
      }
    } catch (err) {
      alert('Failed to upload gallery image');
    } finally {
      setUploadingGallery(false);
      e.target.value = null;
    }
  };

  const deleteGalleryImage = async (imageId) => {
    setDeletingGalleryId(imageId);
    try {
      const res = await api.delete(`/futsal/me/images/${imageId}/`);
      if (res.data?.success) {
        setGalleryImages(prev => prev.filter(img => img.id !== imageId));
      }
    } catch (err) {
      alert('Failed to delete image');
    } finally {
      setDeletingGalleryId(null);
    }
  };

  // ── Schedule Logic ───────────────────────────────────────
  const openScheduleModal = (currentSchedules = schedules) => {
    // Populate form from existing schedule, fallback to default
    const defaultSchedules = DAY_NAMES.map((_, i) => ({
      day_of_week: i,
      is_active: true,
      opening_time: '06:00',
      closing_time: '22:00',
      price_per_hour: '',
    }));

    const merged = defaultSchedules.map((day) => {
      const match = currentSchedules.find((s) => s.day_of_week === day.day_of_week);
      if (match) {
        return {
          day_of_week: match.day_of_week,
          is_active: match.is_active,
          opening_time: match.opening_time?.slice(0, 5) || '06:00',
          closing_time: match.closing_time?.slice(0, 5) || '22:00',
          price_per_hour: match.price_per_hour || '',
        };
      }
      return day;
    });

    setScheduleForm(merged);
    setScheduleError(null);
    setShowScheduleModal(true);
  };

  const updateScheduleDay = (dayIdx, field, value) => {
    setScheduleForm((prev) =>
      prev.map((s) => {
        if (s.day_of_week !== dayIdx) return s;

        const updated = { ...s, [field]: value };

        // If opening_time changed, auto-adjust closing to match minute
        if (field === 'opening_time' && value) {
          const [newH, newM] = value.split(':').map(Number);
          const [closeH] = (s.closing_time || '22:00').split(':').map(Number);
          const newMin = newM.toString().padStart(2, '0');

          let adjustedCloseH = closeH;
          if (adjustedCloseH <= newH) adjustedCloseH = newH + 1;
          if (adjustedCloseH > 23) adjustedCloseH = 23;

          updated.closing_time = `${adjustedCloseH.toString().padStart(2, '0')}:${newMin}`;
        }

        return updated;
      })
    );
  };

  const applyScheduleToAll = (sourceDay) => {
    const source = scheduleForm.find((s) => s.day_of_week === sourceDay);
    if (!source) return;
    setScheduleForm((prev) =>
      prev.map((s) => ({
        ...s,
        is_active: source.is_active,
        opening_time: source.opening_time,
        closing_time: source.closing_time,
        price_per_hour: source.price_per_hour,
      }))
    );
    setCopySourceDay(sourceDay);
    setTimeout(() => setCopySourceDay(null), 1500);
  };

  const saveSchedule = async () => {
    setScheduleError(null);
    for (const s of scheduleForm) {
      if (s.is_active && (!s.opening_time || !s.closing_time)) {
        setScheduleError(`${DAY_NAMES[s.day_of_week]}: Opening and closing time required`);
        return;
      }
      if (s.is_active && s.closing_time <= s.opening_time) {
        setScheduleError(`${DAY_NAMES[s.day_of_week]}: Closing time must be after opening time`);
        return;
      }
      if (s.is_active) {
        const openMin = s.opening_time.split(':')[1];
        const closeMin = s.closing_time.split(':')[1];
        if (openMin !== closeMin) {
          setScheduleError(`${DAY_NAMES[s.day_of_week]}: Closing time must end in :${openMin} (same as opening) since slots are 1-hour each`);
          return;
        }
      }
    }

    setSavingSchedule(true);
    try {
      const payload = scheduleForm.map((s) => ({
        day_of_week: s.day_of_week,
        is_active: s.is_active,
        opening_time: s.opening_time + ':00',
        closing_time: s.closing_time + ':00',
        ...(s.price_per_hour ? { price_per_hour: s.price_per_hour } : {}),
      }));

      const res = await api.put('/futsal/me/schedule/update/', { schedules: payload });
      if (res.data?.success) {
        setSchedules(res.data.data.schedules);
        setShowScheduleModal(false);
      } else {
        setScheduleError(res.data?.message || 'Failed to save schedule');
      }
    } catch (err) {
      setScheduleError(err?.response?.data?.message || 'Failed to save schedule');
    } finally {
      setSavingSchedule(false);
    }
  };

  // ── Render Helpers ───────────────────────────────────────
  const renderInput = (field, label, type="text", placeholder="") => (
    <div className="mb-4">
      <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">{label}</label>
      {isEditingBasics ? (
        <input 
          type={type} 
          value={basicsForm[field]} 
          onChange={(e) => setBasicsForm({...basicsForm, [field]: e.target.value})}
          className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 transition outline-none font-medium text-gray-900"
          placeholder={placeholder}
          required
        />
      ) : (
        <div className="px-4 py-3 bg-gray-50 rounded-xl border border-gray-100 text-gray-900 font-medium">
          {futsal?.[field] || '—'}
        </div>
      )}
    </div>
  );

  if (loading) {
    return (
      <Layout>
        <div className="flex justify-center items-center h-[60vh]">
          <div className="h-10 w-10 rounded-full border-4 border-emerald-200 border-t-emerald-600 animate-spin"></div>
        </div>
      </Layout>
    );
  }

  const activeClosuresCount = closures.filter(c => c.is_active).length;

  return (
    <Layout>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8">
        
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">Futsal Profile</h1>
            <p className="text-sm text-gray-500 mt-1">Manage your venue details, schedule, and closures.</p>
          </div>
          <button 
            onClick={() => navigate('/owner/dashboard')}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold text-sm shadow-sm transition"
          >
            <FiArrowLeft size={16} /> Dashboard
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Left Column: Image & Quick Stats */}
          <div className="space-y-6">
            <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6">
              <h3 className="text-sm font-bold text-gray-900 mb-4 flex items-center gap-2">
                <FiImage className="text-gray-400" /> Main Image
              </h3>
              
              <div className="relative group rounded-2xl overflow-hidden bg-gray-100 aspect-video mb-4">
                {futsal?.main_image_url ? (
                  <img src={futsal.main_image_url} alt="Futsal Main" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-gray-400">
                    <FiImage size={32} className="mb-2 opacity-50" />
                    <span className="text-sm font-medium">No image</span>
                  </div>
                )}
                
                {/* Overlay for uploading */}
                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-sm">
                  <button 
                    onClick={() => avatarRef.current?.click()}
                    disabled={uploadingImage}
                    className="px-4 py-2 bg-white text-gray-900 text-sm font-bold rounded-xl shadow-lg hover:scale-105 active:scale-95 transition-all"
                  >
                    {uploadingImage ? 'Uploading...' : 'Change Image'}
                  </button>
                  <input 
                    type="file" 
                    ref={avatarRef} 
                    onChange={handleImageUpload} 
                    accept="image/*" 
                    className="hidden" 
                  />
                </div>
              </div>
              <p className="text-[11px] text-gray-500 text-center mb-4">
                This image is shown to customers on the listing page.
              </p>

              {/* Gallery Images Button */}
              <button 
                onClick={() => setShowGalleryModal(true)}
                className="w-full py-2.5 bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-700 rounded-xl text-sm font-bold transition-colors shadow-sm flex justify-center items-center gap-2"
              >
                <FiImage /> Manage Gallery Images ({galleryImages.length})
              </button>
            </div>

            {/* Closures Card */}
            <div className="bg-gradient-to-br from-orange-50 to-amber-50 rounded-3xl shadow-sm border border-orange-100 p-6 relative overflow-hidden">
              <div className="absolute top-0 right-0 p-4 opacity-10">
                <FiAlertCircle size={80} className="text-orange-600" />
              </div>
              <h3 className="text-sm font-bold text-orange-900 mb-2 relative z-10">Closures</h3>
              <p className="text-xs text-orange-700/80 mb-5 relative z-10">
                Manage your day-offs and intra-day closures to block slot generation.
              </p>
              
              <div className="flex items-center justify-between mb-5 relative z-10">
                <span className="text-xs font-bold uppercase tracking-wider text-orange-800/60">Active Closures</span>
                <span className="text-xl font-black text-orange-600">{activeClosuresCount}</span>
              </div>
              
              <button 
                onClick={() => navigate('/owner/venue/closures')}
                className="w-full py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-xl text-sm font-bold transition-colors shadow-sm relative z-10"
              >
                Manage Closures →
              </button>
            </div>
          </div>

          {/* Right Column: Basics & Schedule */}
          <div className="lg:col-span-2 space-y-6">
            
            {/* Basics */}
            <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="px-6 py-5 border-b border-gray-50 flex items-center justify-between bg-gray-50/50">
                <h2 className="text-lg font-bold text-gray-900">Venue Details</h2>
                {!isEditingBasics ? (
                  <button 
                    onClick={startEditingBasics}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-emerald-600 hover:bg-emerald-50 transition-colors"
                  >
                    <FiEdit2 size={12} /> Edit Details
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <button 
                      onClick={() => setIsEditingBasics(false)}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold text-gray-500 hover:bg-gray-100 transition-colors"
                    >
                      Cancel
                    </button>
                    <button 
                      onClick={saveBasics}
                      disabled={savingBasics}
                      className="flex items-center gap-1.5 px-4 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm transition-colors disabled:opacity-50"
                    >
                      {savingBasics ? 'Saving...' : <><FiCheck size={12} /> Save</>}
                    </button>
                  </div>
                )}
              </div>
              
              <div className="p-6">
                {basicsError && <div className="mb-4 p-3 bg-red-50 text-red-600 rounded-xl text-sm font-medium border border-red-100">{basicsError}</div>}
                
                <form>
                  {renderInput('name', 'Futsal Name')}
                  
                  <div className="mb-4">
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Description</label>
                    {isEditingBasics ? (
                      <textarea 
                        rows={3}
                        value={basicsForm.description} 
                        onChange={(e) => setBasicsForm({...basicsForm, description: e.target.value})}
                        className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 transition outline-none font-medium text-gray-900"
                      />
                    ) : (
                      <div className="px-4 py-3 bg-gray-50 rounded-xl border border-gray-100 text-gray-900 font-medium whitespace-pre-wrap">
                        {futsal?.description || '—'}
                      </div>
                    )}
                  </div>
                  
                  {renderInput('location', 'Location')}
                  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {renderInput('contact_phone', 'Phone Number')}
                    {renderInput('contact_email', 'Email Address', 'email')}
                    {renderInput('price_per_hour', 'Default Price (Rs/Hr)', 'number')}
                    {renderInput('min_booking_payment', 'Min Payment (Rs)', 'number')}
                  </div>
                </form>
              </div>
            </div>

            {/* Weekly Schedule */}
            <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="px-6 py-5 border-b border-gray-50 flex items-center justify-between bg-gray-50/50">
                <h2 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                  <FiCalendar className="text-emerald-600" /> Weekly Schedule
                </h2>
                <button 
                  onClick={() => openScheduleModal()}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-emerald-600 hover:bg-emerald-50 transition-colors"
                >
                  <FiEdit2 size={12} /> Edit Schedule
                </button>
              </div>
              
              <div className="p-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {DAY_NAMES.map((day, idx) => {
                    const s = schedules.find(x => x.day_of_week === idx);
                    const isActive = s?.is_active;
                    
                    return (
                      <div key={idx} className={`p-4 rounded-2xl border ${isActive ? 'border-emerald-100 bg-emerald-50/30' : 'border-gray-100 bg-gray-50'}`}>
                        <div className="flex items-center justify-between mb-2">
                          <span className={`text-xs font-bold uppercase tracking-wider ${isActive ? 'text-emerald-800' : 'text-gray-400'}`}>
                            {day}
                          </span>
                          {!isActive && <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-gray-200 text-gray-500">CLOSED</span>}
                        </div>
                        
                        {isActive ? (
                          <>
                            <div className="flex items-center gap-1.5 text-sm font-semibold text-gray-900">
                              <FiClock size={12} className="text-emerald-500" />
                              {fmtTime(s.opening_time)} <span className="text-gray-400 font-normal">to</span> {fmtTime(s.closing_time)}
                            </div>
                            {s.price_per_hour && (
                              <div className="mt-1.5 inline-block px-2 py-0.5 bg-white border border-emerald-100 rounded-md text-[10px] font-bold text-emerald-600">
                                Rs. {s.price_per_hour}/hr
                              </div>
                            )}
                          </>
                        ) : (
                          <div className="text-xs text-gray-400 mt-1">No slots generated</div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

          </div>
        </div>
      </div>

      {/* ── Schedule Modal ────────────────────────────────────── */}
      {showScheduleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl my-8 relative overflow-hidden flex flex-col max-h-[90vh]">
            
            <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-10 shrink-0">
              <div>
                <h3 className="text-xl font-bold text-gray-900">Edit Weekly Schedule</h3>
                <p className="text-sm text-gray-500 mt-0.5">Set opening hours for each day of the week.</p>
              </div>
              <button onClick={() => setShowScheduleModal(false)} className="p-2 text-gray-400 hover:bg-gray-100 rounded-full transition">
                <FiX size={20} />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto grow">
              {/* NOTE BANNER AS REQUESTED */}
              <div className="mb-6 p-4 rounded-xl bg-blue-50 border border-blue-100 flex items-start gap-3 text-blue-800 text-sm">
                <FiAlertCircle className="mt-0.5 shrink-0" size={16} />
                <div>
                  <p className="font-bold">Important Note:</p>
                  <p>Modifying this schedule will affect <span className="font-semibold underline">future slots</span> that are generated daily. It <span className="font-semibold underline">does not</span> alter slots that have already been generated.</p>
                </div>
              </div>

              {scheduleError && <div className="mb-4 p-3 bg-red-50 text-red-600 rounded-xl text-sm font-medium border border-red-100">{scheduleError}</div>}

              <div className="space-y-3">
                {scheduleForm.map((s) => (
                  <div key={s.day_of_week} className={`rounded-xl border p-4 transition ${s.is_active ? 'border-emerald-200 bg-emerald-50/30' : 'border-gray-200 bg-gray-50 opacity-60'}`}>
                    <div className="flex items-center justify-between mb-3">
                      <span className="font-bold text-gray-800 text-sm">{DAY_NAMES[s.day_of_week]}</span>
                      <div className="flex items-center gap-3">
                        {s.is_active && (
                          <button
                            type="button"
                            onClick={() => applyScheduleToAll(s.day_of_week)}
                            className={`text-xs font-bold px-2.5 py-1.5 rounded-lg transition ${
                              copySourceDay === s.day_of_week ? 'bg-emerald-500 text-white' : 'text-emerald-700 bg-emerald-100 hover:bg-emerald-200'
                            }`}
                          >
                            {copySourceDay === s.day_of_week ? '✓ Applied!' : 'Apply to all'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => updateScheduleDay(s.day_of_week, 'is_active', !s.is_active)}
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${s.is_active ? 'bg-emerald-500' : 'bg-gray-300'}`}
                        >
                          <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${s.is_active ? 'translate-x-6' : 'translate-x-1'}`} />
                        </button>
                      </div>
                    </div>

                    {s.is_active && (
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Opens at</label>
                          <input
                            type="time"
                            value={s.opening_time}
                            onChange={(e) => updateScheduleDay(s.day_of_week, 'opening_time', e.target.value)}
                            className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm font-medium focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Closes at</label>
                          <select
                            value={s.closing_time}
                            onChange={(e) => updateScheduleDay(s.day_of_week, 'closing_time', e.target.value)}
                            className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm font-medium focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 bg-white"
                          >
                            {getClosingOptions(s.opening_time).map((opt) => (
                              <option key={opt} value={opt}>{opt}</option>
                            ))}
                          </select>
                          <p className="text-[10px] text-gray-400 mt-1 font-medium">Slots must align (:{s.opening_time?.split(':')[1] || '00'})</p>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Price override</label>
                          <input
                            type="number"
                            min="0"
                            step="50"
                            value={s.price_per_hour}
                            onChange={(e) => updateScheduleDay(s.day_of_week, 'price_per_hour', e.target.value)}
                            className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm font-medium focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 bg-white"
                            placeholder={`Def: ${futsal?.price_per_hour}`}
                          />
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
            
            <div className="p-6 border-t border-gray-100 bg-gray-50 flex justify-end shrink-0">
              <button 
                onClick={() => setShowScheduleModal(false)}
                className="px-5 py-2.5 rounded-xl font-bold text-sm text-gray-600 hover:bg-gray-200 transition mr-3"
              >
                Cancel
              </button>
              <button 
                onClick={saveSchedule}
                disabled={savingSchedule}
                className="px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md transition disabled:opacity-50"
              >
                {savingSchedule ? 'Saving...' : 'Save Schedule'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Gallery Images Modal ──────────────────────────────── */}
      {showGalleryModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl my-8 relative overflow-hidden flex flex-col max-h-[90vh]">
            
            <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-white sticky top-0 z-10 shrink-0">
              <div>
                <h3 className="text-xl font-bold text-gray-900">Gallery Images</h3>
                <p className="text-sm text-gray-500 mt-0.5">Manage additional images of your futsal.</p>
              </div>
              <button onClick={() => setShowGalleryModal(false)} className="p-2 text-gray-400 hover:bg-gray-100 rounded-full transition">
                <FiX size={20} />
              </button>
            </div>
            
            <div className="p-6 overflow-y-auto grow">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                
                {/* Upload Button Card */}
                <div 
                  onClick={() => !uploadingGallery && galleryInputRef.current?.click()}
                  className={`aspect-square rounded-2xl border-2 border-dashed border-emerald-200 bg-emerald-50 hover:bg-emerald-100/50 flex flex-col items-center justify-center cursor-pointer transition-colors ${uploadingGallery ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                  <div className="h-10 w-10 bg-emerald-100 rounded-full flex items-center justify-center text-emerald-600 mb-2">
                    {uploadingGallery ? (
                      <div className="h-5 w-5 border-2 border-emerald-600 border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <FiImage size={20} />
                    )}
                  </div>
                  <span className="text-sm font-bold text-emerald-700">Add Image</span>
                  <input 
                    type="file" 
                    ref={galleryInputRef} 
                    onChange={handleGalleryUpload} 
                    accept="image/*" 
                    className="hidden" 
                  />
                </div>

                {/* Existing Images */}
                {galleryImages.map((img) => (
                  <div key={img.id} className="aspect-square rounded-2xl overflow-hidden relative group bg-gray-100 border border-gray-200">
                    <img src={img.image_url} alt="Gallery" className="w-full h-full object-cover" />
                    <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-[2px]">
                      <button 
                        onClick={() => deleteGalleryImage(img.id)}
                        disabled={deletingGalleryId === img.id}
                        className="px-3 py-1.5 bg-red-600 text-white text-xs font-bold rounded-lg shadow-lg hover:bg-red-700 transition disabled:opacity-50"
                      >
                        {deletingGalleryId === img.id ? 'Deleting...' : 'Delete'}
                      </button>
                    </div>
                  </div>
                ))}
                
              </div>
              
              {galleryImages.length === 0 && (
                <div className="text-center py-8 text-gray-500 text-sm mt-4">
                  No gallery images added yet.
                </div>
              )}
            </div>
            
            <div className="p-6 border-t border-gray-100 bg-gray-50 flex justify-end shrink-0">
              <button 
                onClick={() => setShowGalleryModal(false)}
                className="px-6 py-2.5 rounded-xl bg-gray-800 hover:bg-gray-900 text-white font-bold text-sm shadow-md transition"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

    </Layout>
  );
};

export default OwnerVenueProfile;
