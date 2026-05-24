/**
 * FutsalOnboarding.jsx
 * --------------------
 * 4-step onboarding wizard for futsal owners.
 * Steps: 1) Profile Basics  2) Pricing  3) Images  4) Schedule
 *
 * On load: fetches checklist (current_step) + profile (pre-fill data)
 * Each step save: PATCH /futsal/me/update/ (or specific endpoints)
 * Completion: POST /futsal/me/onboarding-complete/
 */
import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { IoCheckmarkCircle, IoPersonOutline, IoPricetagOutline, IoImageOutline, IoCalendarOutline } from 'react-icons/io5';
import api from '../../services/api';
import Layout from '../components/Layout';
import StepBasics from './steps/StepBasics';
import StepPricing from './steps/StepPricing';
import StepImages from './steps/StepImages';
import StepSchedule from './steps/StepSchedule';

const STEPS = [
  { num: 1, label: 'Basics', Icon: IoPersonOutline },
  { num: 2, label: 'Pricing', Icon: IoPricetagOutline },
  { num: 3, label: 'Images', Icon: IoImageOutline },
  { num: 4, label: 'Schedule', Icon: IoCalendarOutline },
];

const FutsalOnboarding = () => {
  const navigate = useNavigate();

  const [step, setStep] = useState(1);
  const [profile, setProfile] = useState(null);
  const [checklist, setChecklist] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [completed, setCompleted] = useState(false);

  // ── Fetch profile + checklist ────────────────────────────
  useEffect(() => {
    const fetchData = async () => {
      try {
        const [profileRes, checklistRes] = await Promise.all([
          api.get('/futsal/me/profile/'),
          api.get('/futsal/me/onboarding-checklist/'),
        ]);

        if (profileRes.data?.success) {
          const fetchedProfile = profileRes.data.data.futsal;
          if (fetchedProfile.is_onboarding_complete) {
            navigate('/owner/dashboard', { replace: true });
            return;
          }
          setProfile(fetchedProfile);
        }
        if (checklistRes.data?.success) {
          setChecklist(checklistRes.data.data);
          setStep(checklistRes.data.data.current_step || 1);
        }
      } catch (err) {
        setError(err?.response?.data?.message || 'Failed to load onboarding data');
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [navigate]);

  // ── Save step data via PATCH ─────────────────────────────
  const saveStepData = async (data) => {
    setSaving(true);
    setError(null);
    try {
      const res = await api.patch('/futsal/me/update/', data);
      if (res.data?.success) {
        setProfile(res.data.data.futsal);
        return true;
      }
      setError(res.data?.message || 'Save failed');
      return false;
    } catch (err) {
      setError(
        err?.response?.data?.data?.errors
          ? Object.values(err.response.data.data.errors).flat().join(', ')
          : err?.response?.data?.message || 'Save failed'
      );
      return false;
    } finally {
      setSaving(false);
    }
  };

  // ── Advance to next step ─────────────────────────────────
  const goNext = () => {
    if (step < 4) {
      setStep(step + 1);
      setError(null);
    }
  };
  const goBack = () => {
    if (step > 1) {
      setStep(step - 1);
      setError(null);
    }
  };

  // ── Complete onboarding ──────────────────────────────────
  const completeOnboarding = async () => {
    setSaving(true);
    setError(null);
    try {
      const res = await api.post('/futsal/me/onboarding-complete/');
      if (res.data?.success) {
        setCompleted(true);
        setTimeout(() => navigate('/owner/dashboard', { replace: true }), 2500);
      } else {
        setError(res.data?.message || 'Cannot complete onboarding');
      }
    } catch (err) {
      setError(err?.response?.data?.message || 'Cannot complete onboarding');
    } finally {
      setSaving(false);
    }
  };

  // ── Refresh profile after image changes ───────────────────
  const refreshProfile = async () => {
    try {
      const res = await api.get('/futsal/me/profile/');
      if (res.data?.success) setProfile(res.data.data.futsal);
    } catch (_) {}
  };

  // ── Loading ──────────────────────────────────────────────
  if (loading) {
    return (
      <Layout>
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center space-y-4">
            <div className="h-12 w-12 rounded-full border-4 border-green-200 border-t-green-600 animate-spin mx-auto" />
            <p className="text-gray-500 font-medium">Loading onboarding...</p>
          </div>
        </div>
      </Layout>
    );
  }

  // ── Completion success ───────────────────────────────────
  if (completed) {
    return (
      <Layout>
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="text-center space-y-6 max-w-md mx-auto px-6">
            <div className="h-20 w-20 rounded-full bg-green-100 flex items-center justify-center mx-auto">
              <IoCheckmarkCircle className="h-12 w-12 text-green-600" />
            </div>
            <h2 className="text-3xl font-extrabold bg-gradient-to-r from-green-600 to-green-800 bg-clip-text text-transparent">
              Onboarding Complete!
            </h2>
            <p className="text-gray-500">Your futsal is set up. Redirecting to dashboard...</p>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-8">

        {/* ── Header ───────────────────────────────────────── */}
        <div className="text-center mb-8">
          <h1 className="text-3xl sm:text-4xl font-extrabold bg-gradient-to-r from-green-600 to-green-800 bg-clip-text text-transparent">
            Set Up Your Futsal
          </h1>
          <p className="mt-2 text-gray-500 text-sm sm:text-base">
            Complete all steps to go live on BookMyFutsal
          </p>
        </div>

        {/* ── Stepper ──────────────────────────────────────── */}
        <div className="flex items-center justify-center gap-1 sm:gap-2 mb-8">
          {STEPS.map(({ num, label, Icon }, i) => {
            const isDone = checklist?.checklist?.[
              num === 1 ? 'profile' : num === 2 ? 'pricing' : num === 3 ? 'main_image' : 'schedule'
            ]?.all_done;
            const isActive = num === step;

            return (
              <React.Fragment key={num}>
                {i > 0 && (
                  <div className={`hidden sm:block h-0.5 w-8 lg:w-16 ${isDone || num <= step ? 'bg-green-400' : 'bg-gray-200'}`} />
                )}
                <button
                  onClick={() => setStep(num)}
                  className={`flex flex-col sm:flex-row items-center gap-1 sm:gap-2 px-2 sm:px-4 py-2 rounded-xl transition-all text-xs sm:text-sm font-medium ${
                    isActive
                      ? 'bg-green-100 text-green-700 ring-2 ring-green-400'
                      : isDone
                        ? 'text-green-600 hover:bg-green-50'
                        : 'text-gray-400 hover:bg-gray-50'
                  }`}
                >
                  <div className={`h-8 w-8 rounded-full flex items-center justify-center text-sm font-bold ${
                    isDone ? 'bg-green-500 text-white' : isActive ? 'bg-green-600 text-white' : 'bg-gray-200 text-gray-500'
                  }`}>
                    {isDone ? <IoCheckmarkCircle className="h-5 w-5" /> : num}
                  </div>
                  <span className="hidden sm:inline">{label}</span>
                </button>
              </React.Fragment>
            );
          })}
        </div>

        {/* ── Error ────────────────────────────────────────── */}
        {error && (
          <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            {error}
          </div>
        )}

        {/* ── Step Content ─────────────────────────────────── */}
        <div className="bg-white rounded-2xl shadow-xl border border-green-100 p-6 sm:p-8">
          {step === 1 && (
            <StepBasics
              profile={profile}
              onSave={async (data) => {
                const ok = await saveStepData(data);
                if (ok) goNext();
              }}
              saving={saving}
            />
          )}
          {step === 2 && (
            <StepPricing
              profile={profile}
              onSave={async (data) => {
                const ok = await saveStepData(data);
                if (ok) goNext();
              }}
              saving={saving}
            />
          )}
          {step === 3 && (
            <StepImages
              profile={profile}
              onSave={goNext}
              refreshProfile={refreshProfile}
            />
          )}
          {step === 4 && (
            <StepSchedule
              profile={profile}
              onComplete={completeOnboarding}
              saving={saving}
            />
          )}
        </div>

        {/* ── Navigation ───────────────────────────────────── */}
        <div className="flex items-center justify-between mt-4 pt-2">
          <button
            onClick={goBack}
            disabled={step === 1}
            className={`px-5 py-2.5 rounded-xl font-semibold text-sm transition ${
              step === 1
                ? 'bg-gray-100 text-gray-300 cursor-not-allowed'
                : 'bg-gray-100 text-gray-700 border border-gray-200 active:bg-gray-200'
            }`}
          >
            ← Back
          </button>
          <div className="text-sm text-gray-400">
            Step {step} of 4
          </div>
        </div>
      </div>
    </Layout>
  );
};

export default FutsalOnboarding;
