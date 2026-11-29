import { DEMO, ADMIN_DEMO } from "./mock";

// PROTOTYPE ONLY. Real password storage/reset must be done server-side (hashed with argon2/bcrypt,
// rate-limited, with expiring single-use reset tokens). Here a reset just stores a hash in the browser
// so the demo sign-in honours the new password.
export type Account = "member" | "admin";
const KEY = "ippms_pw_hashes";
type Store = Partial<Record<Account, string>>;

const read = (): Store => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
const base = (a: Account) => (a === "admin" ? ADMIN_DEMO : DEMO);

async function hash(text: string): Promise<string> {
  try {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
  } catch {
    let h = 5381; for (const c of text) h = ((h << 5) + h + c.charCodeAt(0)) | 0; return String(h); // non-secure fallback
  }
}

export const usernameFor = (a: Account) => base(a).username;
export const hasCustomPassword = (a: Account) => !!read()[a];

export async function verifyPassword(a: Account, username: string, password: string): Promise<boolean> {
  if (username !== base(a).username) return false;
  const stored = read()[a];
  return stored ? (await hash(`${a}:${password}`)) === stored : password === base(a).password;
}

export async function setPassword(a: Account, password: string) {
  const s = read(); s[a] = await hash(`${a}:${password}`);
  localStorage.setItem(KEY, JSON.stringify(s));
}

export const restoreDemoPasswords = () => localStorage.removeItem(KEY);
