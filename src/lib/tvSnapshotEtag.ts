import { createHash } from 'crypto';

function sortedEntries(value: Partial<Record<string, string>> | undefined) {
  return value ? Object.entries(value).sort(([a], [b]) => a.localeCompare(b)) : null;
}

// Sections load in parallel, so key order follows completion order; sort keys so equal content gives one ETag.
export function snapshotEtag(
  target: string,
  revisions: Partial<Record<string, string>>,
  errors?: Partial<Record<string, string>>,
): string {
  const body = JSON.stringify({ target, revisions: sortedEntries(revisions), errors: sortedEntries(errors) });
  return `"${createHash('sha256').update(body).digest('hex').slice(0, 16)}"`;
}
