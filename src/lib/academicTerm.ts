/** "CSE 3201" → "3-2" (first digit = year 1–4, second = term 1–2); null when the code does not follow the pattern. */
export function deriveTermFromCode(code: string): string | null {
  const digits = code.replace(/\D/g, '');
  if (digits.length < 2) return null;

  const year = Number.parseInt(digits[0], 10);
  const semester = Number.parseInt(digits[1], 10);
  if (year >= 1 && year <= 4 && semester >= 1 && semester <= 2) {
    return `${year}-${semester}`;
  }

  return null;
}

/** Current academic session, e.g. "2025-2026" during 2026. */
export function currentSession(): string {
  const year = new Date().getFullYear();
  return `${year - 1}-${year}`;
}
