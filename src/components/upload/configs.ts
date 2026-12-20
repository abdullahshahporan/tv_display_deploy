// ==========================================
// Per-Entity Upload Configurations
// Each config implements UploadEntityConfig
// Used by FileUploadModal to customize behavior per entity
// ==========================================

import { validateRoutineTime } from '@/lib/routineValidation';
import type { UploadEntityConfig, ParsedRecord } from './types';

// ── Course Upload Config ───────────────────────────────

export const courseUploadConfig: UploadEntityConfig = {
  entityName: 'Course',
  entityNamePlural: 'Courses',
  columns: [
    {
      key: 'code',
      label: 'Course Code',
      required: true,
      aliases: ['code', 'course_code', 'course code', 'coursecode'],
      transform: (v) => v.toUpperCase().trim(),
      validate: (v, row) => (!v ? `Row ${row}: Course code is required` : null),
    },
    {
      key: 'title',
      label: 'Title',
      required: true,
      aliases: ['title', 'course_title', 'course title', 'name', 'course_name', 'course name'],
      validate: (v, row) => (!v ? `Row ${row}: Title is required` : null),
    },
    {
      key: 'credit',
      label: 'Credit',
      required: true,
      aliases: ['credit', 'credits', 'credit_hour', 'credit hour', 'credit_hours'],
      validate: (v, row) => {
        const n = parseFloat(v);
        if (isNaN(n) || n <= 0) return `Row ${row}: Credit must be a positive number`;
        return null;
      },
    },
    {
      key: 'course_type',
      label: 'Type',
      required: false,
      aliases: ['type', 'course_type', 'course type', 'category'],
      defaultValue: 'Theory',
      transform: (v) => {
        const lower = v.toLowerCase().trim();
        if (lower.includes('lab') || lower.includes('sessional')) return 'Lab';
        if (lower.includes('theory')) return 'Theory';
        if (lower.includes('thesis')) return 'Thesis';
        if (lower.includes('project')) return 'Project';
        return v || 'Theory';
      },
    },
    {
      key: 'description',
      label: 'Description',
      required: false,
      aliases: ['description', 'desc', 'details', 'about'],
      defaultValue: '',
    },
  ],
  bulkEndpoint: '/api/courses/bulk',
  generateTemplate: () =>
    'Course Code,Title,Credit,Type,Description\nCSE 1101,Structured Programming,3,Theory,Introduction to C programming\nCSE 1102,Structured Programming Lab,1.5,Lab,Hands-on C programming',
  transformForApi: (records: ParsedRecord[]) => {
    const items: Record<string, unknown>[] = [];
    const errors: string[] = [];
    for (const r of records) {
      const credit = parseFloat(r.credit);
      if (isNaN(credit) || credit <= 0) {
        errors.push(`Skipping "${r.code}": invalid credit "${r.credit}"`);
        continue;
      }
      items.push({
        code: r.code,
        title: r.title,
        credit,
        course_type: r.course_type || 'Theory',
        description: r.description || null,
      });
    }
    return { items, errors };
  },
};

// ── Teacher/Faculty Upload Config ──────────────────────

export const teacherUploadConfig: UploadEntityConfig = {
  entityName: 'Faculty',
  entityNamePlural: 'Faculty Members',
  columns: [
    {
      key: 'full_name',
      label: 'Teacher Name',
      required: true,
      aliases: ['name', 'full_name', 'full name', 'teacher_name', 'teacher name', 'faculty_name', 'faculty name'],
      validate: (v, row) => (!v ? `Row ${row}: Name is required` : null),
    },
    {
      key: 'short_code',
      label: 'Short Code',
      required: true,
      aliases: ['short_code', 'short code', 'teacher_code', 'teacher code', 'surname'],
      transform: (v) => v.toUpperCase().trim(),
      validate: (v, row) => /^[A-Z0-9]{1,12}$/.test(v) ? null : `Row ${row}: Short Code must be 1-12 letters or digits`,
    },
    {
      key: 'phone',
      label: 'Contact No.',
      required: true,
      aliases: ['contact_no', 'contact no', 'phone', 'phone_number', 'mobile', 'contact'],
      // Excel drops the leading 0 of Bangladeshi mobile numbers (01759… becomes 1759…).
      transform: (v) => (/^1[3-9]\d{8}$/.test(v.trim()) ? `0${v.trim()}` : v.trim()),
    },
    {
      key: 'designation',
      label: 'Designation',
      required: true,
      aliases: ['designation', 'position', 'rank', 'title', 'role'],
      transform: (v) => {
        const lower = v.toLowerCase().replace(/[^a-z]/g, '');
        if (lower.includes('professor') && lower.includes('associate')) return 'ASSOCIATE_PROFESSOR';
        if (lower.includes('professor') && lower.includes('assistant')) return 'ASSISTANT_PROFESSOR';
        if (lower.includes('professor')) return 'PROFESSOR';
        if (lower.includes('lecturer')) return 'LECTURER';
        return v.toUpperCase().trim();
      },
      validate: (v, row) => ['PROFESSOR', 'ASSOCIATE_PROFESSOR', 'ASSISTANT_PROFESSOR', 'LECTURER'].includes(v) ? null : `Row ${row}: Invalid designation`,
    },
    {
      key: 'photo_url',
      label: 'Photo URL',
      required: false,
      aliases: ['photo_url', 'photo url', 'photo', 'image', 'image_url', 'image url', 'picture'],
      validate: (v, row) => !v || /^https?:\/\/\S+$/.test(v) ? null : `Row ${row}: Photo URL must start with http:// or https://`,
    },
  ],
  bulkEndpoint: '/api/teachers/bulk',
  generateTemplate: () =>
    'Teacher Name,Short Code,Designation,Contact No.,Photo URL\nDr. Anisur Rahman,AR,PROFESSOR,01712345678,\nDr. Farhana Akter,FA,ASSISTANT_PROFESSOR,01798765432,https://example.org/fa.jpg',
  transformForApi: (records: ParsedRecord[]) => {
    const items: Record<string, unknown>[] = [];
    const errors: string[] = [];
    for (const r of records) {
      if (!r.full_name || !r.short_code || !r.designation || !r.phone) {
        errors.push(`Skipping row: name, short code, designation and contact are mandatory`);
        continue;
      }
      items.push({
        full_name: r.full_name,
        short_code: r.short_code,
        phone: r.phone,
        designation: r.designation,
        photo_url: r.photo_url || undefined,
      });
    }
    return { items, errors };
  },
};

// ── Student Upload Config ──────────────────────────────

export const studentUploadConfig: UploadEntityConfig = {
  entityName: 'Student',
  entityNamePlural: 'Students',
  columns: [
    {
      key: 'full_name',
      label: 'Full Name',
      required: true,
      aliases: ['name', 'full_name', 'full name', 'student_name', 'student name'],
      validate: (v, row) => (!v ? `Row ${row}: Name is required` : null),
    },
    {
      key: 'email',
      label: 'Email',
      required: true,
      aliases: ['email', 'email_address', 'email address', 'mail'],
      transform: (v) => v.toLowerCase().trim(),
      validate: (v, row) => {
        if (!v) return `Row ${row}: Email is required`;
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return `Row ${row}: Invalid email "${v}"`;
        return null;
      },
    },
    {
      key: 'phone',
      label: 'Phone',
      required: false,
      aliases: ['phone', 'phone_number', 'phone number', 'mobile', 'contact'],
      defaultValue: '',
    },
    {
      key: 'roll_no',
      label: 'Roll No',
      required: true,
      aliases: ['roll', 'roll_no', 'roll no', 'roll_number', 'roll number', 'student_id', 'id'],
      validate: (v, row) => (!v ? `Row ${row}: Roll number is required` : null),
    },
    {
      key: 'term',
      label: 'Term',
      required: true,
      aliases: ['term', 'semester', 'year_term', 'year-term'],
      transform: (v) => {
        // Accept formats: "1-1", "1/1", "11", "1st year 1st term"
        const cleaned = v.replace(/\s/g, '');
        if (/^\d-\d$/.test(cleaned)) return cleaned;
        if (/^\d\/\d$/.test(cleaned)) return cleaned.replace('/', '-');
        if (/^\d{2}$/.test(cleaned)) return `${cleaned[0]}-${cleaned[1]}`;
        return v;
      },
      validate: (v, row) => {
        if (!v) return `Row ${row}: Term is required`;
        if (!/^[1-4]-[1-2]$/.test(v)) return `Row ${row}: Invalid term format "${v}" (expected X-Y like 1-1, 2-2)`;
        return null;
      },
    },
    {
      key: 'session',
      label: 'Session',
      required: true,
      aliases: ['session', 'academic_year', 'batch', 'year'],
      transform: (v) => {
        // Accept: "2024", "2024-2025", "24"
        const trimmed = v.trim();
        if (/^\d{4}-\d{4}$/.test(trimmed)) return trimmed;
        if (/^\d{4}$/.test(trimmed)) return `${trimmed}-${parseInt(trimmed) + 1}`;
        if (/^\d{2}$/.test(trimmed)) return `20${trimmed}-20${parseInt(trimmed) + 1}`;
        return trimmed;
      },
      validate: (v, row) => {
        if (!v) return `Row ${row}: Session is required`;
        return null;
      },
    },
  ],
  bulkEndpoint: '/api/students/bulk',
  generateTemplate: () =>
    'Full Name,Email,Phone,Roll No,Term,Session\nMd. Rahman,rahman@kuet.ac.bd,01712345678,2107001,1-1,2021-2022\nAisha Begum,aisha@kuet.ac.bd,01798765432,2107002,1-1,2021-2022',
  transformForApi: (records: ParsedRecord[]) => {
    const items: Record<string, unknown>[] = [];
    const errors: string[] = [];
    for (const r of records) {
      if (!r.full_name || !r.email || !r.roll_no || !r.term || !r.session) {
        errors.push(`Skipping row: missing required fields (name, email, roll, term, or session)`);
        continue;
      }
      items.push({
        full_name: r.full_name,
        email: r.email,
        phone: r.phone || '',
        roll_no: r.roll_no,
        term: r.term,
        session: r.session,
      });
    }
    return { items, errors };
  },
};

// ── Room Upload Config ─────────────────────────────────

export const roomUploadConfig: UploadEntityConfig = {
  entityName: 'Room',
  entityNamePlural: 'Rooms',
  columns: [
    {
      key: 'room_number',
      label: 'Room Number',
      required: true,
      aliases: ['room', 'room_number', 'room number', 'room_no', 'room no', 'number'],
      validate: (v, row) => (!v ? `Row ${row}: Room number is required` : null),
    },
    {
      key: 'building_name',
      label: 'Block',
      required: true,
      aliases: ['building', 'building_name', 'building name', 'block'],
      defaultValue: '',
    },
    {
      key: 'floor_number',
      label: 'Floor',
      required: true,
      aliases: ['floor', 'floor_number', 'floor number', 'level'],
      validate: (v, row) => (!v ? `Row ${row}: Floor is required` : null),
    },
  ],
  bulkEndpoint: '/api/rooms/bulk',
  generateTemplate: () =>
    'Room Number,Block,Floor\nCSE 101,A,1st\nCSE Lab 1,B,2nd',
  transformForApi: (records: ParsedRecord[]) => {
    const items: Record<string, unknown>[] = [];
    const errors: string[] = [];
    for (const r of records) {
      if (!r.room_number || !r.building_name || !r.floor_number) {
        errors.push(`Skipping row: room number, block and floor are mandatory`);
        continue;
      }
      items.push({
        room_number: r.room_number,
        building_name: r.building_name,
        floor_number: r.floor_number,
      });
    }
    return { items, errors };
  },
};

// ── Course Allocation Upload Config ────────────────────

export const courseAllocationUploadConfig: UploadEntityConfig = {
  entityName: 'Teacher & Course',
  entityNamePlural: 'Teacher & Course Assignments',
  columns: [
    {
      key: 'course_code',
      label: 'Course Code',
      required: true,
      aliases: ['course', 'course_code', 'course code', 'code'],
      transform: (v) => v.toUpperCase().trim(),
      validate: (v, row) => (!v ? `Row ${row}: Course code is required` : null),
    },
    {
      key: 'teacher_code',
      label: 'Teacher Short Code',
      required: true,
      aliases: ['teacher short code', 'teacher_short_code', 'teacher code', 'teacher_code', 'short code', 'short_code', 'surname', 'teacher', 'teacher_name', 'teacher name'],
      transform: (v) => v.split('/').map(code => code.trim().toUpperCase()).join('/'),
      validate: (v, row) => v.split('/').every(code => /^[A-Z0-9]{1,12}$/.test(code)) ? null : `Row ${row}: Use short codes such as CSVMAH/CSVSM`,
    },
    {
      key: 'teacher_type',
      label: 'Teacher Type',
      required: false,
      aliases: ['teacher type', 'teacher_type', 'source'],
      defaultValue: 'Department',
      transform: (v) => v.trim().toUpperCase(),
      validate: (v, row) => ['DEPARTMENT', 'VISITING'].includes(v) ? null : `Row ${row}: Teacher Type must be Department or Visiting`,
    },
    {
      key: 'term',
      label: 'Term',
      required: true,
      aliases: ['term', 'semester'],
      validate: (v, row) => /^[1-4]-[12]$/.test(v) ? null : `Row ${row}: Term must be like 1-1`,
    },
    {
      key: 'session',
      label: 'Session',
      required: true,
      aliases: ['session', 'academic_year', 'year'],
      validate: (v, row) => /^\d{4}-\d{4}$/.test(v) ? null : `Row ${row}: Session must be like 2025-2026`,
    },
    {
      key: 'section',
      label: 'Section',
      required: true,
      aliases: ['section', 'sec', 'group'],
      transform: (v) => v.toUpperCase().trim(),
      validate: (v, row) => /^[A-Z]$/.test(v) ? null : `Row ${row}: Section must be A or B`,
    },
  ],
  bulkEndpoint: '/api/course-offerings/bulk',
  generateTemplate: () =>
    'Course Code,Teacher Short Code,Teacher Type,Term,Session,Section\nCSE 1197,CSVMAH/CSVSM,Department,1-1,2025-2026,A\nCSE 1198,CSVMAN/CSVMH,Department,1-1,2025-2026,A',
  transformForApi: (records: ParsedRecord[]) => {
    const items: Record<string, unknown>[] = [];
    const errors: string[] = [];
    for (const r of records) {
      if (!r.course_code || !r.teacher_code || !r.term || !r.session || !r.section) {
        errors.push(`Skipping row: course code, teacher short code, term, session and section are required`);
        continue;
      }
      items.push({
        course_code: r.course_code,
        teacher_code: r.teacher_code,
        teacher_type: r.teacher_type || 'DEPARTMENT',
        term: r.term,
        session: r.session,
        section: r.section,
      });
    }
    return { items, errors };
  },
};

// ── Routine Slots Upload Config ────────────────────────

/**
 * Factory function for routine upload config.
 * Requires term/session/section context from the ClassRoutinePage.
 */
export function createRoutineUploadConfig(
  term: string,
  session: string,
  section: string,
): UploadEntityConfig {
  return {
    entityName: 'Routine Slot',
    entityNamePlural: 'Routine Slots',
    columns: [
      {
        key: 'day_of_week',
        label: 'Day',
        required: true,
        aliases: ['day', 'day_of_week', 'day of week', 'weekday'],
        transform: (v) => {
          const dayMap: Record<string, string> = {
            sun: '0', sunday: '0',
            mon: '1', monday: '1',
            tue: '2', tuesday: '2',
            wed: '3', wednesday: '3',
            thu: '4', thursday: '4',
            fri: '5', friday: '5',
            sat: '6', saturday: '6',
          };
          return dayMap[v.toLowerCase().trim()] ?? v;
        },
        validate: (v, row) => /^[0-4]$/.test(v) ? null : `Row ${row}: Use Sunday to Thursday`,
      },
      {
        key: 'start_time',
        label: 'Start Time',
        required: true,
        aliases: ['start', 'start_time', 'start time', 'from', 'begin'],
      },
      {
        key: 'end_time',
        label: 'End Time',
        required: true,
        aliases: ['end', 'end_time', 'end time', 'to', 'until'],
      },
      {
        key: 'course_code',
        label: 'Course Code',
        required: true,
        aliases: ['course', 'course_code', 'course code', 'code', 'subject'],
        transform: (v) => v.toUpperCase().trim(),
      },
      {
        key: 'course_title',
        label: 'Course Title',
        required: false,
        aliases: ['title', 'course_title', 'course title', 'course_name'],
        defaultValue: '',
      },
      {
        key: 'course_type',
        label: 'Course Type',
        required: false,
        aliases: ['type', 'course_type', 'course type'],
        defaultValue: 'Theory',
      },
      {
        key: 'class_label',
        label: 'Class Label',
        required: false,
        aliases: ['class_label', 'class label', 'group_label', 'group label', 'subgroup', 'group'],
        defaultValue: '',
      },
      {
        key: 'slot_kind',
        label: 'Slot Type',
        required: false,
        aliases: ['slot_type', 'slot type', 'slot_kind', 'slot kind'],
        defaultValue: 'Class',
        transform: (v) => v.trim().toLowerCase(),
        validate: (v, row) => ['class', 'supervisor'].includes(v) ? null : `Row ${row}: Slot Type must be Class or Supervisor`,
      },
      {
        key: 'teacher_name',
        label: 'Teacher Short Code',
        required: false,
        aliases: ['teacher_short_code', 'teacher short code', 'teacher_code', 'teacher code', 'short_code', 'surname', 'teacher_name', 'teacher', 'instructor', 'faculty'],
        transform: (v) => v.split('/').map(code => code.trim().toUpperCase()).join('/'),
        validate: (v, row) => !v || v.split('/').every(code => /^[A-Z0-9]{1,12}$/.test(code)) ? null : `Row ${row}: Use teacher codes such as MAH/SM`,
      },
      {
        key: 'room_number',
        label: 'Room',
        required: false,
        aliases: ['room', 'room_number', 'room number', 'venue', 'location'],
      },
      { key: 'term', label: 'Term', required: true, aliases: ['term', 'year_term'], validate: (v, row) => /^[1-4]-[12]$/.test(v) ? null : `Row ${row}: Term must be like 1-1` },
      { key: 'session', label: 'Session', required: true, aliases: ['session', 'academic_session'], validate: (v, row) => /^\d{4}-\d{4}$/.test(v) ? null : `Row ${row}: Session must be like 2025-2026` },
      { key: 'section', label: 'Section', required: true, aliases: ['section', 'sec'], transform: (v) => v.toUpperCase().trim(), validate: (v, row) => /^[A-Z]$/.test(v) ? null : `Row ${row}: Section must be A or B` },
    ],
    bulkEndpoint: '/api/routine-slots/bulk',
    parseEndpoint: '/api/routine-slots/parse',
    contextFields: [
      { label: 'Term', value: term },
      { label: 'Session', value: session },
      { label: 'Section', value: section },
    ],
    generateTemplate: () =>
      'Day,Start Time,End Time,Course Code,Course Title,Course Type,Class Label,Slot Type,Teacher Short Code,Room,Term,Session,Section\n' +
      `Sunday,08:00,08:50,CSE 1101,Introduction to Computing,Theory,,Class,AR,CSE 101,1-1,${session},A\n` +
      `Tuesday,14:30,17:00,CSE 3202,Computer Architecture Lab,Lab,A1,Class,MAN/MH,CSE Lab 1,3-2,${session},A\n` +
      `Wednesday,14:30,17:00,CSE 4102,Parallel Lab One,Lab,A1/A2,Class,TR/MAN,CSE Lab 1,4-1,${session},A\n` +
      `Wednesday,14:30,17:00,CSE 4112,Parallel Lab Two,Lab,A2/A1,Class,MAH/NFS,CSE Lab 2,4-1,${session},A\n` +
      `Thursday,14:30,17:00,CSE 4000,Project Supervision,Project,,Supervisor,,,4-1,${session},A`,
    transformForApi: (records: ParsedRecord[]) => {
      const items: Record<string, unknown>[] = [];
      const errors: string[] = [];
      for (const r of records) {
        const kind = r.slot_kind || 'class';
        const timeError = validateRoutineTime(Number(r.day_of_week), r.start_time, r.end_time);
        if (timeError) { errors.push(`${r.course_code || 'Row'}: ${timeError}`); continue; }
        if (!r.course_code || (kind === 'class' && (!r.teacher_name || !r.room_number)) ||
            (kind === 'supervisor' && (r.teacher_name || r.room_number))) {
          errors.push(`Skipping ${r.course_code || 'row'}: Class needs a teacher and room; Supervisor needs neither`);
          continue;
        }
        items.push({
          day_of_week: Number(r.day_of_week),
          start_time: r.start_time,
          end_time: r.end_time,
          course_code: r.course_code,
          course_title: r.course_title || r.course_code,
          course_type: r.course_type || 'Theory',
          class_label: r.class_label || '',
          slot_kind: kind,
          teacher_name: kind === 'supervisor' ? '' : r.teacher_name,
          room_number: kind === 'supervisor' ? null : r.room_number,
          section: r.section || section,
          term: r.term || term,
          session: r.session || session,
        });
      }
      return { items, errors };
    },
  };
}
