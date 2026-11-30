import { useMemo, useSyncExternalStore } from "react";
import { displayName, readUser } from "./session";

// Append-only activity log. PROTOTYPE: kept in this browser (localStorage), newest first, capped at MAX entries,
// and seeded once with sample history so the page isn't empty. In the real system this is a server-side,
// append-only audit trail (who / what / when / IP / device) that admins can read but never edit or delete.
export const CATEGORIES = ["Sign-in", "Account", "Membership", "Members (admin)", "Bulk registration", "Staff accounts", "Branding", "Applications", "Security"] as const;
export type Category = (typeof CATEGORIES)[number];
export type Outcome = "success" | "failure" | "info";
export type ActorRole = "member" | "admin" | "operator" | "clerk" | "anonymous" | "system";

export interface ActivityEntry {
  id: string;
  when: string;          // ISO date-time
  actor: string;         // display name (or the username that was typed, for failed sign-ins)
  actorId: string;
  role: ActorRole;
  category: Category;
  action: string;
  detail?: string;
  outcome: Outcome;
  count?: number;        // how many people an admin action touched
  demo?: boolean;        // sample history
}

const KEY = "ippms_activity";
const MAX = 1000;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
if (typeof window !== "undefined") window.addEventListener("storage", (e) => { if (e.key === KEY) emit(); });

// ---------------- sample history ----------------
function rng(seed: number) {
  return () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const FIRST = ["Wanjiru", "Otieno", "Achieng", "Kamau", "Njeri", "Mwangi", "Akinyi", "Kiprop", "Chebet", "Mutua", "Wambui", "Ochieng"];
const LAST = ["Mwangi", "Odhiambo", "Kariuki", "Wekesa", "Njoroge", "Cheruiyot", "Mutiso", "Ndungu", "Owino", "Kimani"];
const PARTIES = ["Orange Democratic Movement (ODM)", "Jubilee Party", "United Democratic Alliance (UDA)", "Wiper Democratic Movement-Kenya (WDM-K)", "FORD-Kenya"];
const COUNTIES = ["Nairobi", "Kiambu", "Nakuru", "Kisumu", "Mombasa", "Machakos"];

function seedEntries(): ActivityEntry[] {
  const r = rng(20261129);
  const pick = <T,>(a: readonly T[]): T => a[Math.floor(r() * a.length)];
  const people = Array.from({ length: 14 }, () => ({ name: `${pick(FIRST)} ${pick(LAST)}`, id: String(30000000 + Math.floor(r() * 9000000)) }));
  const admin = { name: "System Administrator", id: "admin" };
  type Make = () => Omit<ActivityEntry, "id" | "when" | "demo">;
  const makers: [number, Make][] = [
    [22, () => { const p = pick(people); return { actor: p.name, actorId: p.id, role: "member", category: "Sign-in", action: "Signed in", detail: "Password + one-time code", outcome: "success" }; }],
    [7, () => { const p = pick(people); return { actor: p.id, actorId: p.id, role: "anonymous", category: "Sign-in", action: "Sign-in failed", detail: "Wrong username or password", outcome: "failure" }; }],
    [5, () => ({ actor: admin.name, actorId: admin.id, role: "admin", category: "Sign-in", action: "Administrator signed in", detail: "Password + one-time code", outcome: "success" })],
    [8, () => { const p = pick(people); return { actor: p.name, actorId: p.id, role: "member", category: "Membership", action: `Registered with ${pick(PARTIES)}`, detail: pick(COUNTIES), outcome: "success" }; }],
    [4, () => { const p = pick(people); return { actor: p.name, actorId: p.id, role: "member", category: "Account", action: "Account created", detail: "National ID sign-up via SMS code", outcome: "success" }; }],
    [3, () => { const p = pick(people); return { actor: p.name, actorId: p.id, role: "member", category: "Applications", action: "Clearance requested", detail: `${pick(PARTIES)} → ${pick(PARTIES)}`, outcome: "success" }; }],
    [6, () => { const n = 1 + Math.floor(r() * 9); return { actor: admin.name, actorId: admin.id, role: "admin", category: "Members (admin)", action: `Set party to ${pick(PARTIES)}`, detail: `${n} member${n === 1 ? "" : "s"}`, count: n, outcome: "success" }; }],
    [5, () => { const p = pick(people); return { actor: admin.name, actorId: admin.id, role: "admin", category: "Members (admin)", action: `Edited ${p.name} (${p.id}): phone, email`, detail: "1 member", count: 1, outcome: "success" }; }],
    [3, () => { const a = 5 + Math.floor(r() * 20); return { actor: admin.name, actorId: admin.id, role: "admin", category: "Bulk registration", action: `Bulk registration verified: ${a} registered, ${Math.floor(r() * 3)} failed`, detail: "Enrollment drive · unique OTP", outcome: "success" }; }],
    [1, () => ({ actor: admin.name, actorId: admin.id, role: "admin", category: "Branding", action: "Branding updated", detail: "appName, logo", outcome: "success" })],
    [3, () => { const p = pick(people); return { actor: p.name, actorId: p.id, role: "member", category: "Security", action: "Blocked: tried to open an admin-only page", detail: "/admin/members", outcome: "failure" }; }],
  ];
  const total = makers.reduce((s, [w]) => s + w, 0);
  const now = Date.now();
  const out: ActivityEntry[] = [];
  for (let i = 0; i < 80; i++) {
    let x = r() * total; let make = makers[0][1];
    for (const [w, m] of makers) { if ((x -= w) < 0) { make = m; break; } }
    const days = Math.floor(Math.pow(r(), 1.5) * 30);
    const when = new Date(now - days * 864e5 - Math.floor(r() * 14 * 36e5) - 60000).toISOString();
    out.push({ ...make(), id: `ev_demo_${i}`, when, demo: true });
  }
  return out.sort((a, b) => b.when.localeCompare(a.when));
}

// ---------------- storage ----------------
function snapshot(): string {
  let raw = localStorage.getItem(KEY);
  if (!raw) { raw = JSON.stringify(seedEntries()); try { localStorage.setItem(KEY, raw); } catch { /* storage full: still show the sample */ } }
  return raw;
}
const readAll = (): ActivityEntry[] => JSON.parse(snapshot());

export function useActivity(): ActivityEntry[] {
  const raw = useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, snapshot);
  return useMemo(() => JSON.parse(raw) as ActivityEntry[], [raw]);
}

/** Record something that happened. The actor defaults to whoever is signed in right now. */
export function logActivity(e: {
  category: Category; action: string; detail?: string; outcome?: Outcome; count?: number;
  actor?: string; actorId?: string; role?: ActorRole;
}) {
  try {
    const role = (sessionStorage.getItem("ippms_role") as ActorRole | null) ?? "anonymous";
    const u = readUser();
    const entry: ActivityEntry = {
      id: `ev_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
      when: new Date().toISOString(),
      actor: e.actor ?? (role === "anonymous" ? "Not signed in" : displayName(u)),
      actorId: e.actorId ?? (role === "anonymous" ? "" : u.id),
      role: e.role ?? role,
      category: e.category, action: e.action, detail: e.detail, outcome: e.outcome ?? "success", count: e.count,
    };
    localStorage.setItem(KEY, JSON.stringify([entry, ...readAll()].slice(0, MAX)));
    emit();
  } catch { /* logging must never break the thing being logged */ }
}
