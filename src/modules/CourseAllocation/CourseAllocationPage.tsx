"use client";

import SpotlightCard from '@/components/ui/SpotlightCard';
import { DBCourse, isSupabaseConfigured, supabase } from '@/lib/supabase';
import { AnimatePresence, motion } from 'framer-motion';
import { useCallback, useEffect, useState } from 'react';
import { Check, Search, UserPlus, Upload } from 'lucide-react';
import { FileUploadModal, courseAllocationUploadConfig } from '@/components/upload';
import { Select } from '@/components/ui/FormPicker';

// Types for API responses
interface TeacherProfile {
  email: string;
}

interface TeacherData {
  user_id: string;
  full_name: string;
  phone: string | null;
  department: string;
  designation: string;
  is_on_leave: boolean;
  leave_reason: string | null;
  profiles: TeacherProfile;
}

type AssignTeacherInput = {
  teacherUserId?: string;
  teacherUserIds?: string[];
  externalTeacherName?: string;
};

interface OfferingData {
  id: string;
  course_id: string;
  teacher_user_id: string;
  term: string | null;
  session: string | null;
  section: string | null;
  is_active: boolean;
  courses: DBCourse;
  teachers: TeacherData;
}

// ==========================================
// Assign Teacher Modal
// ==========================================
function AssignTeacherModal({
  course,
  allTeachers,
  existingAssignments,
  onClose,
  onAssign,
  assigning,
}: {
  course: DBCourse;
  allTeachers: TeacherData[];
  existingAssignments: string[]; // teacher user_ids already assigned
  onClose: () => void;
  onAssign: (input: AssignTeacherInput) => void;
  assigning: boolean;
}) {
  const [search, setSearch] = useState('');
  const [selectedTeacherIds, setSelectedTeacherIds] = useState<string[]>([]);
  const [externalTeacherName, setExternalTeacherName] = useState('');
  const cleanedExternalTeacherName = externalTeacherName.trim().replace(/\s+/g, ' ');
  const remainingSlots = Math.max(0, 2 - existingAssignments.length);
  const canSelectMoreTeachers = selectedTeacherIds.length < remainingSlots;

  const filteredTeachers = allTeachers.filter(
    (t) =>
      !existingAssignments.includes(t.user_id) &&
      !t.is_on_leave &&
      t.department !== 'External' &&
      (t.full_name.toLowerCase().includes(search.toLowerCase()) ||
        t.designation.toLowerCase().includes(search.toLowerCase()))
  );

  const onLeaveCount = allTeachers.filter((t) => t.is_on_leave && t.department !== 'External' && !existingAssignments.includes(t.user_id)).length;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        initial={{ scale: 0.9, y: 40 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.9, y: 40 }}
        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
        className="w-full max-w-md bg-white dark:bg-[#161a1d] border border-gray-200 dark:border-[#3d4951] rounded-2xl shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-200 dark:border-[#3d4951] bg-gray-50 dark:bg-[#0b090a]">
          <h2 className="text-lg font-bold text-gray-700 dark:text-white">Assign Teacher</h2>
          <p className="text-sm text-gray-400 dark:text-[#b1a7a6] mt-0.5">
            <span className="font-medium text-gray-700 dark:text-[#d3d3d3]">{course.code}</span> — {course.title}
          </p>
        </div>

        {/* Search */}
        <div className="px-6 pt-4">
          <div className="mb-4 rounded-xl border border-dashed border-[#D9A299]/70 dark:border-red-400/40 bg-[#FFF7ED] dark:bg-red-950/10 p-3">
            <label className="block text-xs font-semibold text-gray-700 dark:text-[#d3d3d3] mb-1">
              External teacher
            </label>
            <p className="text-[11px] text-gray-400 dark:text-[#b1a7a6] mb-2">
              If the teacher is not in the system, type the name here and assign.
            </p>
            <input
              type="text"
              value={externalTeacherName}
              onChange={(e) => {
                setExternalTeacherName(e.target.value);
                setSelectedTeacherIds([]);
              }}
              placeholder="e.g. Dr. External Faculty"
              className="w-full px-3 py-2 border border-[#D9A299]/50 dark:border-red-400/30 rounded-lg bg-white dark:bg-[#0b090a] text-gray-700 dark:text-white placeholder-gray-400/50 dark:placeholder-[#b1a7a6]/50 focus:ring-2 focus:ring-indigo-300 dark:focus:ring-red-400 focus:border-transparent text-sm transition-all"
            />
          </div>

          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-gray-700 dark:text-white">Choose teachers</p>
              <p className="text-[11px] text-gray-400 dark:text-[#b1a7a6]">
                Select up to {remainingSlots} teacher{remainingSlots === 1 ? '' : 's'} for this course.
              </p>
            </div>
            <span className="rounded-full border border-[#D9A299]/50 bg-[#FFF7ED] px-3 py-1 text-xs font-semibold text-gray-700 dark:border-red-400/30 dark:bg-red-500/10 dark:text-red-100">
              {selectedTeacherIds.length}/{remainingSlots}
            </span>
          </div>

          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 dark:text-[#b1a7a6]/70" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search teachers..."
              className="w-full pl-10 pr-4 py-2 border border-gray-200 dark:border-[#3d4951] rounded-lg bg-white dark:bg-[#0b090a] text-gray-700 dark:text-white placeholder-gray-400/50 dark:placeholder-[#b1a7a6]/50 focus:ring-2 focus:ring-indigo-300 dark:focus:ring-red-400 focus:border-transparent text-sm transition-all"
            />
          </div>
        </div>

        {/* Teacher List */}
        <div className="px-6 py-4 max-h-[40vh] overflow-y-auto space-y-2 [&::-webkit-scrollbar]:w-[4px] [&::-webkit-scrollbar-thumb]:bg-[#DCC5B2] dark:[&::-webkit-scrollbar-thumb]:bg-white/20 [&::-webkit-scrollbar-thumb]:rounded-full">
          {filteredTeachers.length === 0 ? (
            <p className="text-sm text-gray-400 dark:text-[#b1a7a6]/70 text-center py-4">
              {allTeachers.length === 0 ? 'No teachers found in the system' : 'All teachers are already assigned or on leave'}
            </p>
          ) : (
            filteredTeachers.map((teacher) => {
              const isSelected = selectedTeacherIds.includes(teacher.user_id);
              const selectionDisabled = !isSelected && !canSelectMoreTeachers;
              return (
                <motion.button
                  key={teacher.user_id}
                  whileHover={selectionDisabled ? undefined : { scale: 1.01 }}
                  whileTap={{ scale: 0.99 }}
                  onClick={() => {
                    if (isSelected) {
                      setSelectedTeacherIds((current) => current.filter((id) => id !== teacher.user_id));
                      return;
                    }
                    if (!canSelectMoreTeachers) return;
                    setSelectedTeacherIds((current) => [...current, teacher.user_id]);
                    setExternalTeacherName('');
                  }}
                  disabled={selectionDisabled}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border transition-all duration-200 text-left ${
                    isSelected
                      ? 'bg-[#FFF7ED] border-[#D9A299] shadow-sm dark:bg-red-600/20 dark:border-red-400/50'
                      : selectionDisabled
                        ? 'bg-gray-50 text-gray-400 border-gray-200 opacity-60 cursor-not-allowed dark:bg-white/[0.02] dark:border-[#3d4951]'
                        : 'bg-white dark:bg-white/[0.02] border-gray-200 dark:border-[#3d4951] hover:border-indigo-400/50 dark:hover:border-red-400/30'
                  }`}
                >
                  {/* Checkbox */}
                  <div className={`w-5 h-5 rounded-md border-2 flex items-center justify-center flex-shrink-0 transition-all ${
                    isSelected
                      ? 'bg-[#D9A299] dark:bg-red-600 border-[#D9A299] dark:border-red-400'
                      : 'border-gray-200 dark:border-[#3d4951]'
                  }`}>
                    {isSelected && (
                      <Check className="h-3.5 w-3.5 text-white" />
                    )}
                  </div>
                  {/* Avatar */}
                  <div className="w-9 h-9 rounded-full bg-indigo-100/30 dark:bg-red-600/30 border border-[#D9A299]/50 dark:border-red-400/40 flex items-center justify-center text-gray-700 dark:text-white text-sm font-semibold flex-shrink-0">
                    {teacher.full_name.charAt(0)}
                  </div>
                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-700 dark:text-white truncate">{teacher.full_name}</p>
                    <p className="text-xs text-gray-400 dark:text-[#b1a7a6]">{teacher.designation}</p>
                  </div>
                  {isSelected && (
                    <span className="rounded-full bg-[#D9A299]/20 px-2 py-1 text-[11px] font-semibold text-gray-700 dark:bg-red-400/10 dark:text-red-100">
                      Selected
                    </span>
                  )}
                </motion.button>
              );
            })
          )}
        </div>

        {/* On Leave Notice */}
        {onLeaveCount > 0 && (
          <div className="px-6 py-2 text-xs text-amber-500 dark:text-amber-400/70 bg-amber-50 dark:bg-amber-500/5 border-t border-amber-200 dark:border-amber-500/10">
            {onLeaveCount} teacher{onLeaveCount > 1 ? 's' : ''} on leave (hidden from list)
          </div>
        )}

        {/* Footer */}
        <div className="px-6 py-4 border-t border-gray-200 dark:border-[#3d4951] bg-gray-50/50 dark:bg-white/[0.02] flex items-center justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-gray-200 dark:border-[#3d4951] text-gray-700 dark:text-[#d3d3d3] hover:bg-[#DCC5B2]/30 dark:hover:bg-[#0b090a] transition-colors text-sm font-medium"
          >
            Cancel
          </button>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => {
              if (selectedTeacherIds.length > 0) {
                onAssign({ teacherUserIds: selectedTeacherIds });
                return;
              }
              if (cleanedExternalTeacherName) {
                onAssign({ externalTeacherName: cleanedExternalTeacherName });
              }
            }}
            disabled={(selectedTeacherIds.length === 0 && !cleanedExternalTeacherName) || assigning}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-lg bg-gradient-to-r from-[#D9A299] to-[#DCC5B2] dark:from-[#ba181b] dark:to-[#e5383b] text-white font-medium text-sm shadow-lg shadow-[#D9A299]/25 dark:shadow-red-600/25 hover:from-[#C88989] hover:to-[#CCB5A2] dark:hover:from-[#e32a2d] dark:hover:to-[#ea5f62] transition-all disabled:opacity-50"
          >
            <UserPlus className="h-4 w-4" />
            {assigning ? 'Assigning...' : selectedTeacherIds.length > 1 ? 'Assign Teachers' : 'Assign Teacher'}
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ==========================================
// Remove Teacher Confirmation
// ==========================================
function RemoveTeacherModal({
  teacherName,
  courseCode,
  courseTitle,
  onClose,
  onConfirm,
  removing,
}: {
  teacherName: string;
  courseCode: string;
  courseTitle: string;
  onClose: () => void;
  onConfirm: () => void;
  removing: boolean;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <motion.div
        initial={{ scale: 0.9, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.9, y: 20 }}
        className="w-full max-w-sm bg-white dark:bg-[#161a1d] border border-gray-200 dark:border-[#3d4951] rounded-2xl shadow-2xl overflow-hidden"
      >
        <div className="p-6 text-center">
          <div className="w-14 h-14 mx-auto mb-4 rounded-full bg-amber-500/10 flex items-center justify-center">
            <svg className="w-7 h-7 text-amber-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7a4 4 0 11-8 0 4 4 0 018 0zM9 14a6 6 0 00-6 6v1h12v-1a6 6 0 00-6-6zM21 12h-6" />
            </svg>
          </div>
          <h3 className="text-lg font-bold text-gray-700 dark:text-white mb-1">Remove Teacher</h3>
          <p className="text-sm text-gray-400 dark:text-[#b1a7a6]">
            Remove <span className="font-semibold text-gray-700 dark:text-white">{teacherName}</span> from
          </p>
          <p className="text-sm font-semibold text-gray-700 dark:text-white mt-0.5">
            {courseCode} — {courseTitle}?
          </p>
        </div>
        <div className="px-6 py-4 border-t border-gray-200 dark:border-[#3d4951] flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 rounded-lg border border-gray-200 dark:border-[#3d4951] text-gray-700 dark:text-[#d3d3d3] hover:bg-[#DCC5B2]/30 dark:hover:bg-[#0b090a] transition-colors text-sm font-medium"
          >
            Cancel
          </button>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={onConfirm}
            disabled={removing}
            className="flex-1 px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-medium text-sm shadow-lg shadow-amber-500/25 transition-all disabled:opacity-50"
          >
            {removing ? 'Removing...' : 'Remove'}
          </motion.button>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ==========================================
// Main Course Allocation Page
// (Teacher Assignment Only — fetches from API)
// ==========================================
export default function CourseAllocationPage() {
  const [courses, setCourses] = useState<DBCourse[]>([]);
  const [teachers, setTeachers] = useState<TeacherData[]>([]);
  const [offerings, setOfferings] = useState<OfferingData[]>([]);
  const [loading, setLoading] = useState(true);
  const [assigning, setAssigning] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filterType, setFilterType] = useState<string>('all');
  const [assignCourse, setAssignCourse] = useState<DBCourse | null>(null);
  const [removeInfo, setRemoveInfo] = useState<{ offeringId: string; teacherName: string; courseCode: string; courseTitle: string } | null>(null);
  const [realtimeStatus, setRealtimeStatus] = useState<string>('connecting');
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [showUpload, setShowUpload] = useState(false);

  // Fetch all data
  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [coursesRes, teachersRes, offeringsRes] = await Promise.all([
        fetch('/api/courses'),
        fetch('/api/teachers'),
        fetch('/api/course-offerings'),
      ]);
      const [coursesData, teachersData, offeringsData] = await Promise.all([
        coursesRes.json(),
        teachersRes.json(),
        offeringsRes.json(),
      ]);
      setCourses(Array.isArray(coursesData) ? coursesData : []);
      // Teachers API returns array of teacher objects with profile data
      // Map to our expected shape
      const mappedTeachers: TeacherData[] = (Array.isArray(teachersData) ? teachersData : []).map((t: any) => ({
        user_id: t.user_id,
        full_name: t.full_name || 'Unknown',
        phone: t.phone || null,
        department: t.department || 'CSE',
        designation: t.designation || '',
        is_on_leave: t.is_on_leave || false,
        leave_reason: t.leave_reason || null,
        profiles: {
          email: t.profiles?.email || t.profile?.email || t.email || '',
        },
      }));
      setTeachers(mappedTeachers);
      setOfferings(Array.isArray(offeringsData) ? offeringsData : []);
      setError(null);
    } catch {
      setError('Failed to load data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // ==========================================
  // Supabase Real-Time Subscription
  // ==========================================
  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    if ((process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').startsWith('http://localhost:')) {
      setRealtimeStatus('polling');
      const interval = setInterval(() => void fetchData(), 30_000);
      return () => clearInterval(interval);
    }

    const channel = supabase
      .channel('course-allocation-realtime')
      .on(
        'postgres_changes',
        {
          event: '*', // Listen to INSERT, UPDATE, DELETE
          schema: 'public',
          table: 'course_offerings',
        },
        (payload) => {
          console.log('[Realtime] course_offerings changed:', payload.eventType, payload);
          // Refetch all data to get joined teacher/course info
          fetchData();
        }
      )
      .subscribe((status) => {
        console.log('[Realtime] Subscription status:', status);
        setRealtimeStatus(status === 'SUBSCRIBED' ? 'connected' : status === 'CLOSED' ? 'disconnected' : 'connecting');
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchData]);

  // Get offerings for a course
  const getOfferingsForCourse = (courseId: string) =>
    offerings.filter((o) => o.course_id === courseId);

  // Get existing teacher IDs for a course
  const getAssignedTeacherIds = (courseId: string) =>
    getOfferingsForCourse(courseId).map((o) => o.teacher_user_id);

  // Filter courses
  const filteredCourses = courses.filter((c) => {
    const matchesType = filterType === 'all' || (c.course_type || 'Theory').toLowerCase() === filterType.toLowerCase();
    return matchesType;
  });

  // Assign teacher
  const handleAssign = async ({ teacherUserId, teacherUserIds, externalTeacherName }: AssignTeacherInput) => {
    if (!assignCourse) return;
    try {
      setAssigning(true);
      const selectedTeacherIds = teacherUserIds?.length ? teacherUserIds : teacherUserId ? [teacherUserId] : [];
      const assignments = selectedTeacherIds.length > 0 ? selectedTeacherIds : [undefined];

      for (const selectedTeacherId of assignments) {
        const res = await fetch('/api/course-offerings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            course_id: assignCourse.id,
            teacher_user_id: selectedTeacherId,
            external_teacher_name: selectedTeacherId ? undefined : externalTeacherName,
          }),
        });
        const result = await res.json();
        if (!res.ok || !result.success) {
          setError(result.error || 'Failed to assign teacher');
          return;
        }
      }

      await fetchData();
      setAssignCourse(null);
      setError(null);
      setSuccessMsg(
        externalTeacherName
          ? 'External teacher assigned successfully!'
          : `${assignments.length} teacher${assignments.length > 1 ? 's' : ''} assigned successfully!`
      );
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch {
      setError('Failed to assign teacher');
    } finally {
      setAssigning(false);
    }
  };

  // Remove assignment
  const handleRemove = async () => {
    if (!removeInfo) return;
    try {
      setRemoving(true);
      const res = await fetch(`/api/course-offerings?id=${removeInfo.offeringId}`, { method: 'DELETE' });

      if (!res.ok) {
        const result = await res.json().catch(() => null);
        setError(result?.error || 'Failed to remove assignment');
        return;
      }

      await fetchData();
      setRemoveInfo(null);
      setError(null);
      setSuccessMsg('Teacher removed successfully!');
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch {
      setError('Failed to remove assignment');
    } finally {
      setRemoving(false);
    }
  };

  // Stats
  const unassigned = courses.filter((c) => getOfferingsForCourse(c.id).length === 0).length;
  const totalAssignments = offerings.length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-700 dark:text-white">Course Allocation</h1>
          <p className="text-gray-400 dark:text-[#b1a7a6] mt-1">Assign teachers to courses</p>
        </div>
        <div className="flex gap-2">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={() => setShowUpload(true)}
            className="px-4 py-2 border border-gray-200 dark:border-[#3d4951] rounded-lg text-gray-700 dark:text-[#d3d3d3] hover:bg-[#DCC5B2]/30 dark:hover:bg-[#0b090a] transition-colors text-sm font-medium flex items-center gap-2"
          >
            <Upload className="w-4 h-4" />
            Upload CSV
          </motion.button>
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            onClick={fetchData}
            disabled={loading}
            className="px-4 py-2 border border-gray-200 dark:border-[#3d4951] rounded-lg text-gray-700 dark:text-[#d3d3d3] hover:bg-[#DCC5B2]/30 dark:hover:bg-[#0b090a] transition-colors text-sm font-medium disabled:opacity-50"
          >
            {loading ? 'Loading...' : 'Refresh'}
          </motion.button>
        </div>
      </div>

      {/* Real-time Connection Indicator */}
      <div className="flex items-center gap-2 text-xs">
        <span className={`inline-block w-2 h-2 rounded-full ${
          realtimeStatus === 'connected' ? 'bg-green-400 animate-pulse' :
          realtimeStatus === 'connecting' ? 'bg-yellow-400 animate-pulse' :
          realtimeStatus === 'polling' ? 'bg-blue-400' :
          'bg-red-400'
        }`} />
        <span className={`${
          realtimeStatus === 'connected' ? 'text-green-500 dark:text-green-400' :
          realtimeStatus === 'connecting' ? 'text-yellow-500 dark:text-yellow-400' :
          realtimeStatus === 'polling' ? 'text-blue-500 dark:text-blue-400' :
          'text-red-500 dark:text-red-400'
        }`}>
          {realtimeStatus === 'connected' ? 'Live — Real-time sync active' :
           realtimeStatus === 'connecting' ? 'Connecting to real-time...' :
           realtimeStatus === 'polling' ? 'Local sync — refreshes every 30 seconds' :
           'Disconnected — changes may not sync automatically'}
        </span>
      </div>

      {/* Success Banner */}
      <AnimatePresence>
        {successMsg && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="px-4 py-3 rounded-lg bg-green-500/10 border border-green-500/30 flex items-center justify-between"
          >
            <p className="text-sm text-green-400">{successMsg}</p>
            <button onClick={() => setSuccessMsg(null)} className="text-green-400 hover:text-green-300">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Error Banner */}
      {error && (
        <div className="px-4 py-3 rounded-lg bg-red-500/10 border border-red-500/30 flex items-center justify-between">
          <p className="text-sm text-red-400">{error}</p>
          <button onClick={() => setError(null)} className="text-red-400 hover:text-red-300">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Total Courses', value: courses.length, icon: '📚' },
          { label: 'Teacher Assignments', value: totalAssignments, icon: '👨‍🏫' },
          { label: 'Unassigned Courses', value: unassigned, icon: '⚠️', alert: unassigned > 0 },
        ].map((stat) => (
          <SpotlightCard
            key={stat.label}
            className={`rounded-xl border p-4 bg-white dark:bg-transparent ${stat.alert ? 'border-amber-400/50 dark:border-amber-400/30' : 'border-gray-200 dark:border-[#3d4951]'}`}
            spotlightColor={stat.alert ? 'rgba(245, 158, 11, 0.15)' : 'rgba(217, 162, 153, 0.15)'}
          >
            <div className="flex items-center gap-3">
              <span className="text-2xl">{stat.icon}</span>
              <div>
                <p className={`text-2xl font-bold ${stat.alert ? 'text-amber-500' : 'text-gray-700 dark:text-white'}`}>{stat.value}</p>
                <p className="text-xs text-gray-400 dark:text-[#b1a7a6]">{stat.label}</p>
              </div>
            </div>
          </SpotlightCard>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <Select
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          wrapperClassName="w-full sm:w-48"
        >
          <option value="all">All Types</option>
          <option value="Theory">Theory</option>
          <option value="Lab">Lab / Sessional</option>
          <option value="Thesis">Thesis</option>
          <option value="Project">Project</option>
        </Select>
      </div>

      {/* Allocation Table */}
      <SpotlightCard className="rounded-xl border border-gray-200 dark:border-[#3d4951] overflow-hidden bg-white dark:bg-transparent" spotlightColor="rgba(217, 162, 153, 0.2)">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 dark:bg-[#0b090a]">
              <tr>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 dark:text-[#b1a7a6] uppercase tracking-wider">Code</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 dark:text-[#b1a7a6] uppercase tracking-wider">Title</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 dark:text-[#b1a7a6] uppercase tracking-wider">Type</th>
                <th className="px-6 py-4 text-center text-xs font-semibold text-gray-700 dark:text-[#b1a7a6] uppercase tracking-wider">Credit</th>
                <th className="px-6 py-4 text-left text-xs font-semibold text-gray-700 dark:text-[#b1a7a6] uppercase tracking-wider">Assigned Teachers</th>
                <th className="px-6 py-4 text-right text-xs font-semibold text-gray-700 dark:text-[#b1a7a6] uppercase tracking-wider">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DCC5B2] dark:divide-[#3d4951]">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center">
                    <div className="flex flex-col items-center gap-2">
                      <div className="w-8 h-8 border-2 border-[#D9A299] dark:border-red-400 border-t-transparent rounded-full animate-spin" />
                      <p className="text-gray-400 dark:text-[#b1a7a6]/70 text-sm">Loading courses & assignments...</p>
                    </div>
                  </td>
                </tr>
              ) : filteredCourses.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-16 text-center">
                    <p className="text-gray-400 dark:text-[#b1a7a6]/70 text-sm">
                      {courses.length === 0 ? 'No courses yet. Add courses from the Course Info page first.' : 'No courses match your filter'}
                    </p>
                  </td>
                </tr>
              ) : (
              filteredCourses.map((course) => {
                const courseOfferings = getOfferingsForCourse(course.id);
                return (
                <tr key={course.id} className="hover:bg-gray-50 dark:hover:bg-[#0b090a] transition-colors">
                  <td className="px-6 py-4">
                    <span className="font-semibold text-gray-700 dark:text-white">{course.code}</span>
                  </td>
                  <td className="px-6 py-4 text-gray-700 dark:text-white">{course.title}</td>
                  <td className="px-6 py-4">
                    <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                      (course.course_type || 'Theory') === 'Theory'
                        ? 'bg-indigo-100/30 text-gray-700 border border-[#D9A299]/50 dark:bg-[#d3d3d3]/20 dark:text-[#d3d3d3] dark:border-[#d3d3d3]/30'
                        : 'bg-[#DCC5B2]/40 text-gray-700 border border-gray-200/60 dark:bg-red-600/20 dark:text-[#e5383b] dark:border-red-400/30'
                    }`}>
                      {course.course_type || 'Theory'}
                    </span>
                  </td>
                  <td className="px-6 py-4 text-center text-gray-400 dark:text-[#b1a7a6]">{course.credit}</td>
                  <td className="px-6 py-4">
                    {courseOfferings.length === 0 ? (
                      <span className="text-xs text-amber-500 italic">No teacher assigned</span>
                    ) : (
                      <div className="flex flex-col gap-2">
                        {courseOfferings.map((offering) => {
                          const name = offering.teachers?.full_name || 'Unknown';
                          return (
                            <div
                              key={offering.id}
                              className="flex max-w-md items-center justify-between gap-3 rounded-xl border border-gray-200/70 bg-white px-3 py-2 shadow-sm transition-colors hover:border-[#D9A299]/70 hover:bg-[#FFF7ED] dark:border-[#3d4951]/60 dark:bg-white/[0.02] dark:hover:border-red-400/40 dark:hover:bg-red-950/10"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <div className="w-7 h-7 rounded-full bg-indigo-100/30 dark:bg-red-600/30 border border-[#D9A299]/50 dark:border-red-400/40 flex items-center justify-center text-xs font-semibold text-gray-700 dark:text-white flex-shrink-0">
                                  {name.charAt(0)}
                                </div>
                                <span className="truncate text-sm text-gray-700 dark:text-[#d3d3d3]">{name}</span>
                              </div>
                              <button
                                onClick={() => setRemoveInfo({
                                  offeringId: offering.id,
                                  teacherName: name,
                                  courseCode: course.code,
                                  courseTitle: course.title,
                                })}
                                className="inline-flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-500 transition-colors hover:bg-red-100 hover:text-red-600 dark:border-red-500/20 dark:bg-red-500/10 dark:text-red-300 dark:hover:bg-red-500/20"
                                title="Remove teacher"
                                aria-label={`Remove ${name}`}
                              >
                                <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center justify-end">
                      <motion.button
                        whileHover={{ scale: 1.05 }}
                        whileTap={{ scale: 0.95 }}
                        onClick={() => setAssignCourse(course)}
                        disabled={courseOfferings.length >= 2}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-all ${
                          courseOfferings.length >= 2
                            ? 'bg-gray-200 text-gray-400 border border-gray-300 cursor-not-allowed dark:bg-[#0b090a] dark:text-[#b1a7a6]/50 dark:border-[#3d4951]/50'
                            : 'bg-indigo-100/20 text-gray-700 border border-[#D9A299]/40 hover:bg-indigo-100/30 dark:bg-red-600/20 dark:text-[#e5383b] dark:border-red-400/30 dark:hover:bg-red-600/30'
                        }`}
                        title={courseOfferings.length >= 2 ? 'Maximum 2 teachers per course' : 'Assign teacher'}
                      >
                        {courseOfferings.length >= 2 ? 'Max Reached' : '+ Assign'}
                      </motion.button>
                    </div>
                  </td>
                </tr>
                );
              })
              )}
            </tbody>
          </table>
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-gray-200 dark:border-[#3d4951] bg-gray-50/50 dark:bg-white/[0.02]">
          <p className="text-xs text-gray-400 dark:text-[#b1a7a6]/70">
            Showing {filteredCourses.length} of {courses.length} courses  •  {totalAssignments} total assignments
          </p>
        </div>
      </SpotlightCard>

      {/* Assign Teacher Modal */}
      <AnimatePresence>
        {assignCourse && (
          <AssignTeacherModal
            course={assignCourse}
            allTeachers={teachers}
            existingAssignments={getAssignedTeacherIds(assignCourse.id)}
            onClose={() => setAssignCourse(null)}
            onAssign={handleAssign}
            assigning={assigning}
          />
        )}
      </AnimatePresence>

      {/* Remove Teacher Confirmation */}
      <AnimatePresence>
        {removeInfo && (
          <RemoveTeacherModal
            teacherName={removeInfo.teacherName}
            courseCode={removeInfo.courseCode}
            courseTitle={removeInfo.courseTitle}
            onClose={() => setRemoveInfo(null)}
            onConfirm={handleRemove}
            removing={removing}
          />
        )}
      </AnimatePresence>

      {/* Bulk Upload Modal */}
      <FileUploadModal
        show={showUpload}
        onClose={() => setShowUpload(false)}
        onImportComplete={fetchData}
        config={courseAllocationUploadConfig}
      />
    </div>
  );
}
