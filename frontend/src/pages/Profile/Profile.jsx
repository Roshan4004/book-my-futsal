import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { FiEdit2, FiSave, FiX, FiLock, FiUser, FiPhone, FiMapPin, FiMail, FiCamera, FiCheck, FiAlertCircle, FiBell, FiSettings } from 'react-icons/fi';
import Layout from '../components/Layout';
import { getUser, updateUser } from '../../store/authStore';
import api from '../../services/api';
import { requestNotificationPermission } from '../../services/firebase';
import { requestGPS, isGPSGranted } from '../../services/location';

const Profile = () => {
  const navigate = useNavigate();
  const user = getUser();
  
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  
  // Profile Form State
  const [formData, setFormData] = useState({
    full_name: user?.full_name || '',
    phone_number: user?.phone_number || '',
    address: user?.address || ''
  });
  
  // Password Form State
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passData, setPassData] = useState({
    old_password: '',
    new_password: '',
    confirm_password: ''
  });
  const [passError, setPassError] = useState('');
  const [passSuccess, setPassSuccess] = useState('');
  const [isSavingPass, setIsSavingPass] = useState(false);
  
  // Avatar State
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(user?.profile_photo_url || null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  // Permissions State
  const [notifGranted, setNotifGranted] = useState(Notification.permission === 'granted');
  const [locGranted, setLocGranted] = useState(false);
  
  useEffect(() => {
    isGPSGranted().then(granted => setLocGranted(granted));
  }, []);

  const hasPassword = user?.has_usable_password;

  // --- Handlers ---
  
  const handleInputChange = (e) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleAvatarChange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be less than 5MB');
      return;
    }
    
    setAvatarFile(file);
    setAvatarPreview(URL.createObjectURL(file));
    
    // Auto-upload
    setIsUploadingAvatar(true);
    setError('');
    
    const formData = new FormData();
    formData.append('avatar', file);
    
    try {
      const res = await api.post('/accounts/auth/upload_avatar/', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      if (res.data?.success) {
        // Update user state
        const updatedUser = { ...user, profile_photo_url: res.data.data.photo_url };
        updateUser(updatedUser);
        setSuccess('Profile photo updated!');
        setTimeout(() => setSuccess(''), 3000);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to upload photo');
    } finally {
      setIsUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async () => {
    setIsSaving(true);
    setError('');
    setSuccess('');
    
    try {
      const res = await api.patch('/accounts/auth/profile/', formData);
      if (res.data?.success) {
        updateUser(res.data.data);
        setSuccess('Profile updated successfully');
        setIsEditing(false);
        setTimeout(() => setSuccess(''), 3000);
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to update profile');
    } finally {
      setIsSaving(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    setPassError('');
    setPassSuccess('');
    
    if (passData.new_password !== passData.confirm_password) {
      setPassError('New passwords do not match');
      return;
    }
    if (passData.new_password.length < 8) {
      setPassError('Password must be at least 8 characters');
      return;
    }
    
    setIsSavingPass(true);
    try {
      let res;
      if (hasPassword) {
        res = await api.post('/accounts/auth/change_password/', {
          old_password: passData.old_password,
          new_password: passData.new_password
        });
      } else {
        res = await api.post('/accounts/auth/set_password/', {
          new_password: passData.new_password
        });
      }
      
      if (res.data?.success) {
        setPassSuccess(res.data.message);
        setTimeout(() => {
          setShowPasswordModal(false);
          setPassData({ old_password: '', new_password: '', confirm_password: '' });
          setPassSuccess('');
        }, 2000);
      }
    } catch (err) {
      const msgs = err.response?.data?.data?.errors;
      if (msgs && typeof msgs === 'object') {
        const firstError = Object.values(msgs)[0];
        setPassError(Array.isArray(firstError) ? firstError[0] : firstError);
      } else {
        setPassError(err.response?.data?.message || 'Failed to save password');
      }
    } finally {
      setIsSavingPass(false);
    }
  };

  const handleNotificationRequest = async () => {
    const token = await requestNotificationPermission();
    if (token) {
      setNotifGranted(true);
    } else if (Notification.permission === 'granted') {
      setNotifGranted(true);
    }
  };

  const handleLocationRequest = async () => {
    const loc = await requestGPS();
    if (loc) {
      setLocGranted(true);
    } else {
      const isGranted = await isGPSGranted();
      setLocGranted(isGranted);
    }
  };

  if (!user) return <Layout><div className="p-8 text-center">Loading...</div></Layout>;

  return (
    <Layout>
      <div className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 min-h-screen">
        
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-black text-gray-900 tracking-tight">My Profile</h1>
            <p className="text-gray-500 mt-1">Manage your personal information and account settings</p>
          </div>
          {user.role === 'user' && (
            <button 
              onClick={() => navigate('/register-venue')}
              className="px-6 py-2.5 rounded-full bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-bold text-sm shadow-md hover:shadow-lg transition-all active:scale-[0.98]"
            >
              List your venue
            </button>
          )}
        </div>

        {/* Status Alerts */}
        {error && (
          <div className="mb-6 p-4 rounded-xl bg-red-50 text-red-700 flex items-center gap-3 border border-red-100">
            <FiAlertCircle size={20} className="shrink-0" />
            <p className="text-sm font-medium">{error}</p>
          </div>
        )}
        {success && (
          <div className="mb-6 p-4 rounded-xl bg-emerald-50 text-emerald-700 flex items-center gap-3 border border-emerald-100">
            <FiCheck size={20} className="shrink-0" />
            <p className="text-sm font-medium">{success}</p>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
          
          {/* LEFT: Avatar & Quick Actions */}
          <div className="md:col-span-1 space-y-6">
            <div className="bg-white p-6 rounded-3xl shadow-sm border border-gray-100 text-center">
              <div className="relative inline-block mb-4 group">
                <div className="h-32 w-32 rounded-full overflow-hidden bg-gradient-to-br from-emerald-100 to-teal-100 border-4 border-white shadow-lg mx-auto flex items-center justify-center">
                  {avatarPreview ? (
                    <img src={avatarPreview} alt="Profile" className="h-full w-full object-cover" />
                  ) : (
                    <span className="text-4xl font-bold text-emerald-600">{(user.full_name || 'U')[0].toUpperCase()}</span>
                  )}
                </div>
                
                {/* Upload Overlay */}
                <label className="absolute inset-0 flex items-center justify-center bg-black/40 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer">
                  {isUploadingAvatar ? (
                    <div className="animate-spin h-6 w-6 border-2 border-white border-t-transparent rounded-full" />
                  ) : (
                    <div className="flex flex-col items-center">
                      <FiCamera size={24} />
                      <span className="text-[10px] font-bold mt-1">Upload</span>
                    </div>
                  )}
                  <input type="file" accept="image/*" className="hidden" onChange={handleAvatarChange} disabled={isUploadingAvatar} />
                </label>
              </div>

              <h2 className="text-xl font-bold text-gray-900">{user.full_name}</h2>
              <p className="text-sm text-gray-500 mb-4">{user.role === 'owner' ? 'Futsal Owner' : 'Customer'}</p>
              
              <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-gray-100 rounded-full text-xs font-semibold text-gray-600 mb-6">
                <span>Via {user.auth_provider}</span>
              </div>
            </div>

            {/* Password Action */}
            <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
              <div className="flex items-start gap-3">
                <div className="p-2.5 bg-violet-50 text-violet-600 rounded-xl">
                  <FiLock size={20} />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 text-sm">Security</h3>
                  <p className="text-xs text-gray-500 mt-0.5 mb-3">
                    {hasPassword ? 'Update your password to keep your account secure.' : 'Set a password to login with email or username.'}
                  </p>
                  <button 
                    onClick={() => setShowPasswordModal(true)}
                    className="text-xs font-bold text-violet-600 hover:text-violet-700 hover:underline"
                  >
                    {hasPassword ? 'Change Password →' : 'Set Password →'}
                  </button>
                </div>
              </div>
            </div>

            {/* Settings & Permissions */}
            <div className="bg-white p-5 rounded-3xl shadow-sm border border-gray-100">
              <h3 className="font-bold text-gray-900 text-sm mb-4 flex items-center gap-2"><FiSettings size={16} className="text-gray-400" /> Settings & Permissions</h3>
              
              <div className="space-y-4">
                {/* Notifications */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-blue-50 text-blue-600 rounded-lg">
                      <FiBell size={16} />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-800">Push Notifications</p>
                      <p className="text-[10px] text-gray-500 mt-0.5">Receive alerts for bookings</p>
                    </div>
                  </div>
                  {notifGranted ? (
                    <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-1 rounded flex items-center gap-1"><FiCheck size={12}/> Granted</span>
                  ) : (
                    <button onClick={handleNotificationRequest} className="text-xs font-bold text-blue-600 hover:bg-blue-50 px-3 py-1.5 rounded-lg border border-blue-200 transition">Allow</button>
                  )}
                </div>

                {/* Location */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-orange-50 text-orange-600 rounded-lg">
                      <FiMapPin size={16} />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-gray-800">Precise Location</p>
                      <p className="text-[10px] text-gray-500 mt-0.5">Find nearest venues easily</p>
                    </div>
                  </div>
                  {locGranted ? (
                    <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-1 rounded flex items-center gap-1"><FiCheck size={12}/> Granted</span>
                  ) : (
                    <button onClick={handleLocationRequest} className="text-xs font-bold text-orange-600 hover:bg-orange-50 px-3 py-1.5 rounded-lg border border-orange-200 transition">Allow</button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: Profile Details */}
          <div className="md:col-span-2">
            <div className="bg-white rounded-3xl shadow-sm border border-gray-100 overflow-hidden">
              <div className="p-6 sm:p-8 border-b border-gray-50 flex items-center justify-between bg-gray-50/50">
                <h2 className="text-lg font-bold text-gray-900">Personal Information</h2>
                {!isEditing ? (
                  <button 
                    onClick={() => setIsEditing(true)}
                    className="flex items-center gap-1.5 text-sm font-bold text-emerald-600 hover:text-emerald-700 transition"
                  >
                    <FiEdit2 size={16} /> Edit
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button 
                      onClick={() => {
                        setIsEditing(false);
                        setFormData({ full_name: user.full_name || '', phone_number: user.phone_number || '', address: user.address || '' });
                      }}
                      className="flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition"
                    >
                      <FiX size={14} /> Cancel
                    </button>
                    <button 
                      onClick={handleSaveProfile}
                      disabled={isSaving}
                      className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg shadow-sm transition disabled:opacity-50"
                    >
                      {isSaving ? 'Saving...' : <><FiSave size={14} /> Save</>}
                    </button>
                  </div>
                )}
              </div>

              <div className="p-6 sm:p-8 space-y-6">
                
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  {/* Username (Read Only) */}
                  <div>
                    <label className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                      <FiUser size={14} /> Username
                    </label>
                    <div className="w-full px-4 py-3 rounded-xl bg-gray-50 border border-gray-100 text-gray-600 font-medium cursor-not-allowed">
                      @{user.username || '—'}
                    </div>
                    <p className="text-[10px] text-gray-400 mt-1">You can use this to login</p>
                  </div>

                  {/* Email (Read Only) */}
                  <div>
                    <label className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                      <FiMail size={14} /> Email Address
                    </label>
                    <div className="w-full px-4 py-3 rounded-xl bg-gray-50 border border-gray-100 text-gray-600 font-medium cursor-not-allowed flex flex-col items-start gap-1">
                      <span className="truncate w-full">{user.email || 'No email associated'}</span>
                      {user.email && (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md self-start ${user.is_email_verified ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                          {user.is_email_verified ? 'VERIFIED' : 'UNVERIFIED'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                  {/* Full Name */}
                  <div>
                    <label className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                      <FiUser size={14} /> Full Name
                    </label>
                    {isEditing ? (
                      <input 
                        type="text" 
                        name="full_name" 
                        value={formData.full_name} 
                        onChange={handleInputChange}
                        className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 transition outline-none font-medium text-gray-900"
                        placeholder="Your full name"
                      />
                    ) : (
                      <div className="px-4 py-3 text-gray-900 font-medium">{user.full_name || '—'}</div>
                    )}
                  </div>

                  {/* Phone */}
                  <div>
                    <label className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                      <FiPhone size={14} /> Phone Number
                    </label>
                    {isEditing ? (
                      <input 
                        type="tel" 
                        name="phone_number" 
                        value={formData.phone_number} 
                        onChange={handleInputChange}
                        className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 transition outline-none font-medium text-gray-900"
                        placeholder="e.g. 9800000000"
                      />
                    ) : (
                      <div className="px-4 py-3 text-gray-900 font-medium">{user.phone_number || '—'}</div>
                    )}
                  </div>

                  {/* Address */}
                  <div className="sm:col-span-2">
                    <label className="flex items-center gap-2 text-xs font-bold text-gray-500 uppercase tracking-wider mb-2">
                      <FiMapPin size={14} /> Address
                    </label>
                    {isEditing ? (
                      <input 
                        type="text" 
                        name="address" 
                        value={formData.address} 
                        onChange={handleInputChange}
                        className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 transition outline-none font-medium text-gray-900"
                        placeholder="Your address"
                      />
                    ) : (
                      <div className="px-4 py-3 text-gray-900 font-medium">{user.address || '—'}</div>
                    )}
                  </div>
                </div>

              </div>
            </div>
          </div>
        </div>

      </div>

      {/* --- Password Modal --- */}
      {showPasswordModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 px-4 backdrop-blur-sm">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-6 border-b border-gray-100 flex items-center justify-between">
              <h3 className="text-xl font-bold text-gray-900">
                {hasPassword ? 'Change Password' : 'Set Password'}
              </h3>
              <button 
                onClick={() => setShowPasswordModal(false)}
                className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition"
              >
                <FiX size={20} />
              </button>
            </div>
            
            <form onSubmit={handlePasswordSubmit} className="p-6 space-y-4">
              {passError && <div className="p-3 bg-red-50 text-red-600 rounded-xl text-sm font-medium border border-red-100">{passError}</div>}
              {passSuccess && <div className="p-3 bg-emerald-50 text-emerald-600 rounded-xl text-sm font-medium border border-emerald-100">{passSuccess}</div>}
              
              {hasPassword && (
                <div>
                  <label className="block text-xs font-bold text-gray-700 mb-1.5">Current Password</label>
                  <input 
                    type="password" 
                    required 
                    value={passData.old_password}
                    onChange={(e) => setPassData({...passData, old_password: e.target.value})}
                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-violet-500 focus:ring-2 focus:ring-violet-200 outline-none transition"
                    placeholder="Enter current password"
                  />
                </div>
              )}
              
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">New Password</label>
                <input 
                  type="password" 
                  required 
                  minLength={8}
                  value={passData.new_password}
                  onChange={(e) => setPassData({...passData, new_password: e.target.value})}
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-violet-500 focus:ring-2 focus:ring-violet-200 outline-none transition"
                  placeholder="At least 8 characters"
                />
              </div>
              
              <div>
                <label className="block text-xs font-bold text-gray-700 mb-1.5">Confirm New Password</label>
                <input 
                  type="password" 
                  required 
                  minLength={8}
                  value={passData.confirm_password}
                  onChange={(e) => setPassData({...passData, confirm_password: e.target.value})}
                  className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-violet-500 focus:ring-2 focus:ring-violet-200 outline-none transition"
                  placeholder="Confirm your password"
                />
              </div>
              
              <div className="pt-4">
                <button 
                  type="submit"
                  disabled={isSavingPass}
                  className="w-full py-3.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold shadow-md hover:shadow-lg transition disabled:opacity-50"
                >
                  {isSavingPass ? 'Saving...' : (hasPassword ? 'Change Password' : 'Save Password')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </Layout>
  );
};

export default Profile;
