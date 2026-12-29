const TITLE_PATTERN = /^(mr|mrs|ms|miss|dr|prof|rev|sir|madam)\.?$/i;

/**
 * Formats a staff member's full name for greetings as "Title Surname" when a
 * title is present (e.g. "Mrs Talent Magwere" -> "Mrs Magwere"), or just
 * "Surname" when no title is present (e.g. "Talent Magwere" -> "Magwere").
 */
export function formatGreetingName(fullName?: string | null, fallback = 'Staff'): string {
  const trimmed = fullName?.trim() ?? '';
  if (!trimmed) {
    return fallback;
  }
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0];
  }
  const first = parts[0];
  const surname = parts[parts.length - 1];
  if (TITLE_PATTERN.test(first)) {
    return `${first} ${surname}`;
  }
  return surname;
}
