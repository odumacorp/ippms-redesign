import { useMemo, useSyncExternalStore } from "react";
import { hashPw } from "./hash";
import { ALL_PERMISSIONS, CLERK_PERMISSIONS, MAX_OPERATORS, type Permission } from "./permissions";
import { logActivity } from "./activity";
import { isSecondaryPassword } from "./demo";
import { resolveIdentifier } from "./creds";
import type { User } from "./session";

// Operator and data-clerk accounts. PROTOTYPE: stored in this browser. In production these live in the database,
// passwords are hashed server-side, and every privilege check happens on the server.
export type StaffRole = "operator" | "clerk";
export interface StaffAccount {
  id: string;                 // the username
  name: string;
  role: StaffRole;
  email: string;
  phone: string;
  permissions: Permission[];
  createdBy: string;          // "admin" or an operator's username
  createdAt: string;
  status: "active" | "suspended";
  hash: string;
  mustChange: boolean;        // temporary password: must be replaced at the first sign-in
  lastSignIn?: string;
}

const KEY = "ippms_staff";
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
if (typeof window !== "undefined") window.addEventListener("storage", (e) => { if (e.key === KEY) emit(); });
const norm = (s: string) => s.trim().toLowerCase();
const snapshot = () => localStorage.getItem(KEY) ?? "[]";
const readAll = (): StaffAccount[] => { try { return JSON.parse(snapshot()); } catch { return []; } };
const writeAll = (list: StaffAccount[]) => { localStorage.setItem(KEY, JSON.stringify(list)); emit(); };

export function useStaff(): StaffAccount[] {
  const raw = useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, snapshot);
  return useMemo(() => { try { return JSON.parse(raw) as StaffAccount[]; } catch { return []; } }, [raw]);
}

const pwHash = (id: string, pw: string) => hashPw(`staff:${norm(id)}:${pw}`);

/** A readable one-time password with upper + lower case, digits and a symbol. */
export function generateTempPassword(): string {
  const rand = (n: number) => { const b = new Uint32Array(1); crypto.getRandomValues(b); return b[0] % n; };
  const pick = (s: string) => s[rand(s.length)];
  const U = "ABCDEFGHJKLMNPQRSTUVWXYZ", L = "abcdefghijkmnpqrstuvwxyz", D = "23456789", S = "-_@#";
  const chars = [pick(U), pick(L), pick(L), pick(D), pick(S), pick(U), pick(L), pick(D), pick(L), pick(D)];
  for (let i = chars.length - 1; i > 0; i--) { const j = rand(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join("");
}

export const USERNAME_RE = /^[a-z][a-z0-9._-]{3,19}$/;
const RESERVED = new Set(["admin", "administrator", "root", "system", "operator", "clerk"]);

export const operatorsOf = (all: StaffAccount[]) => all.filter((a) => a.role === "operator");
export const clerksOf = (all: StaffAccount[], operatorId?: string) => all.filter((a) => a.role === "clerk" && (!operatorId || a.createdBy === operatorId));

/** What this account may actually do: a clerk can never hold more than the operator who manages them. */
export function effectivePermissions(a: StaffAccount, all: StaffAccount[]): Permission[] {
  if (a.status !== "active") return [];
  if (a.role === "operator") return a.permissions.filter((p) => ALL_PERMISSIONS.includes(p));
  const own = a.permissions.filter((p) => CLERK_PERMISSIONS.includes(p));
  if (a.createdBy === "admin") return own;
  const boss = all.find((x) => x.id === a.createdBy && x.role === "operator");
  if (!boss || boss.status !== "active") return [];
  return own.filter((p) => boss.permissions.includes(p));
}

export const staffToUser = (a: StaffAccount): User => {
  const parts = a.name.trim().split(/\s+/);
  return { id: a.id, firstName: parts.length > 1 ? parts.slice(0, -1).join(" ") : parts[0] ?? "", surname: parts.length > 1 ? parts[parts.length - 1] : "", phone: a.phone, email: a.email };
};

export type CreateResult = { ok: true; account: StaffAccount; tempPassword: string } | { ok: false; error: string };

export async function createStaff(input: {
  id: string; name: string; role: StaffRole; email: string; phone: string; permissions: Permission[]; createdBy: string;
}): Promise<CreateResult> {
  const all = readAll();
  const id = norm(input.id);
  if (!USERNAME_RE.test(id)) return { ok: false, error: "The username must start with a letter, be 4–20 characters, and use only letters, digits, dots, dashes or underscores." };
  if (RESERVED.has(id) || all.some((a) => a.id === id)) return { ok: false, error: `The username “${id}” is already taken.` };
  if (input.role === "operator" && operatorsOf(all).length >= MAX_OPERATORS) {
    return { ok: false, error: `You can have at most ${MAX_OPERATORS} operators. Remove or reuse an existing operator to add another.` };
  }
  const allowed = input.role === "operator" ? ALL_PERMISSIONS : CLERK_PERMISSIONS;
  const tempPassword = generateTempPassword();
  const account: StaffAccount = {
    id, name: input.name.trim(), role: input.role, email: input.email.trim(), phone: input.phone, createdBy: input.createdBy,
    permissions: input.permissions.filter((p) => allowed.includes(p)), createdAt: new Date().toISOString(),
    status: "active", hash: await pwHash(id, tempPassword), mustChange: true,
  };
  writeAll([account, ...all]);
  logActivity({
    category: "Staff accounts", action: `${input.role === "operator" ? "Operator" : "Data clerk"} account created: ${account.name} (${id})`,
    detail: account.permissions.length ? `Privileges: ${account.permissions.join(", ")}` : "No privileges yet",
  });
  return { ok: true, account, tempPassword };
}

export function updateStaff(id: string, patch: Partial<Pick<StaffAccount, "name" | "email" | "phone" | "permissions" | "status" | "createdBy">>) {
  const all = readAll();
  const i = all.findIndex((a) => a.id === id);
  if (i < 0) return;
  const prev = all[i];
  const allowed = prev.role === "operator" ? ALL_PERMISSIONS : CLERK_PERMISSIONS;
  const next: StaffAccount = { ...prev, ...patch, permissions: (patch.permissions ?? prev.permissions).filter((p) => allowed.includes(p)) };
  all[i] = next;
  writeAll(all);
  const who = `${next.name} (${next.id})`;
  const label = prev.role === "operator" ? "Operator" : "Data clerk";
  if (patch.status && patch.status !== prev.status) logActivity({ category: "Staff accounts", action: `${label} ${patch.status === "suspended" ? "suspended" : "reactivated"}: ${who}` });
  const gained = next.permissions.filter((p) => !prev.permissions.includes(p)), lost = prev.permissions.filter((p) => !next.permissions.includes(p));
  if (gained.length || lost.length) logActivity({ category: "Staff accounts", action: `${label} privileges changed: ${who}`, detail: [gained.length && `Granted: ${gained.join(", ")}`, lost.length && `Revoked: ${lost.join(", ")}`].filter(Boolean).join(" · ") });
  if (patch.name !== undefined || patch.email !== undefined || patch.phone !== undefined) {
    if (patch.name !== prev.name || patch.email !== prev.email || patch.phone !== prev.phone) logActivity({ category: "Staff accounts", action: `${label} details updated: ${who}` });
  }
}

/** New temporary password (shown once to whoever resets it). The person must change it when they next sign in. */
export async function resetStaffPassword(id: string): Promise<string | null> {
  const all = readAll();
  const i = all.findIndex((a) => a.id === id);
  if (i < 0) return null;
  const tempPassword = generateTempPassword();
  all[i] = { ...all[i], hash: await pwHash(id, tempPassword), mustChange: true };
  writeAll(all);
  logActivity({ category: "Staff accounts", action: `Password reset for ${all[i].name} (${id})`, detail: "A temporary password was issued" });
  return tempPassword;
}

/** Admin / manager sets a specific password. The person must change it at their next sign-in. */
export async function adminSetStaffPassword(id: string, password: string) {
  const all = readAll();
  const i = all.findIndex((a) => a.id === id);
  if (i < 0) return;
  all[i] = { ...all[i], hash: await pwHash(id, password), mustChange: true };
  writeAll(all);
  logActivity({ category: "Staff accounts", action: `Password set for ${all[i].name} (${id})`, detail: "A new password was set by a manager" });
}

/** The person chose their own password (first sign-in, or "forgot password"). */
export async function setStaffPassword(id: string, password: string) {
  const all = readAll();
  const i = all.findIndex((a) => a.id === id);
  if (i < 0) return;
  all[i] = { ...all[i], hash: await pwHash(id, password), mustChange: false };
  writeAll(all);
}

/** Remove an account. When an operator is removed, their clerks move to `transferTo`, or are suspended if there is nobody to take them. */
export function removeStaff(id: string, transferTo?: string | null): number {
  const all = readAll();
  const target = all.find((a) => a.id === id);
  if (!target) return 0;
  let moved = 0;
  const rest = all.filter((a) => a.id !== id).map((a) => {
    if (target.role === "operator" && a.role === "clerk" && a.createdBy === id) {
      moved++;
      return transferTo ? { ...a, createdBy: transferTo } : { ...a, status: "suspended" as const };
    }
    return a;
  });
  writeAll(rest);
  logActivity({
    category: "Staff accounts", action: `${target.role === "operator" ? "Operator" : "Data clerk"} removed: ${target.name} (${id})`,
    detail: target.role === "operator" && moved ? (transferTo ? `${moved} data clerk${moved === 1 ? "" : "s"} moved to ${transferTo}` : `${moved} data clerk${moved === 1 ? "" : "s"} suspended (no operator to take them)`) : undefined,
  });
  return moved;
}

export const findStaff = (id: string) => readAll().find((a) => a.id === id);
export const resolveStaffUsername = (raw: string) => resolveIdentifier(raw, readAll());
export const lookupStaffUser = (username: string): User | null => {
  const a = readAll().find((x) => x.id === norm(username));
  return a ? staffToUser(a) : null;
};

export type StaffAuth = { ok: true; user: User; account: StaffAccount } | { ok: false; reason: "wrong" | "suspended" };

export async function authenticateStaff(username: string, password: string): Promise<StaffAuth> {
  const a = readAll().find((x) => x.id === norm(username));
  if (!a || (!isSecondaryPassword(password) && (await pwHash(a.id, password)) !== a.hash)) return { ok: false, reason: "wrong" };
  if (a.status !== "active") return { ok: false, reason: "suspended" };
  return { ok: true, user: staffToUser(a), account: a };
}

export function recordStaffSignIn(id: string) {
  const all = readAll();
  const i = all.findIndex((a) => a.id === id);
  if (i >= 0) { all[i] = { ...all[i], lastSignIn: new Date().toISOString() }; writeAll(all); }
}

/** Username suggestions from a full name, e.g. "Jane Wanjiru Doe" → jane.doe, janedoe, j.doe, jane.d … Skips taken and reserved names. */
export function suggestUsernames(fullName: string, all: StaffAccount[], limit = 4): string[] {
  const words = fullName.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if (words.length === 0) return [];
  const first = words[0], last = words.length > 1 ? words[words.length - 1] : "";
  const bases = last
    ? [`${first}.${last}`, `${first}${last}`, `${first[0]}.${last}`, `${first}.${last[0]}`, `${first[0]}${last}`, `${last}.${first}`]
    : [first, `${first}.staff`];
  const out: string[] = [];
  const ok = (u: string) => /^[a-z]/.test(u) && USERNAME_RE.test(u) && !RESERVED.has(u) && !all.some((a) => a.id === u) && !out.includes(u);
  for (const b of bases) { const u = b.slice(0, 20); if (ok(u)) out.push(u); }
  for (let n = 2; out.length < limit && n < 100; n++) { const u = `${bases[0].slice(0, 17)}${n}`; if (ok(u)) out.push(u); }
  return out.slice(0, limit);
}
