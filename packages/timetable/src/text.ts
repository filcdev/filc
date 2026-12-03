/** Text helpers shared with the group picker and the bootstrap. */

const CLASS_CODE_PREFIX_RE = /^\d{1,2}\.[A-Z]{1,2}\s+/;
const TRAILING_NUMBER_RE = /\s{0,8}\d{1,4}$/;
const MULTIPLE_WHITESPACE_RE = /\s+/g;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeName(value: string): string {
  return value.replace(MULTIPLE_WHITESPACE_RE, ' ').trim();
}

export function normalizeEmail(value: string): string {
  const email = value.replace(/\s+/g, '').toLowerCase();
  return EMAIL_RE.test(email) ? email : '';
}

export function deriveDivisionLabel(
  name: string,
  entireClass: boolean
): string | null {
  if (entireClass) {
    return null;
  }
  const label = name
    .replace(CLASS_CODE_PREFIX_RE, '')
    .replace(TRAILING_NUMBER_RE, '')
    .trim();
  if (!label || label === name) {
    return null;
  }
  return label;
}
