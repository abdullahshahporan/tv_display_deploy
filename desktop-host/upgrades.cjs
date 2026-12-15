'use strict';

// Add each future database change here with the next version. Never edit a
// previously shipped migration. The installer applies each step once.
module.exports = Object.freeze([
  {
    version: 2,
    sql: `
ALTER TABLE public.routine_slots ADD COLUMN IF NOT EXISTS class_label text;
ALTER TABLE public.routine_slots ADD COLUMN IF NOT EXISTS slot_kind text NOT NULL DEFAULT 'class';
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'routine_slots_slot_kind_check') THEN
    ALTER TABLE public.routine_slots ADD CONSTRAINT routine_slots_slot_kind_check
      CHECK (slot_kind IN ('class', 'supervisor'));
  END IF;
END;
$$;
`,
  },
  {
    version: 3,
    sql: `
ALTER TABLE public.cms_tv_events ADD COLUMN IF NOT EXISTS media_fit text NOT NULL DEFAULT 'contain' CHECK (media_fit IN ('contain', 'cover', 'fill'));
ALTER TABLE public.cms_tv_events ADD COLUMN IF NOT EXISTS media_scale integer NOT NULL DEFAULT 100 CHECK (media_scale BETWEEN 50 AND 100);
NOTIFY pgrst, 'reload schema';
`,
  },
  {
    // Visiting (non-department) teachers keep their short code in external_teacher_name;
    // these hold the full name and home department for the printed "List of Teachers".
    version: 4,
    sql: `
ALTER TABLE public.course_offerings ADD COLUMN IF NOT EXISTS external_teacher_full_name text;
ALTER TABLE public.course_offerings ADD COLUMN IF NOT EXISTS external_teacher_department text;
NOTIFY pgrst, 'reload schema';
`,
  },
  {
    version: 5,
    sql: `
ALTER TABLE public.cms_tv_devices ADD COLUMN IF NOT EXISTS show_faculty_info boolean NOT NULL DEFAULT false;
ALTER TABLE public.teachers ADD COLUMN IF NOT EXISTS photo_url text;
NOTIFY pgrst, 'reload schema';
`,
  },
]);
