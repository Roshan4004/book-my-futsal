import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import api from '../../services/api';
import { 
  FiArrowLeft, FiPlus, FiTrash2, FiClock, FiCalendar, 
  FiAlertCircle, FiX, FiCheck, FiInfo 
} from 'react-icons/fi';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// Format helpers
const fmtTime = (t) => t ? t.slice(0, 5) : '';
const fmtDate = (d) => {
  if (!d) return '';
  const date = new Date(d);
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
};

// Calculate minimum allowed date for One-Time closures (7 days from today)
const getMinClosureDate = () => {
  const minDate = new Date();
  minDate.setDate(minDate.getDate() + 7);
  return minDate.toISOString().split('T')[0];
};

const OwnerClosures = () => {
  const navigate = useNavigate();
  const [closures, setClosures] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Modal State
  const [showModal, setShowModal] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState(null);

  // Delete Modal State
  const [deleteClosureId, setDeleteClosureId] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    is_recurring: false,
    day_of_week: 0,
    closure_date: '',
    is_full_day: true,
    start_time: '06:00',
    end_time: '22:00',
    reason: '',
    announcement_text: ''
  });

  const loadClosures = async () => {
    try {
      setLoading(true);
      const res = await api.get('/slots/closures/list/');
      if (res.data?.success) {
        setClosures(res.data.data.closures || []);
      }
    } catch (err) {
      setError('Failed to load closures');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadClosures();
  }, []);

  // ── Actions ────────────────────────────────────────────────
  const toggleClosure = async (id) => {
    try {
      const res = await api.patch(`/slots/closures/${id}/toggle/`);
      if (res.data?.success) {
        setClosures(prev => prev.map(c => c.id === id ? { ...c, is_active: !c.is_active } : c));
      }
    } catch (err) {
      alert('Failed to toggle closure status');
    }
  };

  const confirmDelete = async () => {
    if (!deleteClosureId) return;
    setDeleting(true);
    try {
      const res = await api.delete(`/slots/closures/${deleteClosureId}/`);
      if (res.data?.success) {
        setClosures(prev => prev.filter(c => c.id !== deleteClosureId));
      }
    } catch (err) {
      alert('Failed to delete closure');
    } finally {
      setDeleting(false);
      setDeleteClosureId(null);
    }
  };

  const openAddModal = () => {
    setForm({
      is_recurring: false,
      day_of_week: 0,
      closure_date: '',
      is_full_day: true,
      start_time: '06:00',
      end_time: '22:00',
      reason: '',
      announcement_text: ''
    });
    setFormError(null);
    setShowModal(true);
  };

  const submitClosure = async (e) => {
    e.preventDefault();
    setFormError(null);

    // Validation
    if (!form.is_recurring && !form.closure_date) {
      setFormError('Please select a specific date.');
      return;
    }
    if (!form.is_full_day) {
      if (!form.start_time || !form.end_time) {
        setFormError('Start and end time are required for partial day closures.');
        return;
      }
      if (form.end_time <= form.start_time) {
        setFormError('End time must be after start time.');
        return;
      }
    }

    setSaving(true);
    try {
      const payload = {
        is_recurring: form.is_recurring,
        reason: form.reason,
        announcement_text: form.announcement_text
      };

      if (form.is_recurring) {
        payload.day_of_week = parseInt(form.day_of_week);
      } else {
        payload.closure_date = form.closure_date;
      }

      if (!form.is_full_day) {
        payload.start_time = form.start_time + (form.start_time.length === 5 ? ':00' : '');
        payload.end_time = form.end_time + (form.end_time.length === 5 ? ':00' : '');
      }

      const res = await api.post('/slots/closures/create/', payload);
      if (res.data?.success) {
        setClosures(prev => [...prev, res.data.data.closure]);
        setShowModal(false);
      } else {
        setFormError(res.data?.message || 'Failed to create closure');
      }
    } catch (err) {
      const errs = err?.response?.data?.data?.errors;
      if (errs) {
        setFormError(Object.values(errs).flat().join(' '));
      } else {
        setFormError(err?.response?.data?.message || 'Failed to create closure');
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <Layout>
        <div className="flex justify-center items-center h-[60vh]">
          <div className="h-10 w-10 rounded-full border-4 border-orange-200 border-t-orange-600 animate-spin"></div>
        </div>
      </Layout>
    );
  }

  // Group closures
  const recurring = closures.filter(c => c.is_recurring);
  const onetime = closures.filter(c => !c.is_recurring);

  const renderClosureCard = (c) => (
    <div key={c.id} className={`p-5 rounded-2xl border transition shadow-sm ${c.is_active ? 'bg-white border-gray-200' : 'bg-gray-50 border-gray-100 opacity-60'}`}>
      <div className="flex items-start justify-between mb-3">
        <div>
          <div className="flex items-center gap-2 mb-1">
            {c.is_recurring ? (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-purple-100 text-purple-700 text-[10px] font-bold uppercase tracking-wider">
                <FiClock size={10} /> Recurring
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-orange-100 text-orange-700 text-[10px] font-bold uppercase tracking-wider">
                <FiCalendar size={10} /> One-Time
              </span>
            )}
            {!c.is_active && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-md bg-gray-200 text-gray-600 text-[10px] font-bold uppercase tracking-wider">
                Inactive
              </span>
            )}
          </div>
          <h3 className="text-lg font-bold text-gray-900">
            {c.is_recurring ? `Every ${DAY_NAMES[c.day_of_week]}` : fmtDate(c.closure_date)}
          </h3>
          <p className="text-sm font-semibold text-gray-600 mt-0.5">
            {(!c.start_time && !c.end_time) ? 'Full Day Closed' : `${fmtTime(c.start_time)} to ${fmtTime(c.end_time)}`}
          </p>
        </div>
        
        <div className="flex items-center gap-2">
          <button 
            onClick={() => toggleClosure(c.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${c.is_active ? 'bg-gray-100 text-gray-600 hover:bg-gray-200' : 'bg-orange-100 text-orange-700 hover:bg-orange-200'}`}
          >
            {c.is_active ? 'Deactivate' : 'Activate'}
          </button>
          <button 
            onClick={() => setDeleteClosureId(c.id)}
            className="p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition"
            title="Delete Closure"
          >
            <FiTrash2 size={16} />
          </button>
        </div>
      </div>
      
      {c.reason && (
        <div className="mt-3 p-3 bg-gray-50 rounded-xl border border-gray-100">
          <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Reason</p>
          <p className="text-sm text-gray-800 font-medium">{c.reason}</p>
        </div>
      )}
      {c.announcement_text && (
        <div className="mt-2 p-3 bg-blue-50 rounded-xl border border-blue-100">
          <p className="text-xs font-bold text-blue-500 uppercase tracking-wider mb-1 flex items-center gap-1"><FiInfo size={12} /> Announcement</p>
          <p className="text-sm text-blue-800 font-medium">{c.announcement_text}</p>
        </div>
      )}
    </div>
  );

  return (
    <Layout>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8">
        
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
          <div>
            <button 
              onClick={() => navigate('/owner/venue')}
              className="flex items-center gap-1.5 text-sm font-semibold text-gray-500 hover:text-gray-900 transition mb-3"
            >
              <FiArrowLeft /> Back to Profile
            </button>
            <h1 className="text-3xl font-extrabold text-gray-900 tracking-tight">Closures Management</h1>
            <p className="text-sm text-gray-500 mt-1 max-w-2xl">
              Closures affect future slot generation only. To block or cancel slots that have already been generated, you will need to manage them individually from the dashboard (bulk blocking for existing slots coming soon).
            </p>
          </div>
          <button 
            onClick={openAddModal}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-sm shadow-md transition"
          >
            <FiPlus size={16} /> Add Closure
          </button>
        </div>

        {error && <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-100 text-red-700 font-medium">{error}</div>}

        {closures.length === 0 && !error ? (
          <div className="text-center py-16 bg-white rounded-3xl border border-gray-100 shadow-sm">
            <div className="h-16 w-16 bg-orange-50 text-orange-500 rounded-full flex items-center justify-center mx-auto mb-4">
              <FiCalendar size={24} />
            </div>
            <h3 className="text-lg font-bold text-gray-900">No Closures Yet</h3>
            <p className="text-gray-500 mt-1 mb-6">You haven't blocked any dates or times.</p>
            <button 
              onClick={openAddModal}
              className="px-6 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-sm shadow-sm transition"
            >
              Add Your First Closure
            </button>
          </div>
        ) : (
          <div className="space-y-8">
            {recurring.length > 0 && (
              <section>
                <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                  <FiClock className="text-purple-600" /> Recurring Closures
                </h2>
                <div className="grid grid-cols-1 gap-4">
                  {recurring.map(renderClosureCard)}
                </div>
              </section>
            )}

            {onetime.length > 0 && (
              <section>
                <h2 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                  <FiCalendar className="text-orange-600" /> One-Time Closures
                </h2>
                <div className="grid grid-cols-1 gap-4">
                  {onetime.map(renderClosureCard)}
                </div>
              </section>
            )}
          </div>
        )}

      </div>

      {/* ── Add Closure Modal ────────────────────────────────────── */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg relative overflow-hidden flex flex-col max-h-[100dvh] sm:max-h-[90vh]">
            
            <div className="p-5 sm:p-6 border-b border-gray-100 flex items-center justify-between bg-white shrink-0">
              <h3 className="text-xl font-bold text-gray-900">Add New Closure</h3>
              <button onClick={() => setShowModal(false)} className="p-2 text-gray-400 hover:bg-gray-100 rounded-full transition">
                <FiX size={20} />
              </button>
            </div>
            
            <div className="p-5 sm:p-6 overflow-y-auto grow">
              
              {/* NOTE BANNER AS REQUESTED */}
              <div className="mb-6 p-4 rounded-xl bg-orange-50 border border-orange-100 flex items-start gap-3 text-orange-800 text-sm">
                <FiAlertCircle className="mt-0.5 shrink-0" size={16} />
                <div>
                  <p className="font-bold">Important Note:</p>
                  <p>Closures affect <span className="font-semibold underline">future slot generation</span> only. To block or cancel slots that have already been generated, you will need to manage them individually from the dashboard (bulk blocking for existing slots coming soon).</p>
                </div>
              </div>

              {formError && <div className="mb-5 p-3 bg-red-50 text-red-600 rounded-xl text-sm font-medium border border-red-100">{formError}</div>}

              <form onSubmit={submitClosure} className="space-y-5">
                
                {/* Type Toggle */}
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Closure Type</label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, is_recurring: false })}
                      className={`py-2.5 px-4 rounded-xl text-sm font-bold border transition ${!form.is_recurring ? 'bg-orange-50 border-orange-200 text-orange-700 ring-2 ring-orange-500/20' : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'}`}
                    >
                      One-Time
                    </button>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, is_recurring: true })}
                      className={`py-2.5 px-4 rounded-xl text-sm font-bold border transition ${form.is_recurring ? 'bg-purple-50 border-purple-200 text-purple-700 ring-2 ring-purple-500/20' : 'bg-white border-gray-200 text-gray-600 hover:bg-gray-50'}`}
                    >
                      Recurring
                    </button>
                  </div>
                </div>

                {/* When */}
                {form.is_recurring ? (
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Day of the Week</label>
                    <select 
                      value={form.day_of_week}
                      onChange={(e) => setForm({ ...form, day_of_week: e.target.value })}
                      className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-purple-500 focus:ring-2 focus:ring-purple-200 outline-none font-medium text-gray-900"
                    >
                      {DAY_NAMES.map((d, i) => <option key={i} value={i}>{d}</option>)}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Closure Date</label>
                    <input 
                      type="date"
                      value={form.closure_date}
                      onChange={(e) => setForm({ ...form, closure_date: e.target.value })}
                      min={getMinClosureDate()}
                      className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-orange-500 focus:ring-2 focus:ring-orange-200 outline-none font-medium text-gray-900"
                      required
                    />
                    <p className="text-[10px] text-gray-400 mt-1.5 font-medium">
                      Date selection is restricted to 7 days from today to avoid affecting already generated slots.
                    </p>
                  </div>
                )}

                {/* Time range */}
                <div className="p-4 bg-gray-50 rounded-2xl border border-gray-100">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-sm font-bold text-gray-800">Full Day Closure?</span>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, is_full_day: !form.is_full_day })}
                      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${form.is_full_day ? 'bg-emerald-500' : 'bg-gray-300'}`}
                    >
                      <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${form.is_full_day ? 'translate-x-6' : 'translate-x-1'}`} />
                    </button>
                  </div>
                  
                  {!form.is_full_day && (
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">Start Time</label>
                        <input 
                          type="time" 
                          value={form.start_time}
                          onChange={(e) => setForm({ ...form, start_time: e.target.value })}
                          className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm font-medium focus:border-gray-500 outline-none bg-white"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-1.5">End Time</label>
                        <input 
                          type="time" 
                          value={form.end_time}
                          onChange={(e) => setForm({ ...form, end_time: e.target.value })}
                          className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm font-medium focus:border-gray-500 outline-none bg-white"
                          required
                        />
                      </div>
                    </div>
                  )}
                </div>

                {/* Optional info */}
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Reason (Optional)</label>
                  <input 
                    type="text"
                    value={form.reason}
                    onChange={(e) => setForm({ ...form, reason: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-gray-400 outline-none font-medium text-gray-900"
                    placeholder="e.g. Maintenance, Tournament"
                    maxLength={255}
                  />
                </div>
                
                <div>
                  <label className="block text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">Announcement (Optional)</label>
                  <textarea 
                    rows={2}
                    value={form.announcement_text}
                    onChange={(e) => setForm({ ...form, announcement_text: e.target.value })}
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-gray-400 outline-none font-medium text-gray-900 text-sm"
                    placeholder="Public message shown to customers"
                  />
                </div>

              </form>
            </div>
            
            <div className="p-6 border-t border-gray-100 bg-gray-50 flex justify-end shrink-0">
              <button 
                type="button"
                onClick={() => setShowModal(false)}
                className="px-5 py-2.5 rounded-xl font-bold text-sm text-gray-600 hover:bg-gray-200 transition mr-3"
              >
                Cancel
              </button>
              <button 
                onClick={submitClosure}
                disabled={saving}
                className="px-6 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-sm shadow-md transition disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Add Closure'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Delete Confirmation Modal ────────────────────────────────────── */}
      {deleteClosureId && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-sm p-6 text-center animate-in zoom-in-95 duration-200">
            <div className="mx-auto flex items-center justify-center h-12 w-12 rounded-full bg-red-100 mb-4">
              <FiTrash2 className="h-6 w-6 text-red-600" />
            </div>
            <h3 className="text-lg font-bold text-gray-900 mb-2">Delete Closure?</h3>
            <p className="text-sm text-gray-500 mb-6">Are you sure you want to delete this closure? This action cannot be undone.</p>
            <div className="flex gap-3">
              <button 
                onClick={() => setDeleteClosureId(null)}
                className="flex-1 px-4 py-2.5 rounded-xl font-bold text-sm text-gray-700 bg-gray-100 hover:bg-gray-200 transition"
              >
                Cancel
              </button>
              <button 
                onClick={confirmDelete}
                disabled={deleting}
                className="flex-1 px-4 py-2.5 rounded-xl font-bold text-sm text-white bg-red-600 hover:bg-red-700 shadow-md transition disabled:opacity-50"
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

    </Layout>
  );
};

export default OwnerClosures;
