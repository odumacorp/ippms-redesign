import { useMemo, useSyncExternalStore } from "react";
import { COUNTIES } from "./data/kenya";
import { membershipKey } from "./session";
import { logActivity, useActivity } from "./activity";

// Central registry of every person known to the system, registered with a party or not.
// PROTOTYPE: kept in this browser (localStorage) and seeded with fake demo people. In the real system this is the
// database; admin changes are authorised server-side and written to an immutable audit log.
export type Source = "Seed" | "Self sign-up" | "Member registration" | "Bulk upload" | "Admin";

export interface Member {
  id: string;            // national ID / passport number
  name: string;
  phone: string;
  email: string;
  party: string | null;  // null = unregistered
  county: string | null;
  constituency?: string | null;
  ward?: string | null;
  pollingCentre?: string | null;
  gender?: string;
  dob?: string;
  religion?: string;
  ethnicity?: string;
  pwd?: boolean;
  source: Source;
  updated: string;       // ISO date-time
}

const KEY = "ippms_members";
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
if (typeof window !== "undefined") window.addEventListener("storage", (e) => { if (e.key === KEY) emit(); });

// ---------------- seed ----------------
function rng(seed: number) {          // small deterministic PRNG so the demo list is the same every time
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const FIRST = ["Wanjiru", "Otieno", "Achieng", "Kamau", "Njeri", "Mwangi", "Akinyi", "Kiprop", "Chebet", "Mutua", "Wambui", "Ochieng", "Nyambura", "Kiplagat", "Atieno", "Karanja", "Muthoni", "Omondi", "Naliaka", "Barasa", "Halima", "Abdi", "Zawadi", "Juma"];
const LAST = ["Mwangi", "Odhiambo", "Kariuki", "Wekesa", "Njoroge", "Cheruiyot", "Mutiso", "Ndungu", "Owino", "Kimani", "Rotich", "Waweru", "Adhiambo", "Simiyu", "Maina", "Ali", "Hassan", "Koech", "Onyango", "Gitau"];
const SEED_PARTIES = [
  "Orange Democratic Movement (ODM)", "United Democratic Alliance (UDA)", "Jubilee Party", "Wiper Democratic Movement-Kenya (WDM-K)",
  "Amani National Congress (ANC)", "Kenya African National Union (KANU)", "FORD-Kenya", "Democratic Action Party-Kenya (DAP-K)",
  "Maendeleo Chap Chap Party (MCCP)", "Party of National Unity (PNU)",
];

function seed(): Member[] {
  const r = rng(20261129);
  const out: Member[] = [];
  for (let i = 0; i < 48; i++) {
    const first = FIRST[Math.floor(r() * FIRST.length)];
    const last = LAST[Math.floor(r() * LAST.length)];
    const registered = r() > 0.3;
    out.push({
      id: String(30000000 + Math.floor(r() * 9000000)).padStart(8, "0"),
      name: `${first} ${last}`,
      phone: `+2547${String(Math.floor(r() * 100000000)).padStart(8, "0")}`,
      email: `${first}.${last}${i}@example.com`.toLowerCase(),
      party: registered ? SEED_PARTIES[Math.floor(Math.pow(r(), 1.6) * SEED_PARTIES.length)] : null,
      county: COUNTIES[Math.floor(r() * COUNTIES.length)],
      source: "Seed",
      updated: new Date(Date.UTC(2026, 9, 1 + Math.floor(r() * 58))).toISOString(),
    });
  }
  // The built-in demo member, so the demo sign-in appears in the list.
  out.unshift({ id: "12345678", name: "Jane Doe", phone: "+254700000000", email: "jane.doe@example.com", party: null, county: null, source: "Seed", updated: new Date(Date.UTC(2026, 9, 1)).toISOString() });
  // de-duplicate IDs the random generator might have repeated
  const seen = new Set<string>();
  return out.filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)));
}

// ---------------- storage ----------------
function snapshot(): string {
  let raw = localStorage.getItem(KEY);
  if (!raw) { raw = JSON.stringify(seed()); localStorage.setItem(KEY, raw); }
  return raw;
}
const readAll = (): Member[] => JSON.parse(snapshot());
function writeAll(list: Member[]) { localStorage.setItem(KEY, JSON.stringify(list)); emit(); }

export function useMembers(): Member[] {
  const raw = useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, snapshot);
  return useMemo(() => JSON.parse(raw) as Member[], [raw]);
}

// ---------------- keeping each member's own view in step ----------------
const pick = (next: string | null | undefined, own: string | undefined, none: string) => (next === undefined ? own ?? none : next ?? none);

/** What the member sees on their own Registration Status page. */
function syncMembershipRecord(m: Member) {
  const k = membershipKey(m.id);
  if (!m.party) { localStorage.removeItem(k); return; }
  let existing: Record<string, string> | null = null;
  try { existing = JSON.parse(localStorage.getItem(k) || "null"); } catch { /* ignore */ }
  // keep the reference and approval date while the party is unchanged; a new party gets a fresh record
  const base = existing && existing.party === m.party ? existing : {
    party: m.party, status: "Approved", approvedOn: new Date().toLocaleDateString("en-GB"),
    ref: `MR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    county: "—", constituency: "—", ward: "—", pollingCentre: "",
  };
  localStorage.setItem(k, JSON.stringify({
    ...base, party: m.party,
    // undefined = the registry never held this value (keep the member's own); null = it was cleared
    county: pick(m.county, base.county, "—"), constituency: pick(m.constituency, base.constituency, "—"),
    ward: pick(m.ward, base.ward, "—"), pollingCentre: pick(m.pollingCentre, base.pollingCentre, ""),
  }));
}

/** If this person signed up with an account, carry their edited details into it so they see them when they sign in. */
function syncAccount(m: Member) {
  try {
    const list = JSON.parse(localStorage.getItem("ippms_accounts") || "[]") as { id: string }[];
    const i = list.findIndex((a) => a.id.toLowerCase() === m.id.toLowerCase());
    if (i < 0) return;
    const parts = m.name.trim().split(/\s+/);
    const surname = parts.length > 1 ? parts[parts.length - 1] : parts[0] ?? "";
    const firstName = parts.length > 1 ? parts.slice(0, -1).join(" ") : parts[0] ?? "";
    list[i] = { ...list[i], firstName, surname, phone: m.phone, email: m.email, ...(m.dob ? { dob: m.dob } : {}) } as typeof list[number];
    localStorage.setItem("ippms_accounts", JSON.stringify(list));
  } catch { /* ignore */ }
}

// ---------------- changes ----------------
/** Adds or updates one person. `sync:false` is used when the change came from the member's own record. */
export function upsertMember(m: Partial<Member> & { id: string }, opts: { sync?: boolean } = {}) {
  const all = readAll();
  const i = all.findIndex((x) => x.id.toLowerCase() === m.id.toLowerCase());
  const base: Member = i >= 0 ? all[i] : { id: m.id, name: "", phone: "", email: "", party: null, county: null, source: "Self sign-up", updated: "" };
  const next: Member = { ...base, ...m, updated: new Date().toISOString() };
  if (i >= 0) all[i] = next; else all.unshift(next);
  writeAll(all);
  if (opts.sync) syncMembershipRecord(next);
}

/** Admin bulk change. Returns the previous records so the change can be undone. */
export function bulkSetParty(ids: string[], party: string | null): Member[] {
  const set = new Set(ids);
  const all = readAll();
  const previous: Member[] = [];
  const next = all.map((m) => {
    if (!set.has(m.id)) return m;
    previous.push(m);
    const changed: Member = { ...m, party, source: "Admin", updated: new Date().toISOString() };
    syncMembershipRecord(changed);
    return changed;
  });
  writeAll(next);
  logAudit(party ? `Set party to ${party}` : "Unregistered (removed from party)", ids.length);
  return previous;
}

// ---- party registration fields changed for many members at once ----
export const BULK_FIELDS = ["party", "county", "constituency", "ward", "pollingCentre"] as const;
export type BulkField = (typeof BULK_FIELDS)[number];
export type BulkPatch = Partial<Record<BulkField, string>>;

/** What actually changes for one person. Blank fields are left alone. Moving someone to a different county, constituency
 *  or ward clears the levels below it (unless new values were chosen), because the old ones no longer belong there. */
export function bulkChanges(m: Member, patch: BulkPatch): Partial<Pick<Member, BulkField>> {
  const out: Partial<Pick<Member, BulkField>> = {};
  let moved = false;          // true once a higher location level has changed
  for (const k of BULK_FIELDS) {
    const old = m[k] || null;
    const next = patch[k] || (k !== "party" && moved ? null : old);
    if (next === old) continue;
    out[k] = next;
    if (k !== "party") moved = true;
  }
  return out;
}

/** Applies the patch to the chosen people. Returns the previous records of those who changed, so it can be undone. */
export function bulkUpdateMembers(ids: string[], patch: BulkPatch): Member[] {
  const set = new Set(ids);
  const previous: Member[] = [];
  const next = readAll().map((m) => {
    if (!set.has(m.id)) return m;
    const diff = bulkChanges(m, patch);
    if (!Object.keys(diff).length) return m;
    previous.push(m);
    const changed: Member = { ...m, ...diff, source: "Admin", updated: new Date().toISOString() };
    syncMembershipRecord(changed);
    return changed;
  });
  writeAll(next);
  logAudit(`Bulk edit: ${BULK_FIELDS.filter((k) => patch[k]).map((k) => `${k} → ${patch[k]}`).join(", ")}`, previous.length);
  return previous;
}

/** Admin edit of one person's attributes. Returns the previous record (for Undo), or null if not found. */
export function updateMember(id: string, patch: Partial<Omit<Member, "id">>): Member | null {
  const all = readAll();
  const i = all.findIndex((m) => m.id === id);
  if (i < 0) return null;
  const prev = all[i];
  const next: Member = { ...prev, ...patch, source: "Admin", updated: new Date().toISOString() };
  all[i] = next;
  writeAll(all);
  syncMembershipRecord(next);
  syncAccount(next);
  const changed = (Object.keys(patch) as (keyof Member)[]).filter((k) => JSON.stringify(prev[k] ?? null) !== JSON.stringify(next[k] ?? null));
  logAudit(`Edited ${next.name} (${next.id}): ${changed.join(", ") || "no changes"}`, 1);
  return prev;
}

export function restoreMembers(previous: Member[]) {
  const byId = new Map(previous.map((m) => [m.id, m]));
  const next = readAll().map((m) => {
    const p = byId.get(m.id);
    if (!p) return m;
    syncMembershipRecord(p);
    syncAccount(p);
    return p;
  });
  writeAll(next);
  logAudit("Undid the last bulk change", previous.length);
}

export function resetMembersToDemo() { localStorage.removeItem(KEY); emit(); }

// ---------------- audit log (now part of the shared activity log) ----------------
export interface AuditEntry { when: string; action: string; count: number }
export function logAudit(action: string, count: number) {
  logActivity({ category: "Members (admin)", action, count, detail: `${count} member${count === 1 ? "" : "s"}` });
}
export function useAudit(): AuditEntry[] {
  const all = useActivity();
  return useMemo(() => all.filter((e) => e.category === "Members (admin)" && !e.demo).slice(0, 20).map((e) => ({ when: e.when, action: e.action, count: e.count ?? 1 })), [all]);
}
