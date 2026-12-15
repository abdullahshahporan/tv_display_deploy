-- Fresh, empty plain PostgreSQL database only. Run once as postgres.
-- Local PostgreSQL roles for the existing PostgREST API client.
-- These roles and JWTs are generated and used only on this PC.
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create role authenticator nologin noinherit;
grant anon, authenticated, service_role to authenticator;

create schema auth;
create function auth.uid() returns uuid language sql stable as $$
  select coalesce(
    nullif(current_setting('request.jwt.claim.sub', true), ''),
    nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
  )::uuid
$$;

grant usage on schema public to anon, authenticated, service_role;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;

-- Academic schema and policies for a fresh PostgreSQL database. Create API roles first.
-- Generated from the checked academic migrations; includes TV content tables and policies.
-- Included by plain-postgres.sql for the local Docker deployment.

-- BEGIN supabase/migrations/20260101000000_baseline.sql

-- Fresh-install baseline normalized from database_schema.sql.
-- Foreign keys are added after all referenced tables exist.
CREATE TABLE IF NOT EXISTS public.profiles (

  user_id uuid NOT NULL DEFAULT gen_random_uuid(),
  role text NOT NULL,
  email text NOT NULL UNIQUE CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'::text),
  password_hash text NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  last_login timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT profiles_pkey PRIMARY KEY (user_id)
);
CREATE TABLE IF NOT EXISTS public.admins (

  user_id uuid NOT NULL,
  admin_uid text NOT NULL DEFAULT ('A-'::text || substr(replace((gen_random_uuid())::text, '-'::text, ''::text), 1, 10)) UNIQUE,
  full_name text NOT NULL,
  phone text,
  permissions jsonb DEFAULT '{"all": true}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT admins_pkey PRIMARY KEY (user_id)
);
CREATE TABLE IF NOT EXISTS public.teachers (

  user_id uuid NOT NULL,
  teacher_uid text NOT NULL DEFAULT ('T-'::text || substr(replace((gen_random_uuid())::text, '-'::text, ''::text), 1, 10)) UNIQUE,
  full_name text NOT NULL,
  phone text NOT NULL,
  designation text NOT NULL DEFAULT 'LECTURER'::text,
  department text DEFAULT 'CSE'::text,
  office_room text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  room_no smallint,
  date_of_join date,
  is_on_leave boolean NOT NULL DEFAULT false,
  leave_reason text,
  is_head boolean NOT NULL DEFAULT false,
  CONSTRAINT teachers_pkey PRIMARY KEY (user_id)
);
CREATE TABLE IF NOT EXISTS public.students (

  user_id uuid NOT NULL,
  roll_no text NOT NULL UNIQUE,
  full_name text NOT NULL,
  phone text NOT NULL,
  term text NOT NULL CHECK (term ~ '^[1-4]-[1-2]$'::text),
  session text NOT NULL,
  batch text,
  section text,
  cgpa numeric DEFAULT 0.00 CHECK (cgpa >= 0::numeric AND cgpa <= 4.00),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  is_cr boolean DEFAULT false,
  CONSTRAINT students_pkey PRIMARY KEY (user_id)
);
CREATE TABLE IF NOT EXISTS public.rooms (

  room_number text NOT NULL,
  building_name text,
  capacity integer CHECK (capacity > 0),
  room_type text,
  facilities text[],
  is_active boolean NOT NULL DEFAULT true,
  plus_code text,
  floor_number text,
  latitude double precision,
  longitude double precision,
  CONSTRAINT rooms_pkey PRIMARY KEY (room_number)
);
CREATE TABLE IF NOT EXISTS public.courses (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code = upper(code)),
  title text NOT NULL,
  credit numeric NOT NULL CHECK (credit > 0::numeric),
  course_type text DEFAULT 'Theory'::text,
  description text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT courses_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.curriculum (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  term text NOT NULL CHECK (term ~ '^[1-4]-[1-2]$'::text),
  course_id uuid NOT NULL,
  syllabus_year text DEFAULT '2024'::text,
  is_elective boolean DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  elective_group text CHECK (elective_group IS NULL OR (elective_group = ANY (ARRAY['OPTIONAL_I'::text, 'OPTIONAL_II'::text, 'OPTIONAL_III'::text]))),
  CONSTRAINT curriculum_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.course_offerings (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  course_id uuid NOT NULL,
  teacher_user_id uuid,
  external_teacher_name text,
  term text NOT NULL CHECK (term ~ '^[1-4]-[1-2]$'::text),
  session text NOT NULL,
  batch text,
  academic_year text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  section text,
  CONSTRAINT course_offerings_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.enrollments (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  offering_id uuid NOT NULL,
  student_user_id uuid NOT NULL,
  enrollment_status text DEFAULT 'ENROLLED'::text,
  enrolled_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT enrollments_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.routine_slots (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  offering_id uuid NOT NULL,
  room_number text,
  day_of_week integer NOT NULL CHECK (day_of_week >= 0 AND day_of_week <= 6),
  start_time time without time zone NOT NULL,
  end_time time without time zone NOT NULL,
  rrule text,
  class_label text,
  slot_kind text NOT NULL DEFAULT 'class' CHECK (slot_kind IN ('class', 'supervisor')),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  section text,
  valid_from date,
  valid_until date,
  CONSTRAINT routine_slots_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.class_sessions (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  offering_id uuid NOT NULL,
  room_number text,
  starts_at timestamp with time zone NOT NULL,
  ends_at timestamp with time zone NOT NULL,
  topic text,
  notes text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT class_sessions_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.attendance_records (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL,
  enrollment_id uuid NOT NULL,
  status text NOT NULL,
  marked_by_teacher_user_id uuid,
  remarks text,
  marked_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT attendance_records_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.exams (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  offering_id uuid NOT NULL,
  name text NOT NULL,
  exam_type text NOT NULL,
  max_marks numeric NOT NULL CHECK (max_marks > 0::numeric),
  exam_date date,
  exam_time time without time zone,
  duration_minutes integer,
  room_numbers text[],
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  syllabus text,
  section text,
  created_by_student_user_id uuid,
  CONSTRAINT exams_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.exam_scores (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  exam_id uuid NOT NULL,
  enrollment_id uuid NOT NULL,
  obtained_marks numeric NOT NULL CHECK (obtained_marks >= 0::numeric),
  remarks text,
  published_at timestamp with time zone,
  CONSTRAINT exam_scores_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.notices (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text,
  author_user_id uuid,
  target_term text,
  target_session text,
  target_batch text,
  priority text DEFAULT 'NORMAL'::text,
  is_published boolean NOT NULL DEFAULT true,
  published_at timestamp with time zone,
  expires_at timestamp with time zone,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT notices_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.term_upgrade_requests (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  student_user_id uuid NOT NULL,
  current_term text NOT NULL CHECK (current_term ~ '^[1-4]-[1-2]$'::text),
  requested_term text NOT NULL CHECK (requested_term ~ '^[1-4]-[1-2]$'::text),
  status text NOT NULL DEFAULT 'pending'::text CHECK (status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])),
  reason text,
  admin_user_id uuid,
  admin_remarks text,
  requested_at timestamp with time zone DEFAULT now(),
  reviewed_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT term_upgrade_requests_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.room_booking_requests (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  teacher_user_id uuid NOT NULL,
  offering_id uuid NOT NULL,
  room_number text NOT NULL,
  day_of_week integer NOT NULL CHECK (day_of_week >= 0 AND day_of_week <= 6),
  start_period text NOT NULL,
  end_period text NOT NULL,
  start_time time without time zone NOT NULL,
  end_time time without time zone NOT NULL,
  section text,
  purpose text,
  status text NOT NULL DEFAULT 'pending'::text CHECK (status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])),
  requested_at timestamp with time zone DEFAULT now(),
  created_at timestamp with time zone DEFAULT now(),
  booking_date date NOT NULL,
  CONSTRAINT room_booking_requests_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.attendance (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  course_code text NOT NULL,
  student_roll text NOT NULL,
  date date NOT NULL,
  status text NOT NULL CHECK (status = ANY (ARRAY['present'::text, 'absent'::text, 'late'::text])),
  section_or_group text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT attendance_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.geo_attendance_rooms (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  offering_id uuid NOT NULL,
  session_id uuid,
  teacher_user_id uuid NOT NULL,
  room_number text,
  date date NOT NULL DEFAULT CURRENT_DATE,
  start_time timestamp with time zone NOT NULL,
  end_time timestamp with time zone NOT NULL,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  section text,
  range_meters integer NOT NULL DEFAULT 30 CHECK (range_meters >= 1 AND range_meters <= 500),
  duration_minutes integer NOT NULL DEFAULT 50 CHECK (duration_minutes >= 1 AND duration_minutes <= 600),
  absence_grace_minutes integer NOT NULL DEFAULT 5,
  course_code text,
  target_term text,
  CONSTRAINT geo_attendance_rooms_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.geo_attendance_logs (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  geo_room_id uuid NOT NULL,
  student_user_id uuid NOT NULL,
  latitude double precision NOT NULL,
  longitude double precision NOT NULL,
  distance_meters double precision NOT NULL,
  status text NOT NULL DEFAULT 'PRESENT'::text CHECK (status = ANY (ARRAY['PRESENT'::text, 'LATE'::text])),
  submitted_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT geo_attendance_logs_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.cr_room_requests (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  student_user_id uuid NOT NULL,
  course_code text NOT NULL,
  teacher_user_id uuid NOT NULL,
  room_number text,
  day_of_week integer NOT NULL CHECK (day_of_week >= 0 AND day_of_week <= 6),
  start_time time without time zone NOT NULL,
  end_time time without time zone NOT NULL,
  term text NOT NULL,
  session text NOT NULL,
  section text,
  reason text,
  status text NOT NULL DEFAULT 'pending'::text CHECK (status = ANY (ARRAY['pending'::text, 'approved'::text, 'rejected'::text])),
  admin_remarks text,
  admin_user_id uuid,
  reviewed_at timestamp with time zone,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  request_date date NOT NULL,
  CONSTRAINT cr_room_requests_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.optional_course_assignments (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  student_user_id uuid NOT NULL,
  offering_id uuid NOT NULL,
  assigned_by uuid,
  assigned_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT optional_course_assignments_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.notifications (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  type text NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  icon text,
  target_type text NOT NULL DEFAULT 'USER'::text,
  target_value text,
  target_year_term text,
  created_by uuid,
  created_by_role text,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  expires_at timestamp with time zone,
  CONSTRAINT notifications_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.notification_reads (

  notification_id uuid NOT NULL,
  user_id uuid NOT NULL,
  read_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT notification_reads_pkey PRIMARY KEY (notification_id, user_id)
);
CREATE TABLE IF NOT EXISTS public.device_push_tokens (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  platform text NOT NULL CHECK (platform = ANY (ARRAY['android'::text, 'ios'::text, 'web'::text])),
  provider text NOT NULL DEFAULT 'fcm'::text,
  token text NOT NULL,
  app_version text,
  device_info jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_active boolean NOT NULL DEFAULT true,
  last_seen_at timestamp with time zone NOT NULL DEFAULT now(),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT device_push_tokens_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.notification_push_outbox (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  notification_id uuid NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'pending'::text CHECK (status = ANY (ARRAY['pending'::text, 'processing'::text, 'sent'::text, 'failed'::text])),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamp with time zone NOT NULL DEFAULT now(),
  last_error text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT notification_push_outbox_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.cms_tv_announcements (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  title text NOT NULL,
  content text NOT NULL DEFAULT ''::text,
  type text NOT NULL DEFAULT 'notice'::text CHECK (type = ANY (ARRAY['notice'::text, 'class-test'::text, 'assignment'::text, 'lab-test'::text, 'quiz'::text, 'event'::text, 'other'::text])),
  course_code text,
  priority text NOT NULL DEFAULT 'medium'::text CHECK (priority = ANY (ARRAY['low'::text, 'medium'::text, 'high'::text])),
  scheduled_date date,
  is_active boolean NOT NULL DEFAULT true,
  created_by text NOT NULL DEFAULT 'Admin'::text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  target text NOT NULL DEFAULT 'all'::text,
  CONSTRAINT cms_tv_announcements_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.cms_tv_ticker (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  label text NOT NULL DEFAULT 'SPECIAL UPDATE'::text,
  text text NOT NULL,
  type text NOT NULL DEFAULT 'notice'::text CHECK (type = ANY (ARRAY['notice'::text, 'class-test'::text, 'assignment'::text, 'lab-test'::text, 'quiz'::text, 'event'::text, 'other'::text])),
  course_code text,
  announcement_id uuid,
  is_active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  target text NOT NULL DEFAULT 'all'::text,
  CONSTRAINT cms_tv_ticker_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.cms_tv_settings (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  key text NOT NULL UNIQUE,
  value text NOT NULL DEFAULT ''::text,
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT cms_tv_settings_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.cms_tv_events (

  media_fit text NOT NULL DEFAULT 'contain' CHECK (media_fit IN ('contain', 'cover', 'fill')),
  media_scale integer NOT NULL DEFAULT 100 CHECK (media_scale BETWEEN 50 AND 100),
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  title text NOT NULL,
  subtitle text,
  description text,
  image_url text,
  speaker_name text,
  speaker_image_url text,
  event_date date,
  event_time text,
  location text,
  badge_text text,
  is_active boolean NOT NULL DEFAULT true,
  display_order integer NOT NULL DEFAULT 0,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  target text NOT NULL DEFAULT 'all'::text,
  CONSTRAINT cms_tv_events_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.cms_tv_devices (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  label text,
  location text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT cms_tv_devices_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.staffs (

  user_id uuid NOT NULL,
  staff_uid text NOT NULL DEFAULT ('S-'::text || substr(replace((gen_random_uuid())::text, '-'::text, ''::text), 1, 10)) UNIQUE,
  full_name text NOT NULL,
  phone text,
  designation text NOT NULL DEFAULT 'Administrative Staff'::text,
  department text NOT NULL DEFAULT 'CSE'::text,
  is_admin boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT staffs_pkey PRIMARY KEY (user_id)
);
CREATE TABLE IF NOT EXISTS public.geo_attendance_codes (

  room_id uuid NOT NULL,
  code text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT geo_attendance_codes_pkey PRIMARY KEY (room_id)
);
CREATE TABLE IF NOT EXISTS public.admin_direct_bookings (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  room_number text NOT NULL,
  booking_date date NOT NULL,
  day_of_week integer NOT NULL CHECK (day_of_week >= 0 AND day_of_week <= 6),
  start_time time without time zone NOT NULL,
  end_time time without time zone NOT NULL,
  booking_type text NOT NULL DEFAULT 'periodic'::text CHECK (booking_type = ANY (ARRAY['periodic'::text, 'continuous'::text])),
  label text NOT NULL DEFAULT 'Reserved'::text,
  booked_by_user_id uuid NOT NULL,
  status text NOT NULL DEFAULT 'approved'::text CHECK (status = ANY (ARRAY['approved'::text, 'cancelled'::text])),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT admin_direct_bookings_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.time_periods (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  period_no integer NOT NULL UNIQUE,
  start_time time without time zone NOT NULL,
  end_time time without time zone NOT NULL,
  is_break boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT time_periods_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.routine_generation_jobs (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  session text NOT NULL,
  year integer NOT NULL,
  term integer NOT NULL,
  section text NOT NULL,
  status text NOT NULL DEFAULT 'pending'::text CHECK (status = ANY (ARRAY['pending'::text, 'running'::text, 'completed'::text, 'failed'::text, 'cancelled'::text])),
  requested_by uuid,
  constraints jsonb NOT NULL DEFAULT '{}'::jsonb,
  message text,
  best_score numeric,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  completed_at timestamp with time zone,
  CONSTRAINT routine_generation_jobs_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.routine_drafts (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL,
  draft_name text NOT NULL,
  score numeric NOT NULL DEFAULT 0,
  hard_conflict_count integer NOT NULL DEFAULT 0,
  soft_warning_count integer NOT NULL DEFAULT 0,
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_selected boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT routine_drafts_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.routine_draft_slots (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  draft_id uuid NOT NULL,
  course_offering_id uuid,
  course_id uuid NOT NULL,
  teacher_user_id uuid NOT NULL,
  room_number text,
  day_of_week integer NOT NULL CHECK (day_of_week >= 0 AND day_of_week <= 6),
  start_period integer NOT NULL,
  end_period integer NOT NULL,
  start_time time without time zone,
  end_time time without time zone,
  year integer,
  term integer,
  section text,
  group_name text,
  course_type text,
  is_lab boolean NOT NULL DEFAULT false,
  is_combined boolean NOT NULL DEFAULT false,
  is_locked boolean NOT NULL DEFAULT false,
  conflict_status text NOT NULL DEFAULT 'valid'::text CHECK (conflict_status = ANY (ARRAY['valid'::text, 'warning'::text, 'conflict'::text])),
  conflict_reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT routine_draft_slots_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.teacher_availability (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  teacher_user_id uuid NOT NULL,
  day_of_week integer NOT NULL CHECK (day_of_week >= 0 AND day_of_week <= 6),
  start_period integer NOT NULL,
  end_period integer NOT NULL,
  availability_type text NOT NULL CHECK (availability_type = ANY (ARRAY['available'::text, 'unavailable'::text, 'preferred'::text, 'not_preferred'::text])),
  priority integer NOT NULL DEFAULT 1,
  note text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT teacher_availability_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.course_schedule_requirements (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  session text NOT NULL,
  year integer NOT NULL,
  term integer NOT NULL,
  section text,
  course_id uuid NOT NULL,
  course_offering_id uuid,
  course_type text,
  required_theory_slots integer NOT NULL DEFAULT 0,
  required_lab_slots integer NOT NULL DEFAULT 0,
  lab_duration_periods integer NOT NULL DEFAULT 3,
  theory_duration_periods integer NOT NULL DEFAULT 1,
  needs_combined_section boolean NOT NULL DEFAULT false,
  lab_groups text[] NOT NULL DEFAULT '{}'::text[],
  preferred_room_type text,
  preferred_room_numbers text[] NOT NULL DEFAULT '{}'::text[],
  priority integer NOT NULL DEFAULT 1,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT course_schedule_requirements_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.routine_constraints (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  constraint_key text NOT NULL UNIQUE,
  constraint_type text NOT NULL CHECK (constraint_type = ANY (ARRAY['hard'::text, 'soft'::text])),
  weight integer NOT NULL DEFAULT 1,
  is_active boolean NOT NULL DEFAULT true,
  description text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT routine_constraints_pkey PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS public.routine_versions (

  id uuid NOT NULL DEFAULT gen_random_uuid(),
  session text NOT NULL,
  year integer NOT NULL,
  term integer NOT NULL,
  section text NOT NULL,
  source_draft_id uuid,
  published_by uuid,
  published_at timestamp with time zone NOT NULL DEFAULT now(),
  change_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT routine_versions_pkey PRIMARY KEY (id)
);
ALTER TABLE public.admins ADD CONSTRAINT admins_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(user_id);
ALTER TABLE public.teachers ADD CONSTRAINT teachers_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(user_id);
ALTER TABLE public.students ADD CONSTRAINT students_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(user_id);
ALTER TABLE public.curriculum ADD CONSTRAINT curriculum_course_id_fkey FOREIGN KEY (course_id) REFERENCES public.courses(id);
ALTER TABLE public.course_offerings ADD CONSTRAINT course_offerings_course_id_fkey FOREIGN KEY (course_id) REFERENCES public.courses(id);
ALTER TABLE public.course_offerings ADD CONSTRAINT course_offerings_teacher_user_id_fkey FOREIGN KEY (teacher_user_id) REFERENCES public.teachers(user_id);
ALTER TABLE public.enrollments ADD CONSTRAINT enrollments_offering_id_fkey FOREIGN KEY (offering_id) REFERENCES public.course_offerings(id);
ALTER TABLE public.enrollments ADD CONSTRAINT enrollments_student_user_id_fkey FOREIGN KEY (student_user_id) REFERENCES public.students(user_id);
ALTER TABLE public.routine_slots ADD CONSTRAINT routine_slots_offering_id_fkey FOREIGN KEY (offering_id) REFERENCES public.course_offerings(id);
ALTER TABLE public.routine_slots ADD CONSTRAINT routine_slots_room_number_fkey FOREIGN KEY (room_number) REFERENCES public.rooms(room_number);
ALTER TABLE public.class_sessions ADD CONSTRAINT class_sessions_offering_id_fkey FOREIGN KEY (offering_id) REFERENCES public.course_offerings(id);
ALTER TABLE public.class_sessions ADD CONSTRAINT class_sessions_room_number_fkey FOREIGN KEY (room_number) REFERENCES public.rooms(room_number);
ALTER TABLE public.attendance_records ADD CONSTRAINT attendance_records_session_id_fkey FOREIGN KEY (session_id) REFERENCES public.class_sessions(id);
ALTER TABLE public.attendance_records ADD CONSTRAINT attendance_records_enrollment_id_fkey FOREIGN KEY (enrollment_id) REFERENCES public.enrollments(id);
ALTER TABLE public.attendance_records ADD CONSTRAINT attendance_records_marked_by_teacher_user_id_fkey FOREIGN KEY (marked_by_teacher_user_id) REFERENCES public.teachers(user_id);
ALTER TABLE public.exams ADD CONSTRAINT exams_offering_id_fkey FOREIGN KEY (offering_id) REFERENCES public.course_offerings(id);
ALTER TABLE public.exams ADD CONSTRAINT exams_created_by_student_user_id_fkey FOREIGN KEY (created_by_student_user_id) REFERENCES public.profiles(user_id);
ALTER TABLE public.exam_scores ADD CONSTRAINT exam_scores_exam_id_fkey FOREIGN KEY (exam_id) REFERENCES public.exams(id);
ALTER TABLE public.exam_scores ADD CONSTRAINT exam_scores_enrollment_id_fkey FOREIGN KEY (enrollment_id) REFERENCES public.enrollments(id);
ALTER TABLE public.notices ADD CONSTRAINT notices_author_user_id_fkey FOREIGN KEY (author_user_id) REFERENCES public.profiles(user_id);
ALTER TABLE public.term_upgrade_requests ADD CONSTRAINT term_upgrade_requests_student_user_id_fkey FOREIGN KEY (student_user_id) REFERENCES public.students(user_id);
ALTER TABLE public.term_upgrade_requests ADD CONSTRAINT term_upgrade_requests_admin_user_id_fkey FOREIGN KEY (admin_user_id) REFERENCES public.admins(user_id);
ALTER TABLE public.room_booking_requests ADD CONSTRAINT rbr_teacher_fkey FOREIGN KEY (teacher_user_id) REFERENCES public.teachers(user_id);
ALTER TABLE public.room_booking_requests ADD CONSTRAINT rbr_offering_fkey FOREIGN KEY (offering_id) REFERENCES public.course_offerings(id);
ALTER TABLE public.room_booking_requests ADD CONSTRAINT rbr_room_fkey FOREIGN KEY (room_number) REFERENCES public.rooms(room_number);
ALTER TABLE public.geo_attendance_rooms ADD CONSTRAINT geo_attendance_rooms_session_fkey FOREIGN KEY (session_id) REFERENCES public.class_sessions(id);
ALTER TABLE public.geo_attendance_rooms ADD CONSTRAINT geo_attendance_rooms_teacher_fkey FOREIGN KEY (teacher_user_id) REFERENCES public.teachers(user_id);
ALTER TABLE public.geo_attendance_rooms ADD CONSTRAINT geo_attendance_rooms_offering_fkey FOREIGN KEY (offering_id) REFERENCES public.course_offerings(id);
ALTER TABLE public.geo_attendance_logs ADD CONSTRAINT geo_attendance_logs_room_fkey FOREIGN KEY (geo_room_id) REFERENCES public.geo_attendance_rooms(id);
ALTER TABLE public.geo_attendance_logs ADD CONSTRAINT geo_attendance_logs_student_fkey FOREIGN KEY (student_user_id) REFERENCES public.students(user_id);
ALTER TABLE public.cr_room_requests ADD CONSTRAINT cr_room_requests_student_user_id_fkey FOREIGN KEY (student_user_id) REFERENCES public.students(user_id);
ALTER TABLE public.cr_room_requests ADD CONSTRAINT cr_room_requests_teacher_user_id_fkey FOREIGN KEY (teacher_user_id) REFERENCES public.teachers(user_id);
ALTER TABLE public.cr_room_requests ADD CONSTRAINT cr_room_requests_room_number_fkey FOREIGN KEY (room_number) REFERENCES public.rooms(room_number);
ALTER TABLE public.cr_room_requests ADD CONSTRAINT cr_room_requests_admin_user_id_fkey FOREIGN KEY (admin_user_id) REFERENCES public.admins(user_id);
ALTER TABLE public.optional_course_assignments ADD CONSTRAINT oca_student_fkey FOREIGN KEY (student_user_id) REFERENCES public.students(user_id);
ALTER TABLE public.optional_course_assignments ADD CONSTRAINT oca_offering_fkey FOREIGN KEY (offering_id) REFERENCES public.course_offerings(id);
ALTER TABLE public.optional_course_assignments ADD CONSTRAINT oca_admin_fkey FOREIGN KEY (assigned_by) REFERENCES public.admins(user_id);
ALTER TABLE public.notifications ADD CONSTRAINT notifications_created_by_fkey FOREIGN KEY (created_by) REFERENCES public.profiles(user_id);
ALTER TABLE public.notification_reads ADD CONSTRAINT notification_reads_notification_id_fkey FOREIGN KEY (notification_id) REFERENCES public.notifications(id);
ALTER TABLE public.notification_reads ADD CONSTRAINT notification_reads_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(user_id);
ALTER TABLE public.device_push_tokens ADD CONSTRAINT device_push_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(user_id);
ALTER TABLE public.notification_push_outbox ADD CONSTRAINT notification_push_outbox_notification_id_fkey FOREIGN KEY (notification_id) REFERENCES public.notifications(id);
ALTER TABLE public.cms_tv_ticker ADD CONSTRAINT cms_tv_ticker_announcement_id_fkey FOREIGN KEY (announcement_id) REFERENCES public.cms_tv_announcements(id);
ALTER TABLE public.staffs ADD CONSTRAINT staffs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.profiles(user_id);
ALTER TABLE public.geo_attendance_codes ADD CONSTRAINT geo_attendance_codes_room_fkey FOREIGN KEY (room_id) REFERENCES public.geo_attendance_rooms(id);
ALTER TABLE public.admin_direct_bookings ADD CONSTRAINT admin_direct_bookings_room_fkey FOREIGN KEY (room_number) REFERENCES public.rooms(room_number);
ALTER TABLE public.admin_direct_bookings ADD CONSTRAINT admin_direct_bookings_user_fkey FOREIGN KEY (booked_by_user_id) REFERENCES public.profiles(user_id);
ALTER TABLE public.routine_generation_jobs ADD CONSTRAINT routine_generation_jobs_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES public.profiles(user_id);
ALTER TABLE public.routine_drafts ADD CONSTRAINT routine_drafts_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.routine_generation_jobs(id);
ALTER TABLE public.routine_draft_slots ADD CONSTRAINT routine_draft_slots_draft_id_fkey FOREIGN KEY (draft_id) REFERENCES public.routine_drafts(id);
ALTER TABLE public.routine_draft_slots ADD CONSTRAINT routine_draft_slots_course_offering_id_fkey FOREIGN KEY (course_offering_id) REFERENCES public.course_offerings(id);
ALTER TABLE public.routine_draft_slots ADD CONSTRAINT routine_draft_slots_course_id_fkey FOREIGN KEY (course_id) REFERENCES public.courses(id);
ALTER TABLE public.routine_draft_slots ADD CONSTRAINT routine_draft_slots_teacher_user_id_fkey FOREIGN KEY (teacher_user_id) REFERENCES public.teachers(user_id);
ALTER TABLE public.routine_draft_slots ADD CONSTRAINT routine_draft_slots_room_number_fkey FOREIGN KEY (room_number) REFERENCES public.rooms(room_number);
ALTER TABLE public.teacher_availability ADD CONSTRAINT teacher_availability_teacher_user_id_fkey FOREIGN KEY (teacher_user_id) REFERENCES public.teachers(user_id);
ALTER TABLE public.course_schedule_requirements ADD CONSTRAINT course_schedule_requirements_course_id_fkey FOREIGN KEY (course_id) REFERENCES public.courses(id);
ALTER TABLE public.course_schedule_requirements ADD CONSTRAINT course_schedule_requirements_course_offering_id_fkey FOREIGN KEY (course_offering_id) REFERENCES public.course_offerings(id);
ALTER TABLE public.routine_versions ADD CONSTRAINT routine_versions_published_by_fkey FOREIGN KEY (published_by) REFERENCES public.profiles(user_id);

-- END supabase/migrations/20260101000000_baseline.sql


-- BEGIN supabase/migrations/20260627000000_smart_routine_generator.sql

-- Migration: Smart Routine Generator
-- Create constraint-aware routine recommendation system tables and seed data

ALTER TABLE public.course_offerings ADD COLUMN IF NOT EXISTS section text;

-- 1. Time Periods Table
CREATE TABLE IF NOT EXISTS public.time_periods (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  period_no integer NOT NULL UNIQUE,
  start_time time without time zone NOT NULL,
  end_time time without time zone NOT NULL,
  is_break boolean NOT NULL DEFAULT false,
  sort_order integer NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT time_periods_pkey PRIMARY KEY (id)
);

-- Seed default periods 1 to 9 if empty
INSERT INTO public.time_periods (period_no, start_time, end_time, is_break, sort_order) VALUES
(1, '08:00:00', '08:50:00', false, 1),
(2, '08:50:00', '09:40:00', false, 2),
(3, '09:40:00', '10:30:00', false, 3),
(4, '10:40:00', '11:30:00', false, 4),
(5, '11:30:00', '12:20:00', false, 5),
(6, '12:20:00', '13:10:00', false, 6),
(7, '14:30:00', '15:20:00', false, 7),
(8, '15:20:00', '16:10:00', false, 8),
(9, '16:10:00', '17:00:00', false, 9)
ON CONFLICT (period_no) DO NOTHING;

-- 2. Routine Generation Jobs Table
CREATE TABLE IF NOT EXISTS public.routine_generation_jobs (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  session text NOT NULL,
  year integer NOT NULL,
  term integer NOT NULL,
  section text NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'failed', 'cancelled')),
  requested_by uuid,
  constraints jsonb NOT NULL DEFAULT '{}'::jsonb,
  message text,
  best_score numeric,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  completed_at timestamp with time zone,
  CONSTRAINT routine_generation_jobs_pkey PRIMARY KEY (id),
  CONSTRAINT routine_generation_jobs_requested_by_fkey FOREIGN KEY (requested_by) REFERENCES public.profiles(user_id) ON DELETE SET NULL
);

-- 3. Routine Drafts Table
CREATE TABLE IF NOT EXISTS public.routine_drafts (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  job_id uuid NOT NULL,
  draft_name text NOT NULL,
  score numeric NOT NULL DEFAULT 0,
  hard_conflict_count integer NOT NULL DEFAULT 0,
  soft_warning_count integer NOT NULL DEFAULT 0,
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  is_selected boolean NOT NULL DEFAULT false,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT routine_drafts_pkey PRIMARY KEY (id),
  CONSTRAINT routine_drafts_job_id_fkey FOREIGN KEY (job_id) REFERENCES public.routine_generation_jobs(id) ON DELETE CASCADE
);

-- 4. Routine Draft Slots Table
CREATE TABLE IF NOT EXISTS public.routine_draft_slots (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  draft_id uuid NOT NULL,
  course_offering_id uuid,
  course_id uuid NOT NULL,
  teacher_user_id uuid NOT NULL,
  room_number text,
  day_of_week integer NOT NULL CHECK (day_of_week >= 0 AND day_of_week <= 6),
  start_period integer NOT NULL,
  end_period integer NOT NULL,
  start_time time without time zone,
  end_time time without time zone,
  year integer,
  term integer,
  section text,
  group_name text,
  course_type text,
  is_lab boolean NOT NULL DEFAULT false,
  is_combined boolean NOT NULL DEFAULT false,
  is_locked boolean NOT NULL DEFAULT false,
  conflict_status text NOT NULL DEFAULT 'valid' CHECK (conflict_status IN ('valid', 'warning', 'conflict')),
  conflict_reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT routine_draft_slots_pkey PRIMARY KEY (id),
  CONSTRAINT routine_draft_slots_draft_id_fkey FOREIGN KEY (draft_id) REFERENCES public.routine_drafts(id) ON DELETE CASCADE,
  CONSTRAINT routine_draft_slots_course_offering_id_fkey FOREIGN KEY (course_offering_id) REFERENCES public.course_offerings(id) ON DELETE CASCADE,
  CONSTRAINT routine_draft_slots_course_id_fkey FOREIGN KEY (course_id) REFERENCES public.courses(id) ON DELETE CASCADE,
  CONSTRAINT routine_draft_slots_teacher_user_id_fkey FOREIGN KEY (teacher_user_id) REFERENCES public.teachers(user_id) ON DELETE CASCADE,
  CONSTRAINT routine_draft_slots_room_number_fkey FOREIGN KEY (room_number) REFERENCES public.rooms(room_number) ON DELETE CASCADE
);

-- 5. Teacher Availability Table
CREATE TABLE IF NOT EXISTS public.teacher_availability (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  teacher_user_id uuid NOT NULL,
  day_of_week integer NOT NULL CHECK (day_of_week >= 0 AND day_of_week <= 6),
  start_period integer NOT NULL,
  end_period integer NOT NULL,
  availability_type text NOT NULL CHECK (availability_type IN ('available', 'unavailable', 'preferred', 'not_preferred')),
  priority integer NOT NULL DEFAULT 1,
  note text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT teacher_availability_pkey PRIMARY KEY (id),
  CONSTRAINT teacher_availability_teacher_user_id_fkey FOREIGN KEY (teacher_user_id) REFERENCES public.teachers(user_id) ON DELETE CASCADE
);

-- 6. Course Schedule Requirements Table
CREATE TABLE IF NOT EXISTS public.course_schedule_requirements (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  session text NOT NULL,
  year integer NOT NULL,
  term integer NOT NULL,
  section text,
  course_id uuid NOT NULL,
  course_offering_id uuid,
  course_type text,
  required_theory_slots integer NOT NULL DEFAULT 0,
  required_lab_slots integer NOT NULL DEFAULT 0,
  lab_duration_periods integer NOT NULL DEFAULT 3,
  theory_duration_periods integer NOT NULL DEFAULT 1,
  needs_combined_section boolean NOT NULL DEFAULT false,
  lab_groups text[] NOT NULL DEFAULT '{}'::text[],
  preferred_room_type text,
  preferred_room_numbers text[] NOT NULL DEFAULT '{}'::text[],
  priority integer NOT NULL DEFAULT 1,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT course_schedule_requirements_pkey PRIMARY KEY (id),
  CONSTRAINT course_schedule_requirements_course_id_fkey FOREIGN KEY (course_id) REFERENCES public.courses(id) ON DELETE CASCADE,
  CONSTRAINT course_schedule_requirements_course_offering_id_fkey FOREIGN KEY (course_offering_id) REFERENCES public.course_offerings(id) ON DELETE CASCADE
);

-- 7. Routine Constraints Table
CREATE TABLE IF NOT EXISTS public.routine_constraints (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  constraint_key text NOT NULL UNIQUE,
  constraint_type text NOT NULL CHECK (constraint_type IN ('hard', 'soft')),
  weight integer NOT NULL DEFAULT 1,
  is_active boolean NOT NULL DEFAULT true,
  description text,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT routine_constraints_pkey PRIMARY KEY (id)
);

-- Seed default constraints
INSERT INTO public.routine_constraints (constraint_key, constraint_type, weight, is_active, description) VALUES
('teacher_overlap', 'hard', 1, true, 'Same teacher cannot be scheduled in multiple overlapping slots'),
('room_overlap', 'hard', 1, true, 'Same room cannot be scheduled in multiple overlapping slots'),
('section_overlap', 'hard', 1, true, 'Same section cannot have multiple overlapping slots'),
('group_overlap', 'hard', 1, true, 'Same lab group cannot have multiple overlapping slots'),
('locked_slots', 'hard', 1, true, 'Existing routine slots in other batches/sections are locked and occupied'),
('room_type_match', 'hard', 1, true, 'Theory courses must use classroom/seminar rooms, lab courses must use lab rooms'),
('teacher_unavailability', 'hard', 1, true, 'Respect teacher unavailability schedules'),
('break_lunch_violation', 'hard', 1, true, 'No class can be scheduled across break or lunch intervals'),
('student_gap', 'soft', 5, true, 'Minimize gap periods for students in a single day'),
('teacher_gap', 'soft', 3, true, 'Minimize gap periods for teachers in a single day'),
('day_balance', 'soft', 4, true, 'Balance total scheduled periods across the days of the week'),
('consecutive_periods', 'soft', 10, true, 'Avoid scheduling more than 3 consecutive periods for any section or teacher'),
('morning_theory', 'soft', 2, true, 'Prefer scheduling theory classes in morning periods (periods 1-3)'),
('room_preference', 'soft', 5, true, 'Prefer course coordinator selected rooms'),
('last_period', 'soft', 4, true, 'Avoid scheduling classes in the last period of the day (period 9)'),
('course_day_spread', 'soft', 8, true, 'Avoid scheduling theory and lab of the same course on the same day')
ON CONFLICT (constraint_key) DO NOTHING;

-- 8. Routine Versions Table
CREATE TABLE IF NOT EXISTS public.routine_versions (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  session text NOT NULL,
  year integer NOT NULL,
  term integer NOT NULL,
  section text NOT NULL,
  source_draft_id uuid,
  published_by uuid,
  published_at timestamp with time zone NOT NULL DEFAULT now(),
  change_summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT routine_versions_pkey PRIMARY KEY (id),
  CONSTRAINT routine_versions_published_by_fkey FOREIGN KEY (published_by) REFERENCES public.profiles(user_id) ON DELETE SET NULL
);

-- 9. Create Indexes
CREATE INDEX IF NOT EXISTS idx_routine_draft_slots_draft_id ON public.routine_draft_slots(draft_id);
CREATE INDEX IF NOT EXISTS idx_routine_draft_slots_time ON public.routine_draft_slots(day_of_week, start_period, end_period);
CREATE INDEX IF NOT EXISTS idx_routine_draft_slots_room ON public.routine_draft_slots(room_number);
CREATE INDEX IF NOT EXISTS idx_teacher_availability_lookup ON public.teacher_availability(teacher_user_id, day_of_week);
CREATE INDEX IF NOT EXISTS idx_course_schedule_reqs ON public.course_schedule_requirements(session, year, term, section);

-- 10. Enable Row Level Security (RLS) on new tables
ALTER TABLE public.time_periods ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routine_generation_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routine_drafts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routine_draft_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teacher_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.course_schedule_requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routine_constraints ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.routine_versions ENABLE ROW LEVEL SECURITY;

-- 11. Create policies to allow all operations via service role (admin/head operations are done in API routes)
CREATE POLICY "Service role full access on time_periods" ON public.time_periods USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access on routine_generation_jobs" ON public.routine_generation_jobs USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access on routine_drafts" ON public.routine_drafts USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access on routine_draft_slots" ON public.routine_draft_slots USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access on teacher_availability" ON public.teacher_availability USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access on course_schedule_requirements" ON public.course_schedule_requirements USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access on routine_constraints" ON public.routine_constraints USING (true) WITH CHECK (true);
CREATE POLICY "Service role full access on routine_versions" ON public.routine_versions USING (true) WITH CHECK (true);

-- END supabase/migrations/20260627000000_smart_routine_generator.sql


-- BEGIN supabase/migrations/20260725000000_tv_display_production_hardening.sql

-- Academic database indexes required by the canonical TV snapshot resolver.
CREATE INDEX IF NOT EXISTS idx_routine_slots_tv_schedule
  ON public.routine_slots (day_of_week, valid_from, valid_until, start_time);
CREATE INDEX IF NOT EXISTS idx_cr_room_requests_tv_date
  ON public.cr_room_requests (request_date, status)
  WHERE status = 'approved';
CREATE INDEX IF NOT EXISTS idx_room_booking_requests_tv_date
  ON public.room_booking_requests (booking_date, status)
  WHERE status = 'approved';
CREATE INDEX IF NOT EXISTS idx_admin_direct_bookings_tv_date
  ON public.admin_direct_bookings (booking_date, status)
  WHERE status = 'approved';

-- END supabase/migrations/20260725000000_tv_display_production_hardening.sql


-- BEGIN supabase/migrations/20260905000000_authenticated_boundary.sql

-- (begin removed: the installer applies this whole file in one transaction with psql -1)

alter table public.profiles add column if not exists session_version integer not null default 0;
create or replace function public.invalidate_profile_sessions() returns trigger
language plpgsql set search_path = public, pg_temp as $$
begin
  if new.password_hash is distinct from old.password_hash or new.role is distinct from old.role
     or new.is_active is distinct from old.is_active then
    new.session_version := old.session_version + 1;
  end if;
  return new;
end $$;
drop trigger if exists invalidate_profile_sessions on public.profiles;
create trigger invalidate_profile_sessions before update on public.profiles
for each row execute function public.invalidate_profile_sessions();

create table if not exists public.password_recovery_tokens (
  token_hash text primary key,
  user_id uuid not null references public.profiles(user_id) on delete cascade,
  expires_at timestamptz not null
);
create or replace function public.consume_password_recovery(p_email text, p_token_hash text, p_password_hash text)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare actor uuid;
begin
  select t.user_id into actor from password_recovery_tokens t join profiles p on p.user_id=t.user_id
    where t.token_hash=p_token_hash and t.expires_at>clock_timestamp() and p.email=p_email and p.is_active
    for update of t;
  if actor is null then return false; end if;
  delete from password_recovery_tokens where user_id=actor;
  update profiles set password_hash=p_password_hash where user_id=actor;
  return true;
end $$;
create or replace function public.revoke_user_sessions(p_user_id uuid) returns void
language sql security definer set search_path = public, pg_temp as $$
  update profiles set session_version=session_version+1 where user_id=p_user_id;
$$;

-- Replace legacy grants/policies completely. A name such as "service role"
-- does not restrict the role. Unknown tables remain denied until classified.
do $$ declare t record; p record; begin
  for p in select schemaname,tablename,policyname from pg_policies where schemaname='public' loop
    execute format('drop policy %I on %I.%I',p.policyname,p.schemaname,p.tablename);
  end loop;
  for t in select tablename from pg_tables where schemaname='public' loop
    execute format('alter table public.%I enable row level security',t.tablename);
    execute format('revoke all on public.%I from public, anon, authenticated',t.tablename);
    for p in select column_name from information_schema.columns where table_schema='public' and table_name=t.tablename loop
      execute format('revoke all (%I) on public.%I from public,anon,authenticated',p.column_name,t.tablename);
    end loop;
    execute format('grant all on public.%I to service_role',t.tablename);
  end loop;
end $$;
revoke all on all sequences in schema public from public, anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public;

create schema if not exists deptflow_private;
revoke all on schema deptflow_private from public;
grant usage on schema deptflow_private to authenticated;
create or replace function deptflow_private.is_admin() returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from profiles p left join admins a on a.user_id=p.user_id where p.user_id=auth.uid() and p.is_active and (p.role='HEAD' or (p.role='ADMIN' and (a.permissions is null or a.permissions->>'all'='true'))));
$$;
create or replace function deptflow_private.teaches(off uuid) returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from course_offerings where id=off and teacher_user_id=auth.uid() and is_active);
$$;
create or replace function deptflow_private.enrolled(off uuid) returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from enrollments where offering_id=off and student_user_id=auth.uid() and enrollment_status='ENROLLED');
$$;
create or replace function deptflow_private.sees_student(student uuid) returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
 select student=auth.uid() or deptflow_private.is_admin() or exists(
   select 1 from enrollments e join course_offerings o on o.id=e.offering_id
   where e.student_user_id=student and e.enrollment_status='ENROLLED' and o.teacher_user_id=auth.uid() and o.is_active);
$$;
create or replace function deptflow_private.sees_notification(n public.notifications) returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
 select (n.expires_at is null or n.expires_at>now()) and exists(select 1 from profiles p
 left join students s on s.user_id=p.user_id where p.user_id=auth.uid() and p.is_active and (
 n.target_type='ALL' or (n.target_type='USER' and n.target_value=p.user_id::text)
 or (n.target_type='ROLE' and n.target_value=p.role::text)
 or (n.target_type='YEAR_TERM' and n.target_value=s.term)
 or (n.target_type='SECTION' and n.target_value=s.section and n.target_year_term=s.term)
 or (n.target_type='COURSE' and exists(select 1 from course_offerings o join courses c on c.id=o.course_id
   where c.code=n.target_value and (deptflow_private.enrolled(o.id) or deptflow_private.teaches(o.id))))));
$$;
revoke execute on all functions in schema deptflow_private from public;
grant execute on all functions in schema deptflow_private to authenticated,service_role;

grant select(user_id,email,role,is_active,last_login,created_at,updated_at) on public.profiles to authenticated;
create policy profile_read on public.profiles for select to authenticated
using (deptflow_private.sees_student(user_id) or exists(select 1 from public.teachers t where t.user_id=profiles.user_id));
grant select on public.students to authenticated;
grant update(full_name,phone) on public.students to authenticated;
create policy student_read on public.students for select to authenticated using(deptflow_private.sees_student(user_id));
create policy student_update on public.students for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
grant select on public.teachers to authenticated;
grant update(full_name,phone,office_room) on public.teachers to authenticated;
create policy teacher_read on public.teachers for select to authenticated using(true);
create policy teacher_update on public.teachers for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());

-- Academic catalog is readable after authentication, writable only through admin APIs.
do $$ declare name text; begin
 foreach name in array array['courses','curriculum','course_offerings','rooms','routine_slots','admin_direct_bookings'] loop
   if to_regclass('public.'||name) is not null then
     execute format('grant select on public.%I to authenticated',name);
     execute format('create policy catalog_read on public.%I for select to authenticated using(true)',name);
   end if;
 end loop;
end $$;
grant select on public.enrollments,public.optional_course_assignments to authenticated;
create policy enrolment_read on public.enrollments for select to authenticated
using(student_user_id=auth.uid() or deptflow_private.teaches(offering_id) or deptflow_private.is_admin());
create policy optional_read on public.optional_course_assignments for select to authenticated
using(student_user_id=auth.uid() or deptflow_private.teaches(offering_id) or deptflow_private.is_admin());

grant select,insert,update,delete on public.class_sessions,public.geo_attendance_rooms to authenticated;
create policy session_read on public.class_sessions for select to authenticated
using(deptflow_private.enrolled(offering_id) or deptflow_private.teaches(offering_id) or deptflow_private.is_admin());
create policy session_write on public.class_sessions for all to authenticated
using(deptflow_private.teaches(offering_id)) with check(deptflow_private.teaches(offering_id));
create policy geo_room_read on public.geo_attendance_rooms for select to authenticated
using(deptflow_private.enrolled(offering_id) or deptflow_private.teaches(offering_id) or deptflow_private.is_admin());
create policy geo_room_write on public.geo_attendance_rooms for all to authenticated
using(teacher_user_id=auth.uid() and deptflow_private.teaches(offering_id))
with check(teacher_user_id=auth.uid() and deptflow_private.teaches(offering_id)
  and exists(select 1 from class_sessions s where s.id=session_id and s.offering_id=geo_attendance_rooms.offering_id));
grant select,insert,delete on public.geo_attendance_codes to authenticated;
create policy code_owner on public.geo_attendance_codes for all to authenticated
using(exists(select 1 from geo_attendance_rooms r where r.id=room_id and r.teacher_user_id=auth.uid()))
with check(exists(select 1 from geo_attendance_rooms r where r.id=room_id and r.teacher_user_id=auth.uid() and r.is_active and r.end_time>now()));
grant select on public.geo_attendance_logs to authenticated;
create policy geo_log_read on public.geo_attendance_logs for select to authenticated
using(student_user_id=auth.uid() or deptflow_private.is_admin() or exists(select 1 from geo_attendance_rooms r where r.id=geo_room_id and r.teacher_user_id=auth.uid()));

grant select,insert,update on public.attendance_records to authenticated;
create policy attendance_read on public.attendance_records for select to authenticated
using(exists(select 1 from enrollments e where e.id=enrollment_id and (e.student_user_id=auth.uid() or deptflow_private.teaches(e.offering_id))) or deptflow_private.is_admin());
create policy attendance_write on public.attendance_records for all to authenticated
using(exists(select 1 from enrollments e where e.id=enrollment_id and deptflow_private.teaches(e.offering_id)))
with check(marked_by_teacher_user_id=auth.uid() and exists(select 1 from enrollments e join class_sessions s on s.offering_id=e.offering_id
  where e.id=enrollment_id and s.id=session_id and e.enrollment_status='ENROLLED' and deptflow_private.teaches(e.offering_id)));
grant select on public.attendance to authenticated;
create policy flat_attendance_read on public.attendance for select to authenticated using(
 exists(select 1 from students s where s.roll_no=student_roll and deptflow_private.sees_student(s.user_id)));

grant select,insert,update,delete on public.exams to authenticated;
create policy exam_read on public.exams for select to authenticated using(deptflow_private.enrolled(offering_id) or deptflow_private.teaches(offering_id) or deptflow_private.is_admin());
create policy exam_teacher on public.exams for all to authenticated using(deptflow_private.teaches(offering_id)) with check(deptflow_private.teaches(offering_id));
grant select,insert,update on public.exam_scores to authenticated;
create policy score_read on public.exam_scores for select to authenticated using(
 exists(select 1 from enrollments e where e.id=enrollment_id and ((e.student_user_id=auth.uid() and published_at is not null) or deptflow_private.teaches(e.offering_id))) or deptflow_private.is_admin());
create policy score_teacher on public.exam_scores for all to authenticated using(
 exists(select 1 from exams x where x.id=exam_id and deptflow_private.teaches(x.offering_id))) with check(
 exists(select 1 from exams x join enrollments e on e.offering_id=x.offering_id where x.id=exam_id and e.id=enrollment_id
 and deptflow_private.teaches(x.offering_id) and obtained_marks<=x.max_marks));

grant select on public.notifications to authenticated;
create policy inbox_read on public.notifications for select to authenticated using(deptflow_private.sees_notification(notifications));
grant select,insert,update,delete on public.notification_reads,public.device_push_tokens to authenticated;
create policy reads_owner on public.notification_reads for all to authenticated using(user_id=auth.uid())
with check(user_id=auth.uid() and exists(select 1 from notifications n where n.id=notification_id));
create policy tokens_owner on public.device_push_tokens for all to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
grant select on public.room_booking_requests,public.cr_room_requests,public.term_upgrade_requests to authenticated;
create policy booking_read on public.room_booking_requests for select to authenticated using(teacher_user_id=auth.uid() or status='approved' or deptflow_private.is_admin());
create policy cr_read on public.cr_room_requests for select to authenticated using(student_user_id=auth.uid() or teacher_user_id=auth.uid() or deptflow_private.is_admin());
create policy upgrade_read on public.term_upgrade_requests for select to authenticated using(student_user_id=auth.uid() or deptflow_private.is_admin());

-- Only deliberately public content retains anonymous SELECT. No anonymous writes.
do $$ declare t record; predicate text; begin
 for t in select tablename from pg_tables where schemaname='public' and (tablename like 'cms_%' or tablename='notices')
 and tablename not in ('cms_tv_devices') loop
   predicate := case when exists(select 1 from information_schema.columns where table_schema='public' and table_name=t.tablename and column_name='is_active') then 'is_active=true' else 'true' end;
   execute format('grant select on public.%I to anon,authenticated',t.tablename);
   execute format('create policy public_content on public.%I for select to anon,authenticated using(%s)',t.tablename,predicate);
   execute format('grant insert,update,delete on public.%I to authenticated',t.tablename);
   execute format('create policy cms_admin on public.%I for all to authenticated using(deptflow_private.is_admin()) with check(deptflow_private.is_admin())',t.tablename);
 end loop;
end $$;
-- (commit removed: the installer applies this whole file in one transaction with psql -1)

-- END supabase/migrations/20260905000000_authenticated_boundary.sql


-- BEGIN supabase/migrations/20260905001000_atomic_geo_attendance.sql

-- (begin removed: the installer applies this whole file in one transaction with psql -1)
create unique index if not exists geo_attendance_once on public.geo_attendance_logs(geo_room_id,student_user_id);
create unique index if not exists attendance_record_once on public.attendance_records(session_id,enrollment_id);
create or replace function public.submit_geo_attendance(p_student uuid,p_room uuid,p_lat double precision,p_lon double precision,p_code text default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare r geo_attendance_rooms%rowtype; location rooms%rowtype; e enrollments%rowtype;
 distance double precision; required_code text; actor_roll text; course_code_value text;
begin
 if p_lat is null or p_lon is null or not (p_lat between -90 and 90) or not (p_lon between -180 and 180) then
   raise exception 'Invalid coordinates' using errcode='22023';
 end if;
 select * into r from geo_attendance_rooms where id=p_room for update;
 if not found or not r.is_active or clock_timestamp()<r.start_time or clock_timestamp()>=r.end_time then
   raise exception 'Attendance session is not open' using errcode='22023';
 end if;
 select * into e from enrollments where offering_id=r.offering_id and student_user_id=p_student and enrollment_status='ENROLLED' for share;
 if not found then raise exception 'Active enrolment required' using errcode='42501'; end if;
 if r.session_id is null or not exists(select 1 from class_sessions where id=r.session_id and offering_id=r.offering_id) then
   raise exception 'Attendance session is not configured' using errcode='22023';
 end if;
 select code into required_code from geo_attendance_codes where room_id=r.id;
 if required_code is not null and required_code is distinct from trim(p_code) then
   raise exception 'Incorrect verification code' using errcode='42501';
 end if;
 select * into location from rooms where room_number=r.room_number and is_active;
 if not found or location.latitude is null or location.longitude is null then
   raise exception 'Room coordinates are not configured' using errcode='22023';
 end if;
 distance := 6371000 * 2 * asin(sqrt(least(1,greatest(0,power(sin(radians(p_lat-location.latitude)/2),2)
   +cos(radians(p_lat))*cos(radians(location.latitude))*power(sin(radians(p_lon-location.longitude)/2),2)))));
 if distance>r.range_meters then raise exception 'Outside attendance radius' using errcode='42501'; end if;
 insert into geo_attendance_logs(geo_room_id,student_user_id,latitude,longitude,distance_meters,status)
 values(r.id,p_student,p_lat,p_lon,round(distance),'PRESENT');
 insert into attendance_records(session_id,enrollment_id,status,marked_by_teacher_user_id,remarks)
 values(r.session_id,e.id,'PRESENT',r.teacher_user_id,'Geo-attendance')
 on conflict(session_id,enrollment_id) do update set status='PRESENT',remarks='Geo-attendance';
 select roll_no into actor_roll from students where user_id=p_student;
 select c.code into course_code_value from course_offerings o join courses c on c.id=o.course_id where o.id=r.offering_id;
 delete from attendance where student_roll=actor_roll and course_code=course_code_value and date=r.date;
 insert into attendance(course_code,student_roll,date,status,section_or_group)
 values(course_code_value,actor_roll,r.date,'present',r.section);
 return jsonb_build_object('success',true,'distance',round(distance),'message','Attendance recorded successfully');
end $$;
revoke all on function public.submit_geo_attendance(uuid,uuid,double precision,double precision,text) from public,anon,authenticated;
grant execute on function public.submit_geo_attendance(uuid,uuid,double precision,double precision,text) to service_role;
-- (commit removed: the installer applies this whole file in one transaction with psql -1)

-- END supabase/migrations/20260905001000_atomic_geo_attendance.sql


-- BEGIN supabase/migrations/20260905002000_booking_and_client_policies.sql

-- (begin removed: the installer applies this whole file in one transaction with psql -1)
-- Pending requests are submitted through authenticated server APIs. Approval is
-- serialized on the physical room, including competing request types.
create or replace function public.check_approved_booking() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare booking_day date; old_id uuid;
begin
 if new.status<>'approved' then return new; end if;
 booking_day := case when tg_table_name='cr_room_requests' then (to_jsonb(new)->>'request_date')::date else (to_jsonb(new)->>'booking_date')::date end;
 if booking_day is null or new.start_time>=new.end_time then raise exception 'Invalid booking interval' using errcode='22023'; end if;
 perform 1 from rooms where room_number=new.room_number and is_active for update;
 if not found then raise exception 'Room unavailable' using errcode='22023'; end if;
 if exists(select 1 from routine_slots s where s.room_number=new.room_number and s.day_of_week=extract(dow from booking_day)
   and (s.valid_from is null or s.valid_from<=booking_day) and (s.valid_until is null or s.valid_until>=booking_day)
   and s.start_time<new.end_time and s.end_time>new.start_time)
 or exists(select 1 from cr_room_requests b where b.room_number=new.room_number and b.status='approved'
   and b.request_date=booking_day and b.start_time<new.end_time and b.end_time>new.start_time
   and (tg_table_name<>'cr_room_requests' or b.id<>new.id))
 or exists(select 1 from room_booking_requests b where b.room_number=new.room_number and b.status='approved'
   and b.booking_date=booking_day and b.start_time<new.end_time and b.end_time>new.start_time
   and (tg_table_name<>'room_booking_requests' or b.id<>new.id))
 or exists(select 1 from admin_direct_bookings b where b.room_number=new.room_number and b.status='approved'
   and b.booking_date=booking_day and b.start_time<new.end_time and b.end_time>new.start_time
   and (tg_table_name<>'admin_direct_bookings' or b.id<>new.id)) then
   raise exception 'Room is already booked' using errcode='23P01';
 end if;
 return new;
end $$;
do $$ declare name text; begin
 foreach name in array array['cr_room_requests','room_booking_requests','admin_direct_bookings'] loop
 execute format('create trigger booking_conflict_guard before insert or update on public.%I for each row execute function public.check_approved_booking()',name);
 end loop;
end $$;
revoke all on function public.check_approved_booking() from public,anon,authenticated;

-- CRs can manage only exams they created in their enrolled cohort.
create or replace function deptflow_private.cr_for(off uuid) returns boolean
language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from students s join course_offerings o on o.term=s.term and o.section=s.section
 where s.user_id=auth.uid() and s.is_cr and o.id=off and deptflow_private.enrolled(off));
$$;
revoke all on function deptflow_private.cr_for(uuid) from public;
grant execute on function deptflow_private.cr_for(uuid) to authenticated,service_role;
create policy exam_cr on public.exams for all to authenticated
using(created_by_student_user_id=auth.uid() and deptflow_private.cr_for(offering_id))
with check(created_by_student_user_id=auth.uid() and deptflow_private.cr_for(offering_id));

grant insert,update on public.attendance to authenticated;
create policy flat_attendance_teacher on public.attendance for all to authenticated
using(exists(select 1 from courses c join course_offerings o on o.course_id=c.id
 join enrollments e on e.offering_id=o.id join students s on s.user_id=e.student_user_id
 where c.code=course_code and s.roll_no=student_roll and e.enrollment_status='ENROLLED' and deptflow_private.teaches(o.id)))
with check(exists(select 1 from courses c join course_offerings o on o.course_id=c.id
 join enrollments e on e.offering_id=o.id join students s on s.user_id=e.student_user_id
 where c.code=course_code and s.roll_no=student_roll and e.enrollment_status='ENROLLED' and deptflow_private.teaches(o.id)));
grant update(status) on public.geo_attendance_logs to authenticated;
create policy geo_log_teacher_update on public.geo_attendance_logs for update to authenticated
using(exists(select 1 from geo_attendance_rooms r where r.id=geo_room_id and r.teacher_user_id=auth.uid()))
with check(exists(select 1 from geo_attendance_rooms r where r.id=geo_room_id and r.teacher_user_id=auth.uid()));

-- Published, untargeted notices are public; private audiences are not.
drop policy if exists public_content on public.notices;
create policy public_notice on public.notices for select to anon,authenticated
using(is_published and (expires_at is null or expires_at>now()) and target_term is null and target_session is null and target_batch is null);
create policy cohort_notice on public.notices for select to authenticated
using(is_published and (expires_at is null or expires_at>now()) and exists(select 1 from students s where s.user_id=auth.uid()
 and (target_term is null or target_term=s.term) and (target_session is null or target_session=s.session) and (target_batch is null or target_batch=s.batch)));
-- (commit removed: the installer applies this whole file in one transaction with psql -1)

-- END supabase/migrations/20260905002000_booking_and_client_policies.sql


-- BEGIN supabase/migrations/20260905003000_inbox_and_legacy_marks.sql

-- (begin removed: the installer applies this whole file in one transaction with psql -1)
-- Keep legacy CSV marks available without allowing one offering to overwrite another.
create table if not exists public.exam_marks (
  id uuid primary key default gen_random_uuid(),
  offering_id uuid not null references public.course_offerings(id),
  course_code text not null,
  student_roll text not null references public.students(roll_no),
  exam_type text not null,
  marks numeric not null check(marks>=0),
  total_marks numeric not null check(total_marks>0 and marks<=total_marks),
  created_at timestamptz not null default now(),
  unique(offering_id,student_roll,exam_type)
);
-- Existing installations may have the former unscoped table. Preserve old rows;
-- they are not exposed until an administrator supplies the correct offering.
alter table public.exam_marks add column if not exists offering_id uuid references public.course_offerings(id);
alter table public.exam_marks drop constraint if exists exam_marks_course_code_student_roll_exam_type_key;
create unique index if not exists exam_marks_offering_roll_type on public.exam_marks(offering_id,student_roll,exam_type);
alter table public.exam_marks enable row level security;
revoke all on public.exam_marks from public,anon,authenticated;
grant all on public.exam_marks to service_role;
grant select on public.exam_marks to authenticated;
create policy marks_read on public.exam_marks for select to authenticated using(
 deptflow_private.teaches(offering_id) or exists(select 1 from students s where s.user_id=auth.uid() and s.roll_no=student_roll and deptflow_private.enrolled(offering_id)));

create or replace function public.notification_unread_count() returns bigint
language sql stable security invoker set search_path=public,pg_temp as $$
 select count(*) from notifications n where not exists(select 1 from notification_reads r where r.notification_id=n.id and r.user_id=auth.uid());
$$;
create or replace function public.mark_all_notifications_read() returns void
language sql security invoker set search_path=public,pg_temp as $$
 insert into notification_reads(notification_id,user_id)
 select n.id,auth.uid() from notifications n
 on conflict(notification_id,user_id) do nothing;
$$;
revoke execute on function public.notification_unread_count(),public.mark_all_notifications_read() from public,anon;
grant execute on function public.notification_unread_count(),public.mark_all_notifications_read() to authenticated,service_role;

-- Legacy owner-executed views can bypass table RLS; expose them only after review.
do $$ declare v record; begin
 for v in select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('v','m') loop
   execute format('revoke all on public.%I from public,anon,authenticated',v.relname);
 end loop;
end $$;
-- (commit removed: the installer applies this whole file in one transaction with psql -1)

-- END supabase/migrations/20260905003000_inbox_and_legacy_marks.sql


-- BEGIN supabase/migrations/20260905004000_student_requests.sql

-- (begin removed: the installer applies this whole file in one transaction with psql -1)
-- Students request progression; only the existing administrative endpoint approves it.
grant insert(student_user_id,current_term,requested_term,reason) on public.term_upgrade_requests to authenticated;
create policy upgrade_request on public.term_upgrade_requests for insert to authenticated
with check(student_user_id=auth.uid() and status='pending' and admin_user_id is null and reviewed_at is null
 and exists(select 1 from students s where s.user_id=auth.uid() and s.term=current_term));
-- (commit removed: the installer applies this whole file in one transaction with psql -1)

-- END supabase/migrations/20260905004000_student_requests.sql


-- BEGIN supabase/migrations/20260905005000_manual_attendance.sql

-- (begin removed: the installer applies this whole file in one transaction with psql -1)
create or replace function public.record_teacher_attendance(p_teacher uuid,p_offering uuid,p_starts timestamptz,p_room text,p_entries jsonb)
returns uuid language plpgsql security definer set search_path=public,pg_temp as $$
declare sid uuid; entry record; enrollment uuid; course_code_value text; student_roll_value text;
begin
 perform 1 from course_offerings where id=p_offering and teacher_user_id=p_teacher and is_active for update;
 if not found then raise exception 'Offering is not assigned to this teacher' using errcode='42501'; end if;
 if p_starts is null or jsonb_typeof(p_entries)<>'object' or p_entries='{}'::jsonb then raise exception 'Attendance entries and start time are required'; end if;
 select c.code into course_code_value from courses c join course_offerings o on o.course_id=c.id where o.id=p_offering;
 for entry in select * from jsonb_each_text(p_entries) loop
  if entry.value not in ('PRESENT','ABSENT','LATE','EXCUSED') or not exists(select 1 from enrollments e where e.offering_id=p_offering and e.student_user_id=entry.key::uuid and e.enrollment_status='ENROLLED') then
   raise exception 'Attendance requires a valid status and active enrolment';
  end if;
 end loop;
 select id into sid from class_sessions where offering_id=p_offering and starts_at=p_starts limit 1;
 if sid is null then
  insert into class_sessions(offering_id,starts_at,ends_at,room_number) values(p_offering,p_starts,p_starts+interval '1 hour',nullif(p_room,'')) returning id into sid;
 end if;
 for entry in select * from jsonb_each_text(p_entries) loop
  select e.id,s.roll_no into enrollment,student_roll_value from enrollments e join students s on s.user_id=e.student_user_id where e.offering_id=p_offering and e.student_user_id=entry.key::uuid and e.enrollment_status='ENROLLED';
  insert into attendance_records(session_id,enrollment_id,status,marked_by_teacher_user_id)
    values(sid,enrollment,entry.value,p_teacher)
    on conflict(session_id,enrollment_id) do update set status=excluded.status,marked_by_teacher_user_id=excluded.marked_by_teacher_user_id;
  delete from attendance where course_code=course_code_value and student_roll=student_roll_value and date=(p_starts at time zone 'Asia/Dhaka')::date;
  insert into attendance(course_code,student_roll,date,status) values(course_code_value,student_roll_value,(p_starts at time zone 'Asia/Dhaka')::date,case when entry.value='ABSENT' then 'absent' else 'present' end);
 end loop;
 return sid;
end $$;
revoke all on function public.record_teacher_attendance(uuid,uuid,timestamptz,text,jsonb) from public,anon,authenticated;
grant execute on function public.record_teacher_attendance(uuid,uuid,timestamptz,text,jsonb) to service_role;

-- Notification persistence always creates its delivery record in the same transaction.
create or replace function public.enqueue_notification_delivery() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 insert into notification_push_outbox(notification_id,status) values(new.id,'pending') on conflict(notification_id) do nothing;
 return new;
end $$;
revoke all on function public.enqueue_notification_delivery() from public,anon,authenticated;
create trigger notification_delivery_outbox after insert on public.notifications for each row execute function public.enqueue_notification_delivery();
-- (commit removed: the installer applies this whole file in one transaction with psql -1)

-- END supabase/migrations/20260905005000_manual_attendance.sql


-- BEGIN supabase/migrations/20260905006000_solver_run_evidence.sql

-- (begin removed: the installer applies this whole file in one transaction with psql -1)
alter table public.routine_generation_jobs add column if not exists solver_input jsonb;
alter table public.routine_generation_jobs add column if not exists solver_metrics jsonb;
alter table public.routine_drafts add column if not exists total_penalty numeric;
alter table public.routine_drafts add column if not exists penalty_components jsonb;
-- (commit removed: the installer applies this whole file in one transaction with psql -1)

-- END supabase/migrations/20260905006000_solver_run_evidence.sql

-- TV device setting and lookup indexes required by both portal and player.
alter table public.cms_tv_devices
  add column if not exists show_room_schedule boolean not null default true;
create index if not exists idx_cms_tv_announcements_display
  on public.cms_tv_announcements (target, priority desc, created_at desc)
  where is_active = true;
create index if not exists idx_cms_tv_ticker_display
  on public.cms_tv_ticker (target, sort_order)
  where is_active = true;
create index if not exists idx_cms_tv_events_display
  on public.cms_tv_events (target, display_order)
  where is_active = true;
create index if not exists idx_cms_tv_devices_active_name
  on public.cms_tv_devices (name)
  where is_active = true;
