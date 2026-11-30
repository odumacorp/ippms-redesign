// Shared input checks (sign-up, admin member editor).
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const NAME_RE = /^[A-Za-z][A-Za-z'’ -]{1,39}$/;              // one name
export const FULLNAME_RE = /^[A-Za-z][A-Za-z'’. -]{1,79}$/;          // full name (several words)

/** "0712 345 678" / "712345678" / "+254712345678" -> "+254712345678", or null if it isn't a Kenyan mobile number. */
export function normalisePhone(raw: string): string | null {
  let d = raw.replace(/[^\d]/g, "");
  if (d.startsWith("254")) d = d.slice(3);
  if (d.startsWith("0")) d = d.slice(1);
  return /^[17]\d{8}$/.test(d) ? `+254${d}` : null;
}
