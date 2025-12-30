/**
 * Lightweight E.164 validation (international phone numbers).
 * Examples: +584141234567, +12025550123
 */
export function isValidPhoneNumberE164(input: string): boolean {
  const value = (input || '').trim();
  return /^\+[1-9]\d{7,14}$/.test(value);
}

/**
 * If the number is already E.164 returns it.
 * If a local Venezuelan-looking number is provided (10-11 digits), prefixes +58.
 * Otherwise returns null.
 */
export function toE164OrNull(input: string): string | null {
  const raw = (input || '').trim();
  if (!raw) return null;
  if (isValidPhoneNumberE164(raw)) return raw;

  const digits = raw.replace(/[^\d]/g, '');
  if (digits.length === 10 || digits.length === 11) return `+58${digits.slice(-10)}`;
  return null;
}


