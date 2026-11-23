import mammoth from 'mammoth';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export interface MasterRoutineSlot {
  day_of_week: number;
  start_time: string;
  end_time: string;
  course_code: string;
  course_title: string;
  course_type: string;
  teacher_name: string;
  room_number: string;
  section: string;
  term: string;
  session: string;
}

type Cell = { text: string; span: number };
type Entry = { day: number; period: number; span: number; code: string; teacher?: string; section?: string };
type Grid = { teachers: Entry[]; sections: Entry[]; rooms: Map<string, string> };
const periods = [
  ['08:00', '08:50'], ['08:50', '09:40'], ['09:40', '10:30'],
  ['10:40', '11:30'], ['11:30', '12:20'], ['12:20', '13:10'],
  ['14:30', '15:20'], ['15:20', '16:10'], ['16:10', '17:00'],
];
const codePattern = /\b([A-Z]{2,5})\s*[- ]?\s*(\d{4}[A-Z]?)\b/gi;

function codes(value: string): string[] {
  return [...value.matchAll(codePattern)].map(m => `${m[1].toUpperCase()} ${m[2].toUpperCase()}`);
}

function termFor(code: string): string {
  const digits = code.match(/\d{4}/)?.[0] || '';
  return /^[1-4][12]/.test(digits) ? `${digits[0]}-${digits[1]}` : '';
}

function sessionsFromHeader(header: string): Map<string, string> {
  const normalized = header.replace(/([1-4])\s+(st|nd|rd|th)\b/gi, '$1$2')
    .replace(/\s+/g, ' ');
  const sessions = new Map<string, string>();
  const markers = [...normalized.matchAll(/\bSession\s*[:(]?\s*(20\d{2})\s*[-–]\s*(20\d{2})/gi)];
  let previous = 0;
  for (const marker of markers) {
    const preceding = normalized.slice(previous, marker.index);
    const academicSession = `${marker[1]}-${marker[2]}`;
    const terms = preceding.matchAll(/\b([1-4])(?:st|nd|rd|th)?(?:\s+and\s+([1-4])(?:st|nd|rd|th)?)?\s+Year\s+([12])(?:st|nd|rd|th)?\s+term\b/gi);
    for (const term of terms) {
      sessions.set(`${term[1]}-${term[3]}`, academicSession);
      if (term[2]) sessions.set(`${term[2]}-${term[3]}`, academicSession);
    }
    previous = marker.index + marker[0].length;
  }
  return sessions;
}

function decode(value: string): string {
  return value.replace(/<[^>]*>/g, ' ').replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
}

function htmlRows(table: string): Cell[][] {
  return [...table.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(row =>
    [...row[1].matchAll(/<(?:th|td)\b([^>]*)>([\s\S]*?)<\/(?:th|td)>/gi)].map(cell => ({
      text: decode(cell[2]),
      span: Number(cell[1].match(/colspan="(\d+)"/i)?.[1] || 1),
    })),
  );
}

function entriesFromCells(cells: Cell[], firstCourseCell: number, teacher?: string, section?: string): Entry[] {
  const entries: Entry[] = [];
  let position = 0;
  for (const cell of cells.slice(firstCourseCell)) {
    for (const code of codes(cell.text)) {
      if (position < 45) entries.push({
        day: Math.floor(position / 9), period: position % 9,
        span: Math.min(cell.span, 9 - (position % 9)), code, teacher, section,
      });
    }
    position += cell.span;
  }
  return entries;
}

function parseDocxHtml(html: string): Grid {
  const tables = [...html.matchAll(/<table\b[^>]*>[\s\S]*?<\/table>/gi)].map(match => htmlRows(match[0]));
  const teachers: Entry[] = [];
  const sections: Entry[] = [];
  const rooms = new Map<string, string>();
  for (const rows of tables) {
    for (const row of rows) {
      const teacherIndex = row.slice(0, 3).findIndex(c => /^(?:Dr\.|Mr\.|Mrs\.|Ms\.|Prof\.|Professor\b|Engr\.)/i.test(c.text));
      if (teacherIndex >= 0) {
        teachers.push(...entriesFromCells(row, teacherIndex + 1, row[teacherIndex].text));
        continue;
      }
      const sectionIndex = row.slice(0, 2).findIndex(c => /\b(?:sec|section)\s*[- ]?\s*([AB])\b/i.test(c.text));
      if (sectionIndex >= 0) {
        const section = row[sectionIndex].text.match(/\b(?:sec|section)\s*[- ]?\s*([AB])\b/i)?.[1].toUpperCase();
        sections.push(...entriesFromCells(row, sectionIndex + 1, undefined, section));
        continue;
      }
      const roomIndex = row.slice(0, 3).findIndex(c => /\blab\b.*\((\d{3})\)/i.test(c.text));
      if (roomIndex >= 0) {
        const roomNumber = row[roomIndex].text.match(/\((\d{3})\)/)?.[1];
        if (roomNumber) for (const cell of row.slice(roomIndex + 1)) {
          for (const code of codes(cell.text)) rooms.set(code, roomNumber);
        }
      }
    }
  }
  return { teachers, sections, rooms };
}

type PdfItem = { str: string; transform: number[] };
function nearestPeriod(x: number, centers: number[]): number {
  let best = 0;
  for (let i = 1; i < centers.length; i++) if (Math.abs(x - centers[i]) < Math.abs(x - centers[best])) best = i;
  return best;
}

function parsePdfItems(items: PdfItem[]): Grid {
  const headers = items.filter(item => /^[1-9]$/.test(item.str.trim()));
  const counts = new Map<number, PdfItem[]>();
  for (const item of headers) {
    const y = Math.round(item.transform[5]);
    counts.set(y, [...(counts.get(y) || []), item]);
  }
  const header = [...counts.values()].sort((a, b) => b.length - a.length)[0] || [];
  const centers = header.filter(item => item.transform[4] > 140).sort((a, b) => a.transform[4] - b.transform[4])
    .slice(0, 45).map(item => item.transform[4]);
  if (centers.length !== 45) return { teachers: [], sections: [], rooms: new Map() };

  const teacherRows = items.filter(item => item.transform[4] < centers[0] &&
    /^(?:Dr\.|Mr\.|Mrs\.|Ms\.|Prof\.|Professor\b|Engr\.)/i.test(item.str.trim()) &&
    item.transform[5] > 170).map(item => ({ y: item.transform[5], name: item.str.trim() }));
  const sectionRows = items.filter(item => item.transform[4] < centers[0] &&
    /\b(?:sec|section)\s*[- ]?\s*([AB])\b/i.test(item.str) && item.transform[5] < 180)
    .map(item => ({ y: item.transform[5], section: item.str.match(/\b(?:sec|section)\s*[- ]?\s*([AB])\b/i)![1].toUpperCase() }));
  const rooms = new Map<string, string>();
  const labRows = items.filter(item => item.transform[4] < centers[0] &&
    /\blab\b.*\((\d{3})\)/i.test(item.str));
  for (const row of labRows) {
    const roomNumber = row.str.match(/\((\d{3})\)/)?.[1];
    if (!roomNumber) continue;
    const line = items.filter(item => item.transform[4] >= centers[0] - 10 &&
      Math.abs(item.transform[5] - row.transform[5]) < 4)
      .sort((a, b) => a.transform[4] - b.transform[4]).map(item => item.str).join(' ');
    for (const code of codes(line)) rooms.set(code, roomNumber);
  }
  const collect = (rows: { y: number; name?: string; section?: string }[]): Entry[] => {
    const result: Entry[] = [];
    for (const row of rows) {
      const groups = new Map<number, { parts: string[]; x: number }>();
      for (const item of items) {
        if (item.transform[4] < centers[0] - 10 || Math.abs(item.transform[5] - row.y) > 4 || !item.str.trim()) continue;
        const period = nearestPeriod(item.transform[4], centers);
        const group = groups.get(period) || { parts: [], x: item.transform[4] };
        group.parts.push(item.str.trim());
        groups.set(period, group);
      }
      for (const [, group] of groups) {
        const parsedCodes = codes(group.parts.join(' '));
        for (const code of parsedCodes) {
          const lab = /[02468][A-Z]?$/.test(code);
          const position = nearestPeriod(group.x - (lab ? 8 : 0), centers);
          result.push({ day: Math.floor(position / 9), period: position % 9,
            span: lab ? Math.min(3, 9 - (position % 9)) : 1, code,
            teacher: row.name, section: row.section });
        }
      }
    }
    return result;
  };
  return { teachers: collect(teacherRows), sections: collect(sectionRows), rooms };
}

function buildSlots(parsed: Grid, term: string, session: string, section: string, detectedSessions: Map<string, string>) {
  const sectionIndex = new Map<string, Set<string>>();
  const sectionEntries = parsed.sections;
  for (const entry of parsed.sections) {
    const key = `${entry.day}:${entry.period}:${entry.code}`;
    sectionIndex.set(key, (sectionIndex.get(key) || new Set()).add(entry.section || 'A'));
  }
  const slots: MasterRoutineSlot[] = [];
  const seen = new Set<string>();
  for (const entry of parsed.teachers) {
    const entryTerm = termFor(entry.code);
    if (!entryTerm || (term && entryTerm !== term)) continue;
    const matching = new Set(sectionIndex.get(`${entry.day}:${entry.period}:${entry.code}`) || []);
    for (const nearby of sectionEntries) {
      if (nearby.day === entry.day && nearby.code === entry.code &&
          Math.abs(nearby.period - entry.period) <= 2) matching.add(nearby.section || 'A');
    }
    const sections = matching?.size ? [...matching] : [section || 'A'];
    for (const sec of sections) {
      if (section && sec !== section.toUpperCase()) continue;
      const key = `${entry.day}:${entry.period}:${entry.code}:${entry.teacher}:${sec}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const last = Math.min(entry.period + entry.span - 1, 8);
      slots.push({
        day_of_week: entry.day, start_time: periods[entry.period][0], end_time: periods[last][1],
        course_code: entry.code, course_title: entry.code,
        course_type: /[02468][A-Z]?$/.test(entry.code) ? 'Lab' : 'Theory',
        teacher_name: entry.teacher || 'TBA', room_number: parsed.rooms.get(entry.code) || 'UNASSIGNED',
        section: sec, term: entryTerm, session: detectedSessions.get(entryTerm) || session,
      });
    }
  }
  return slots;
}

export async function parseMasterDocx(buffer: Buffer, term: string, session: string, section: string) {
  const result = await mammoth.convertToHtml({ buffer });
  const parsed = parseDocxHtml(result.value);
  const recognized = parsed.teachers.length >= 10 && parsed.sections.length >= 10;
  const header = decode(result.value.slice(0, result.value.indexOf('<table')));
  return { recognized, slots: buildSlots(parsed, term, session, section, sessionsFromHeader(header)), errors: recognized ?
    ['Review rooms before saving; theory room numbers are not marked in the master grid.'] : [] };
}

export async function parseMasterPdf(buffer: Buffer, term: string, session: string, section: string) {
  // PDF.js uses DOMMatrix while initializing, even when only extracting text.
  const canvas = await import('@napi-rs/canvas');
  if (!globalThis.DOMMatrix) globalThis.DOMMatrix = canvas.DOMMatrix as typeof DOMMatrix;
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = pathToFileURL(resolve(/*turbopackIgnore: true*/ process.env.PDFJS_WORKER_PATH ||
    'node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs')).href;
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(buffer), useSystemFonts: true, disableFontFace: true }).promise;
  if (pdf.numPages > 20) throw new Error('PDF exceeds the 20 page limit');
  const parsed: Grid = { teachers: [], sections: [], rooms: new Map() };
  let header = '';
  for (let p = 1; p <= pdf.numPages; p++) {
    const pageView = await pdf.getPage(p);
    const content = await pageView.getTextContent();
    const items = content.items.filter((item): item is typeof item & PdfItem => 'str' in item)
      .map(item => ({ str: item.str, transform: item.transform }));
    if (p === 1) header = items.filter(item => item.transform[5] > pageView.view[3] - 60)
      .sort((a, b) => b.transform[5] - a.transform[5] || a.transform[4] - b.transform[4])
      .map(item => item.str).join(' ');
    const page = parsePdfItems(items);
    parsed.teachers.push(...page.teachers);
    parsed.sections.push(...page.sections);
    for (const [code, room] of page.rooms) parsed.rooms.set(code, room);
  }
  return { slots: buildSlots(parsed, term, session, section, sessionsFromHeader(header)), errors: ['Review rooms before saving; theory room numbers are not marked in the master grid.'] };
}
