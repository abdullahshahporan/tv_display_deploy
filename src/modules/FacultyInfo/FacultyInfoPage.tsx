"use client";

import SpotlightCard from '@/components/ui/SpotlightCard';
import { TeacherDesignation, TeacherWithAuth } from '@/lib/supabase';
import { addTeacher, getAllTeachersResult, deleteTeacher, resetTeacherPassword, updateTeacherProfile, toggleTeacherLeave, setTeacherHead } from '@/services/teacherService';
import { motion, AnimatePresence } from 'framer-motion';
import { Plus, UserCog, Loader2, AlertCircle, X, Check, Key, Upload, UserX } from 'lucide-react';
import { useEffect, useState } from 'react';
import FacultyCard from './FacultyCard';
import { FileUploadModal, teacherUploadConfig } from '@/components/upload';

export default function FacultyInfoPage() {
  const [teachers, setTeachers] = useState<TeacherWithAuth[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterDesignation, setFilterDesignation] = useState<string>('all');
  const [activeTab, setActiveTab] = useState<'view' | 'add'>('view');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [editingTeacher, setEditingTeacher] = useState<TeacherWithAuth | null>(null);
  const [editFormData, setEditFormData] = useState({ full_name: '', phone: '', designation: 'LECTURER' as TeacherDesignation });
  const [passwordPopup, setPasswordPopup] = useState<{ show: boolean; password: string; teacherName: string }>({ show: false, password: '', teacherName: '' });
  const [showUpload, setShowUpload] = useState(false);

  const [formData, setFormData] = useState({
    full_name: '',
    email: '',
    phone: '',
    designation: 'LECTURER' as TeacherDesignation,
  });

  // Load teachers on mount
  useEffect(() => {
    loadTeachers();
  }, []);

  const loadTeachers = async () => {
    setLoading(true);
    setError(null);
    const result = await getAllTeachersResult();
    if (result.success && result.data) {
      setTeachers(result.data.filter((teacher) => teacher.department !== 'External'));
    } else {
      setTeachers([]);
      setError(result.error || 'Failed to load faculty records');
    }
    setLoading(false);
  };

  const designationRank: Record<string, number> = {
    PROFESSOR: 0,
    ASSOCIATE_PROFESSOR: 1,
    ASSISTANT_PROFESSOR: 2,
    LECTURER: 3,
  };

  const filteredTeachers = teachers.filter(t => {
    const matchesSearch = t.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                          t.profile.email.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesDesignation = filterDesignation === 'all' || t.designation === filterDesignation;
    return matchesSearch && matchesDesignation;
  }).sort((a, b) => {
    // On-leave teachers always go to the bottom
    if (a.is_on_leave !== b.is_on_leave) return a.is_on_leave ? 1 : -1;
    // Within same leave status, sort by designation rank
    return (designationRank[a.designation] ?? 9) - (designationRank[b.designation] ?? 9);
  });

  const activeTeachers = filteredTeachers.filter(t => !t.is_on_leave);
  const onLeaveTeachers = filteredTeachers.filter(t => t.is_on_leave);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setSuccess(null);

    const result = await addTeacher(formData);

    if (result.success) {
      setSuccess('Teacher added successfully!');
      setFormData({ full_name: '', email: '', phone: '', designation: 'LECTURER' });
      setActiveTab('view'); // Switch to view tab
      await loadTeachers();
      setTimeout(() => setSuccess(null), 3000);
    } else {
      setError(result.error || 'Failed to add teacher');
    }

    setLoading(false);
  };

  const handleDelete = async (userId: string) => {
    if (!confirm('Are you sure you want to deactivate this teacher?')) return;

    setLoading(true);
    const result = await deleteTeacher(userId);

    if (result.success) {
      setSuccess('Teacher deactivated successfully!');
      await loadTeachers();
      setTimeout(() => setSuccess(null), 3000);
    } else {
      setError(result.error || 'Failed to deactivate teacher');
    }

    setLoading(false);
  };

  const handleCopyPassword = async (teacher: TeacherWithAuth) => {
    setLoading(true);
    const result = await resetTeacherPassword(teacher.user_id);
    setLoading(false);

    if (result.success && result.newPassword) {
      setPasswordPopup({
        show: true,
        password: result.newPassword,
        teacherName: teacher.full_name,
      });
    } else {
      setError(result.error || 'Failed to reset password');
      setTimeout(() => setError(null), 3000);
    }
  };

  const handleEditProfile = (teacher: TeacherWithAuth) => {
    setEditingTeacher(teacher);
    setEditFormData({
      full_name: teacher.full_name,
      phone: teacher.phone,
      designation: teacher.designation,
    });
  };

  const handleUpdateProfile = async () => {
    if (!editingTeacher) return;
    setLoading(true);
    setError(null);

    const result = await updateTeacherProfile(editingTeacher.user_id, editFormData);

    if (result.success) {
      setSuccess('Profile updated successfully!');
      setEditingTeacher(null);
      await loadTeachers();
      setTimeout(() => setSuccess(null), 3000);
    } else {
      setError(result.error || 'Failed to update profile');
    }
    setLoading(false);
  };

  const handleToggleLeave = async (teacher: TeacherWithAuth) => {
    setLoading(true);
    const isOnLeave = !teacher.is_on_leave;
    const result = await toggleTeacherLeave(teacher.user_id, isOnLeave);
    if (result.success) {
      setSuccess(`${teacher.full_name} marked as ${isOnLeave ? 'on leave' : 'present'}.`);
      await loadTeachers();
      setTimeout(() => setSuccess(null), 3000);
    } else {
      setError(result.error || 'Failed to update leave status');
      setTimeout(() => setError(null), 3000);
    }
    setLoading(false);
  };

  const handleSetHead = async (teacher: TeacherWithAuth) => {
    const isHead = teacher.is_head || teacher.profile.role === 'HEAD';
    if (!confirm(isHead ? `Remove Head access from ${teacher.full_name}?` : `Make ${teacher.full_name} the Head of Department? This replaces the current Head.`)) return;
    setLoading(true);
    setError(null);
    const result = await setTeacherHead(teacher.user_id, !isHead);
    if (result.success) {
      setSuccess(isHead ? 'Head access removed.' : 'Head access granted.');
      await loadTeachers();
    } else {
      setError(result.error || 'Failed to update Head access');
    }
    setLoading(false);
  };

  return (
    <div className="space-y-6">
      {/* Success/Error Messages */}
      {success && (
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-emerald-500/20 border border-emerald-500/30 text-emerald-400 px-4 py-3 rounded-lg flex items-center gap-2"
        >
          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
          </svg>
          {success}
        </motion.div>
      )}

      {error && (
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-red-500/20 border border-red-500/30 text-red-400 px-4 py-3 rounded-lg flex items-center gap-2"
        >
          <AlertCircle className="w-5 h-5" />
          {error}
        </motion.div>
      )}

      {/* Header with Tabs */}
      <motion.div 
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col md:flex-row md:items-center justify-between gap-4"
      >
        <div>
          <h1 className="text-2xl font-bold text-gray-700 dark:text-white">Teacher Info</h1>
          <p className="text-gray-400 dark:text-[#b1a7a6] mt-1">Permanent department teachers. Visiting teachers appear with their assigned courses in the routine.</p>
        </div>
        
        <div className="flex items-center gap-2">
          {/* Upload CSV Button */}
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setShowUpload(true)}
            className="px-4 py-2 border border-gray-200 dark:border-[#3d4951] text-gray-700 dark:text-[#b1a7a6] rounded-lg transition-all flex items-center gap-2 hover:bg-gray-50 dark:hover:bg-[#3d4951]/30"
          >
            <Upload className="w-5 h-5" />
            Upload CSV
          </motion.button>

          {/* Tab Navigation */}
          <div className="flex bg-gray-100 border border-gray-200 rounded-full p-1">
            <button
              onClick={() => setActiveTab('view')}
              className={`px-5 py-2.5 rounded-full text-sm font-medium transition-all flex items-center gap-2 ${
                activeTab === 'view' 
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/25' 
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              <UserCog className="w-4 h-4" />
              View Faculty
            </button>
            <button
              onClick={() => setActiveTab('add')}
              className={`px-5 py-2.5 rounded-full text-sm font-medium transition-all flex items-center gap-2 ${
                activeTab === 'add' 
                  ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/25' 
                  : 'text-gray-500 hover:text-gray-700'
              }`}
            >
              <Plus className="w-4 h-4" />
              Add Faculty
            </button>
          </div>
        </div>
      </motion.div>

      {/* Content based on active tab */}
      {activeTab === 'view' ? (
        <>
          {/* Filters */}
          <motion.div 
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="flex flex-col sm:flex-row gap-4"
          >
            <div className="flex-1">
              <input
                type="text"
                placeholder="Search by name or email..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full px-4 py-2 border border-gray-200 dark:border-[#3d4951] rounded-lg bg-white dark:bg-[#161a1d] text-gray-700 dark:text-white placeholder:text-gray-400 dark:placeholder:text-white/40 focus:border-indigo-400 dark:focus:border-red-400 focus:outline-none focus:ring-1 focus:ring-indigo-300 dark:focus:ring-red-400"
              />
            </div>
            <select
              value={filterDesignation}
              onChange={(e) => setFilterDesignation(e.target.value)}
              className="px-4 py-2 border border-gray-200 dark:border-[#3d4951] rounded-lg bg-white dark:bg-[#161a1d] text-gray-700 dark:text-white focus:border-indigo-400 dark:focus:border-red-400 focus:outline-none"
            >
              <option value="all">All Designations</option>
              <option value="PROFESSOR">Professor</option>
              <option value="ASSOCIATE_PROFESSOR">Associate Professor</option>
              <option value="ASSISTANT_PROFESSOR">Assistant Professor</option>
              <option value="LECTURER">Lecturer</option>
            </select>
          </motion.div>

          {/* Faculty Grid */}
          {loading && teachers.length === 0 ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="w-8 h-8 animate-spin text-indigo-500 dark:text-red-600" />
            </div>
          ) : error ? null : filteredTeachers.length === 0 ? (
            <div className="text-center py-12 text-gray-400 dark:text-[#b1a7a6]">
              No teachers found. {filterDesignation !== 'all' || searchTerm ? 'Try adjusting your filters.' : 'Add your first teacher to get started.'}
            </div>
          ) : (
            <div className="space-y-6">
              {/* Active Teachers */}
              {activeTeachers.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {activeTeachers.map((teacher, index) => (
                    <FacultyCard
                      key={teacher.user_id}
                      teacher={teacher}
                      index={index}
                      onUpdate={handleEditProfile}
                      onToggleLeave={handleToggleLeave}
                      onSetHead={handleSetHead}
                      onCopyPassword={handleCopyPassword}
                      onDelete={(t) => handleDelete(t.user_id)}
                    />
                  ))}
                </div>
              )}

              {/* On Leave Separator & Section */}
              {onLeaveTeachers.length > 0 && (
                <>
                  <div className="flex items-center gap-3 pt-2">
                    <div className="flex-1 h-px bg-amber-500/30" />
                    <div className="flex items-center gap-2 px-4 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/20">
                      <UserX className="w-4 h-4 text-amber-500" />
                      <span className="text-sm font-medium text-amber-500">
                        On Leave ({onLeaveTeachers.length})
                      </span>
                    </div>
                    <div className="flex-1 h-px bg-amber-500/30" />
                  </div>
                  <p className="text-center text-xs text-gray-400 dark:text-amber-500/60 -mt-3">
                    These teachers cannot be assigned to any course
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 opacity-75">
                    {onLeaveTeachers.map((teacher, index) => (
                      <FacultyCard
                        key={teacher.user_id}
                        teacher={teacher}
                        index={index}
                        onUpdate={handleEditProfile}
                        onToggleLeave={handleToggleLeave}
                        onSetHead={handleSetHead}
                        onCopyPassword={handleCopyPassword}
                        onDelete={(t) => handleDelete(t.user_id)}
                      />
                    ))}
                  </div>
                </>
              )}
            </div>
          )}
        </>
      ) : (
        /* Add Faculty Section */
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="max-w-2xl mx-auto"
        >
                <SpotlightCard className="p-6">
                  <h2 className="text-xl font-bold text-gray-800 mb-6">Add New Faculty Member</h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1">Full Name</label>
                <input
                  type="text"
                  value={formData.full_name}
                  onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                  className="w-full px-4 py-2 border border-gray-200 rounded-lg bg-white text-gray-700 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-300"
                  required
                  disabled={loading}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-600 mb-1">Email</label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="name@cse.kuet.ac.bd"
                  className="w-full px-4 py-2 border border-gray-200 rounded-lg bg-white text-gray-700 placeholder:text-gray-400 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-300"
                  required
                  disabled={loading}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-600 mb-1">Phone <span className="text-gray-400">(optional)</span></label>
                  <input
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                    placeholder="e.g., 01712345678"
                    className="w-full px-4 py-2 border border-gray-200 rounded-lg bg-white text-gray-700 placeholder:text-gray-400 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-300"
                    disabled={loading}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-600 mb-1">Designation</label>
                  <select
                    value={formData.designation}
                    onChange={(e) => setFormData({ ...formData, designation: e.target.value as TeacherDesignation })}
                    className="w-full px-4 py-2 border border-gray-200 rounded-lg bg-white text-gray-700 focus:border-indigo-400 focus:outline-none focus:ring-1 focus:ring-indigo-300"
                    disabled={loading}
                  >
                    <option value="PROFESSOR">Professor</option>
                    <option value="ASSOCIATE_PROFESSOR">Associate Professor</option>
                    <option value="ASSISTANT_PROFESSOR">Assistant Professor</option>
                    <option value="LECTURER">Lecturer</option>
                  </select>
                </div>
              </div>
              <div className="flex gap-3 pt-4">
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  type="button"
                  onClick={() => setFormData({ full_name: '', email: '', phone: '', designation: 'LECTURER' })}
                  className="flex-1 px-4 py-2 border border-gray-200 rounded-full text-gray-600 hover:bg-gray-50"
                  disabled={loading}
                >
                  Reset
                </motion.button>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  type="submit"
                  className="flex-1 px-4 py-2 bg-indigo-600 text-white rounded-full flex items-center justify-center gap-2"
                  disabled={loading}
                >
                  {loading ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Adding...
                    </>
                  ) : (
                    'Add Faculty'
                  )}
                </motion.button>
              </div>
            </form>
          </SpotlightCard>
        </motion.div>
      )}

      {/* Edit Profile Modal */}
      <AnimatePresence>
        {editingTeacher && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
            onClick={() => setEditingTeacher(null)}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white border border-gray-200 rounded-2xl p-6 w-full max-w-md shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-6">
                <h3 className="text-lg font-semibold text-gray-900">Edit Profile</h3>
                <button onClick={() => setEditingTeacher(null)} className="text-gray-400 hover:text-gray-600">
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-sm text-gray-600 mb-1">Full Name</label>
                  <input
                    type="text"
                    value={editFormData.full_name}
                    onChange={(e) => setEditFormData({ ...editFormData, full_name: e.target.value })}
                    className="w-full px-4 py-2 rounded-lg bg-white border border-gray-200 text-gray-700 focus:outline-none focus:ring-2 focus:ring-indigo-300"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-600 mb-1">Phone</label>
                  <input
                    type="text"
                    value={editFormData.phone}
                    onChange={(e) => setEditFormData({ ...editFormData, phone: e.target.value })}
                    className="w-full px-4 py-2 rounded-lg bg-white border border-gray-200 text-gray-700 focus:outline-none focus:ring-2 focus:ring-indigo-300"
                  />
                </div>
                <div>
                  <label className="block text-sm text-gray-600 mb-1">Designation</label>
                  <select
                    value={editFormData.designation}
                    onChange={(e) => setEditFormData({ ...editFormData, designation: e.target.value as TeacherDesignation })}
                    className="w-full px-4 py-2 rounded-lg bg-white border border-gray-200 text-gray-700 focus:outline-none focus:ring-2 focus:ring-indigo-300"
                  >
                    <option value="LECTURER">Lecturer</option>
                    <option value="ASSISTANT_PROFESSOR">Assistant Professor</option>
                    <option value="ASSOCIATE_PROFESSOR">Associate Professor</option>
                    <option value="PROFESSOR">Professor</option>
                  </select>
                </div>
              </div>

              <div className="flex gap-3 mt-6">
                <button
                  onClick={() => setEditingTeacher(null)}
                  className="flex-1 px-4 py-2 rounded-full border border-gray-200 text-gray-600 hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleUpdateProfile}
                  disabled={loading}
                  className="flex-1 px-4 py-2 rounded-full bg-indigo-600 text-white flex items-center justify-center gap-2 disabled:opacity-50"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                  Save Changes
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Password Popup Modal */}
      <AnimatePresence>
        {passwordPopup.show && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
            onClick={() => setPasswordPopup({ show: false, password: '', teacherName: '' })}
          >
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              className="bg-white border border-gray-200 rounded-2xl p-6 w-full max-w-sm shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold text-gray-900">New Password</h3>
                <button
                  onClick={() => setPasswordPopup({ show: false, password: '', teacherName: '' })}
                  className="text-gray-400 hover:text-gray-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <p className="text-gray-500 text-sm mb-2">
                Password for <span className="text-gray-900 font-medium">{passwordPopup.teacherName}</span>
              </p>

              <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 mb-3 flex items-center justify-between">
                <span className="font-mono text-2xl tracking-widest text-indigo-600">{passwordPopup.password}</span>
              </div>

              <p className="text-amber-600 text-xs mb-4">
                ⚠ This is a NEW password. The old password has been replaced.
              </p>

              <button
                onClick={() => {
                  navigator.clipboard.writeText(passwordPopup.password);
                  setSuccess('Password copied to clipboard!');
                  setTimeout(() => setSuccess(null), 2000);
                  setPasswordPopup({ show: false, password: '', teacherName: '' });
                }}
                className="w-full px-4 py-2 rounded-full bg-indigo-600 text-white flex items-center justify-center gap-2"
              >
                <Key className="w-4 h-4" />
                Copy to Clipboard
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bulk Upload Modal */}
      <FileUploadModal
        show={showUpload}
        onClose={() => setShowUpload(false)}
        onImportComplete={loadTeachers}
        config={teacherUploadConfig}
      />

    </div>
  );
}
