/**
 * StepSchedule.jsx — Step 4: Weekly Schedule
 * 7-day grid with active toggle, opening/closing time, optional price override.
 * Times can be any value (e.g. 6:15, 9:30) but closing must share the same
 * minute as opening since slots are 1-hour each (e.g. 6:15 → 22:15).
 * Save: PUT /futsal/me/schedule/update/ { schedules: [...] }
 * After save: triggers onboarding-complete.
 */
import React, { useState, useEffect } from 'react';
import api from '../../../services/api';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const DAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/**
 * Build closing time options based on opening time.
 * Closing must share the same minute value (slots = 1 hr each).
 * E.g. if opening = 6:15, closing can be 7:15, 8:15, ..., 23:15.
 */
function getClosingOptions(openingTime) {
  if (!openingTime) return [];
  const [openH, openM] = openingTime.split(':').map(Number);
  const min = openM.toString().padStart(2, '0');
  const options = [];
  for (let h = openH + 1; h <= 23; h++) {
    options.push(`${h.toString().padStart(2, '0')}:${min}`);
  }
  // Also allow midnight if min is :00
  if (openM === 0) {
    // We can go up to 23:00 closing at most (23 hours of slots)
  }
  return options;
}

const DEFAULT_SCHEDULE = DAY_NAMES.map((_, i) => ({
  day_of_week: i,
  is_active: true,
  opening_time: '06:00',
  closing_time: '22:00',
  price_per_hour: '',
}));

const StepSchedule = ({ profile, onComplete, saving }) => {
  const [schedules, setSchedules] = useState(DEFAULT_SCHEDULE);
  const [loadingSchedule, setLoadingSchedule] = useState(true);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [error, setError] = useState(null);

  // Load existing schedule
  useEffect(() => {
    const fetchSchedule = async () => {
      try {
        const res = await api.get('/futsal/me/schedule/');
        if (res.data?.success && res.data.data.schedules?.length > 0) {
          const existing = res.data.data.schedules;
          const merged = DEFAULT_SCHEDULE.map((day) => {
            const match = existing.find((s) => s.day_of_week === day.day_of_week);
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
          setSchedules(merged);
        }
      } catch (_) {}
      setLoadingSchedule(false);
    };
    fetchSchedule();
  }, []);

  const updateDay = (dayIdx, field, value) => {
    setSchedules((prev) =>
      prev.map((s) => {
        if (s.day_of_week !== dayIdx) return s;

        const updated = { ...s, [field]: value };

        // If opening_time changed, auto-adjust closing to match minute
        if (field === 'opening_time' && value) {
          const [newH, newM] = value.split(':').map(Number);
          const [closeH] = (s.closing_time || '22:00').split(':').map(Number);
          const newMin = newM.toString().padStart(2, '0');

          // Keep same closing hour but match the minute
          let adjustedCloseH = closeH;
          if (adjustedCloseH <= newH) adjustedCloseH = newH + 1;
          if (adjustedCloseH > 23) adjustedCloseH = 23;

          updated.closing_time = `${adjustedCloseH.toString().padStart(2, '0')}:${newMin}`;
        }

        return updated;
      })
    );
  };

  const handleSave = async () => {
    setError(null);

    // Validate
    for (const s of schedules) {
      if (s.is_active && (!s.opening_time || !s.closing_time)) {
        setError(`${DAY_NAMES[s.day_of_week]}: Opening and closing time required`);
        return;
      }
      if (s.is_active && s.closing_time <= s.opening_time) {
        setError(`${DAY_NAMES[s.day_of_week]}: Closing time must be after opening time`);
        return;
      }
      // Validate minute match
      if (s.is_active) {
        const openMin = s.opening_time.split(':')[1];
        const closeMin = s.closing_time.split(':')[1];
        if (openMin !== closeMin) {
          setError(`${DAY_NAMES[s.day_of_week]}: Closing time must end in :${openMin} (same as opening) since slots are 1-hour each`);
          return;
        }
      }
    }

    setSavingSchedule(true);
    try {
      const payload = schedules.map((s) => ({
        day_of_week: s.day_of_week,
        is_active: s.is_active,
        opening_time: s.opening_time + ':00',
        closing_time: s.closing_time + ':00',
        ...(s.price_per_hour ? { price_per_hour: s.price_per_hour } : {}),
      }));

      const res = await api.put('/futsal/me/schedule/update/', { schedules: payload });

      if (res.data?.success) {
        await onComplete();
      } else {
        setError(res.data?.message || 'Failed to save schedule');
      }
    } catch (err) {
      setError(
        err?.response?.data?.data?.errors
          ? JSON.stringify(err.response.data.data.errors)
          : err?.response?.data?.message || 'Failed to save schedule'
      );
    } finally {
      setSavingSchedule(false);
    }
  };

  // ── Apply a specific day's config to all others ───────────
  const [copySourceDay, setCopySourceDay] = useState(null);

  const applyToAll = (sourceDay) => {
    const source = schedules.find((s) => s.day_of_week === sourceDay);
    if (!source) return;
    setSchedules((prev) =>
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

  if (loadingSchedule) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="h-10 w-10 rounded-full border-4 border-green-200 border-t-green-600 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-gray-800 mb-1">Weekly Schedule</h2>
        <p className="text-sm text-gray-500">Set opening hours for each day. Closing time minute must match opening (e.g. 6:15 → 22:15) since each slot is 1 hour.</p>
        <p className="text-xs text-gray-400 mt-1">💡 Intra-day closures can be managed later from your dashboard</p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">{error}</div>
      )}

      {/* ── Schedule Grid ───────────────────────────────────── */}
      <div className="space-y-3">
        {schedules.map((s) => (
          <div
            key={s.day_of_week}
            className={`rounded-xl border p-4 transition ${
              s.is_active
                ? 'border-green-200 bg-green-50/50'
                : 'border-gray-200 bg-gray-50 opacity-60'
            }`}
          >
            {/* Header row */}
            <div className="flex items-center justify-between mb-3">
              <span className="font-semibold text-gray-800 text-sm sm:text-base">
                <span className="sm:hidden">{DAY_SHORT[s.day_of_week]}</span>
                <span className="hidden sm:inline">{DAY_NAMES[s.day_of_week]}</span>
              </span>

              <div className="flex items-center gap-3">
                {s.is_active && (
                  <button
                    type="button"
                    onClick={() => applyToAll(s.day_of_week)}
                    className={`text-xs font-medium px-2 py-1 rounded-md transition ${
                      copySourceDay === s.day_of_week
                        ? 'bg-green-500 text-white'
                        : 'text-green-600 bg-green-100 active:bg-green-200'
                    }`}
                  >
                    {copySourceDay === s.day_of_week ? '✓ Applied!' : 'Apply to all'}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => updateDay(s.day_of_week, 'is_active', !s.is_active)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    s.is_active ? 'bg-green-500' : 'bg-gray-300'
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                      s.is_active ? 'translate-x-6' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </div>

            {/* Fields (only shown if active) */}
            {s.is_active && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* Opening time — free input */}
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Opens at</label>
                  <input
                    type="time"
                    value={s.opening_time}
                    onChange={(e) => updateDay(s.day_of_week, 'opening_time', e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-green-400 bg-white"
                  />
                </div>

                {/* Closing time — dropdown locked to same minute */}
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Closes at</label>
                  <select
                    value={s.closing_time}
                    onChange={(e) => updateDay(s.day_of_week, 'closing_time', e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-green-400 bg-white appearance-none cursor-pointer"
                  >
                    {getClosingOptions(s.opening_time).map((opt) => (
                      <option key={opt} value={opt}>{opt}</option>
                    ))}
                  </select>
                  <p className="text-[10px] text-gray-400 mt-0.5">
                    Matches :{s.opening_time?.split(':')[1] || '00'} from opening
                  </p>
                </div>

                {/* Price override */}
                <div>
                  <label className="block text-xs text-gray-500 mb-1">Price override (Rs.)</label>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={s.price_per_hour}
                    onChange={(e) => updateDay(s.day_of_week, 'price_per_hour', e.target.value)}
                    className="w-full px-3 py-2.5 rounded-lg border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-green-400 bg-white"
                    placeholder={profile?.price_per_hour ? `Default: ${profile.price_per_hour}` : 'Optional'}
                  />
                </div>
              </div>
            )}

            {!s.is_active && (
              <p className="text-xs text-gray-400">Closed this day</p>
            )}
          </div>
        ))}
      </div>

      {/* ── Save & Complete ─────────────────────────────────── */}
      <div className="flex justify-end pt-2">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || savingSchedule}
          className="w-full sm:w-auto px-8 py-3 rounded-xl bg-gradient-to-r from-green-600 to-green-700 text-white font-bold text-sm shadow-md hover:shadow-xl active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {savingSchedule || saving ? 'Saving...' : 'Save & Complete Onboarding ✓'}
        </button>
      </div>
    </div>
  );
};

export default StepSchedule;
