"use client";

import { StatCard } from '@/components/ui/Display';
import { BookOpen, Building2, CalendarClock, Users } from 'lucide-react';
import { DisplaySlot } from './types';

interface RoutineStatsProps {
  displaySlots: DisplaySlot[];
}

export default function RoutineStats({ displaySlots }: RoutineStatsProps) {
  const uniqueCourses = new Set(displaySlots.map((s) => s.course_code)).size;
  const uniqueRooms = new Set(displaySlots.map((s) => s.room_number)).size;
  const uniqueTeachers = new Set(displaySlots.flatMap((s) => s.teachers.map((t) => t.teacher_uid))).size;

  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      <StatCard label="Weekly slots" value={displaySlots.length} icon={CalendarClock} tone="brand" />
      <StatCard label="Courses" value={uniqueCourses} icon={BookOpen} tone="info" />
      <StatCard label="Rooms used" value={uniqueRooms} icon={Building2} tone="accent" />
      <StatCard label="Teachers" value={uniqueTeachers} icon={Users} tone="neutral" />
    </div>
  );
}
