// ==========================================
// Shared CSV Parser
// Single Responsibility: Parse CSV text into records using ColumnDef[]
// Reusable across all entity uploads
// ==========================================

import type { ColumnDef, ParsedRecord } from './types';
import Papa from 'papaparse';

/**
 * Parse CSV text into an array of ParsedRecords based on column definitions.
 * Handles quoted fields, flexible column name matching, transforms & validation.
 */
export function parseCSV(
  text: string,
  columns: ColumnDef[],
): { records: ParsedRecord[]; errors: string[] } {
  const parsed = Papa.parse<string[]>(text.replace(/^\uFEFF/, ''), { skipEmptyLines: 'greedy' });
  if (parsed.errors.length) return { records: [], errors: parsed.errors.map(error => `CSV: ${error.message}`) };
  const rows = parsed.data;
  if (rows.length < 2) {
    return { records: [], errors: ['CSV must have a header row and at least one data row.'] };
  }

  // ── Resolve header → column index mapping ──
  const normalizeHeader = (value: string) => value.trim().toLowerCase().replace(/[\s\-]+/g, '_');
  const header = rows[0].map(normalizeHeader);

  const colIndexMap = new Map<string, number>();
  const missingRequired: string[] = [];

  for (const col of columns) {
    const idx = header.findIndex((h) =>
      [col.key, col.label, ...col.aliases].some((alias) => h === normalizeHeader(alias)),
    );
    if (idx !== -1) {
      colIndexMap.set(col.key, idx);
    } else if (col.required) {
      missingRequired.push(col.label);
    }
  }

  if (missingRequired.length > 0) {
    return {
      records: [],
      errors: [`Missing required columns: ${missingRequired.join(', ')}`],
    };
  }

  // ── Parse rows ──
  const records: ParsedRecord[] = [];
  const errors: string[] = [];

  for (let i = 1; i < rows.length; i++) {
    const cells = rows[i];
    const record: ParsedRecord = {};
    let rowHasError = false;

    for (const col of columns) {
      const idx = colIndexMap.get(col.key);
      let value = idx !== undefined ? (cells[idx] || '').trim() : '';

      // Apply default
      if (!value && col.defaultValue !== undefined) {
        value = col.defaultValue;
      }

      // Apply transform
      if (col.transform) {
        value = col.transform(value);
      }

      // Validate
      if (col.validate) {
        const err = col.validate(value, i + 1);
        if (err) {
          errors.push(err);
          rowHasError = true;
          break;
        }
      }

      // Required check (value level — column was found but cell is empty)
      if (col.required && !value) {
        errors.push(`Row ${i + 1}: Missing required field "${col.label}"`);
        rowHasError = true;
        break;
      }

      record[col.key] = value;
    }

    if (!rowHasError) {
      records.push(record);
    }
  }

  return { records, errors };
}

/**
 * Split a CSV line, keeping empty fields so columns never shift.
 * "John, Doe",a@x.com,,PROFESSOR → ["John, Doe", "a@x.com", "", "PROFESSOR"]
 * Inside quotes, "" is a literal quote.
 */
export function splitCSVLine(line: string): string[] {
  const fields: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      fields.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  fields.push(current.trim());
  return fields;
}
