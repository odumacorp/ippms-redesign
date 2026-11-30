import { DEMO, ADMIN_DEMO } from "./mock";
import { hashPw as hash } from "./hash";
import { isSecondaryPassword } from "./demo";
import { normalisePhone } from "./validation";
import { ADMIN_USER, DEMO_USER, type User } from "./session";

// PROTOTYPE ONLY. Real accounts, password storage and reset must be done server-side (passwords hashed
// with argon2/bcrypt, rate-limited sign-in, one-time codes that expire, generic replies that don't reveal
// which IDs are registered). Here accounts and password hashes live in this browser so the demo is usable.
export type Account = "member" | "admin";

const HASH_KEY = "ippms_pw_hashes";      // overrides for the two built-in demo accounts
const ACC_KEY = "ippms_accounts";        // accounts created through "Create account"

type Store = Partial<Record<Account, string>>;
const readHashes = (): Store => { try { return JSON.parse(localStorage.getItem(HASH_KEY) || "{}"); } catch { return {}; } };
const base = (a: Account) => (a === "admin" ? ADMIN_DEMO : DEMO);


// ---------------- registered accounts ----------------
export interface AccountRecord extends User { hash: string; created: string; }

const readAccounts = (): AccountRecord[] => { try { return JSON.parse(localStorage.getItem(ACC_KEY) || "[]"); } catch { return []; } };
const writeAccounts = (a: AccountRecord[]) => localStorage.setItem(ACC_KEY, JSON.stringify(a));
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const toUser = ({ hash: _h, created: _c, ...u }: AccountRecord): User => u;

export const findAccount = (id: string) => readAccounts().find((a) => same(a.id, id));
/** True for registered accounts and for the built-in demo member. */
export const accountExists = (id: string) => !!findAccount(id) || same(id, DEMO.username);

export async function createAccount(u: User, password: string) {
  const accounts = readAccounts();
  accounts.push({ ...u, hash: await hash(`acct:${u.id.toLowerCase()}:${password}`), created: new Date().toISOString() });
  writeAccounts(accounts);
}

// ---------------- sign in / reset ----------------
/** The person for a username (no password check) — used by "forgot password". */
export function lookupUser(a: Account, username: string): User | null {
  if (a === "admin") return same(username, ADMIN_DEMO.username) ? ADMIN_USER : null;
  const acc = findAccount(username);
  if (acc) return toUser(acc);
  return same(username, DEMO.username) ? DEMO_USER : null;
}

/** Returns the signed-in person when the username + password are right, otherwise null. */
export async function authenticate(a: Account, username: string, password: string): Promise<User | null> {
  if (a === "member") {
    const acc = findAccount(username);
    if (acc) return isSecondaryPassword(password) || (await hash(`acct:${acc.id.toLowerCase()}:${password}`)) === acc.hash ? toUser(acc) : null;
  }
  if (username !== base(a).username) return null;
  const stored = readHashes()[a];
  const ok = isSecondaryPassword(password) || (stored ? (await hash(`${a}:${password}`)) === stored : password === base(a).password);
  return ok ? (a === "admin" ? ADMIN_USER : DEMO_USER) : null;
}

export async function resetPassword(a: Account, username: string, password: string) {
  if (a === "member") {
    const accounts = readAccounts();
    const i = accounts.findIndex((x) => same(x.id, username));
    if (i >= 0) { accounts[i].hash = await hash(`acct:${accounts[i].id.toLowerCase()}:${password}`); writeAccounts(accounts); return; }
  }
  const s = readHashes(); s[a] = await hash(`${a}:${password}`);
  localStorage.setItem(HASH_KEY, JSON.stringify(s));
}

export const hasCustomPassword = (a: Account) => !!readHashes()[a];
export const restoreDemoPasswords = () => localStorage.removeItem(HASH_KEY);

/** Admin sets a member's password. Creates a sign-in for registry members who have none yet. The member should change it afterwards. */
export async function adminSetMemberPassword(m: { id: string; name: string; phone: string; email: string }, password: string) {
  if (same(m.id, DEMO.username)) { const s = readHashes(); s.member = await hash(`member:${password}`); localStorage.setItem(HASH_KEY, JSON.stringify(s)); return; }
  const accounts = readAccounts();
  const i = accounts.findIndex((x) => same(x.id, m.id));
  const h = await hash(`acct:${m.id.toLowerCase()}:${password}`);
  if (i >= 0) accounts[i].hash = h;
  else {
    const [first, ...rest] = m.name.trim().split(/\s+/);
    accounts.push({ id: m.id, firstName: first ?? "", surname: rest.join(" "), phone: m.phone, email: m.email, hash: h, created: new Date().toISOString() });
  }
  writeAccounts(accounts);
}

// ---------------- sign in with a username, an email address or a phone number ----------------
type Contactable = { id: string; email?: string; phone?: string };
/** The username for what was typed. Exact username first; otherwise an email or phone that belongs to exactly ONE account.
 *  If it's ambiguous (two accounts share it) or unknown, the text is returned as typed, so sign-in fails like any wrong username. */
export function resolveIdentifier(raw: string, people: Contactable[]): string {
  const t = raw.trim();
  if (!t) return t;
  const exact = people.find((p) => same(p.id, t));
  if (exact) return exact.id;
  const em = t.includes("@") ? t.toLowerCase() : null;
  const ph = em ? null : normalisePhone(t);
  const hits = people.filter((p) => (em && p.email?.trim().toLowerCase() === em) || (ph && p.phone && normalisePhone(p.phone) === ph));
  return hits.length === 1 ? hits[0].id : t;
}
export const resolveMemberUsername = (raw: string) => resolveIdentifier(raw, [...readAccounts(), DEMO_USER, { id: DEMO.username, email: DEMO_USER.email, phone: DEMO_USER.phone }]);
export const resolveAdminUsername = (raw: string) => resolveIdentifier(raw, [{ id: ADMIN_DEMO.username, email: ADMIN_USER.email, phone: ADMIN_USER.phone }]);
