import { useSyncExternalStore } from "react";
import { upsertMember } from "./members";
import { logActivity } from "./activity";
import { notify } from "./notifications";

// A data clerk's bulk registration does not register anyone by itself. It becomes a batch that the clerk's operator
// (or the administrator) must approve. PROTOTYPE: stored in this browser; enforce the approval rule on the server.
export interface BatchRow { nationalId: string; fullName: string; phone: string; email: string; party: string; }
export interface Batch {
  id: string; name: string; mode: "otp" | "attest"; rows: BatchRow[];
  submittedBy: { id: string; name: string }; managerId: string;      // managerId: the operator who manages the clerk, or "admin"
  submittedAt: string; status: "pending" | "approved" | "rejected";
  decidedBy?: { id: string; name: string }; decidedAt?: string; reason?: string;
  approvedIds?: string[];           // set when only some members were approved (partial approval); the rest were not registered
}

const KEY = "ippms_bulk_batches";
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const snapshot = () => localStorage.getItem(KEY) ?? "[]";
const readAll = (): Batch[] => { try { return JSON.parse(snapshot()); } catch { return []; } };
const writeAll = (l: Batch[]) => { localStorage.setItem(KEY, JSON.stringify(l)); emit(); };
if (typeof window !== "undefined") window.addEventListener("storage", (e) => { if (e.key === KEY) emit(); });

export function useBatches(): Batch[] {
  const raw = useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, snapshot);
  try { return JSON.parse(raw) as Batch[]; } catch { return []; }
}

/** Who may approve or reject: the administrator, or the operator who manages the clerk (with the "manage data clerks" privilege). */
export const canDecide = (b: Batch, role: string, userId: string, canManageClerks: boolean) =>
  role === "admin" || (role === "operator" && canManageClerks && b.managerId === userId);

export function submitBatch(input: { name: string; mode: "otp" | "attest"; rows: BatchRow[]; by: { id: string; name: string }; managerId: string }): Batch {
  const batch: Batch = { id: `b_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, name: input.name, mode: input.mode, rows: input.rows, submittedBy: input.by, managerId: input.managerId, submittedAt: new Date().toISOString(), status: "pending" };
  writeAll([batch, ...readAll()]);
  logActivity({ category: "Bulk registration", action: `Bulk registration submitted for approval: ${input.rows.length} members`, detail: input.name, count: input.rows.length, outcome: "info" });
  notify(input.managerId === "admin" ? ["admin"] : [input.managerId, "admin"], {
    title: "Bulk registration needs your approval",
    body: `${input.by.name} submitted “${input.name}” — ${input.rows.length} member${input.rows.length === 1 ? "" : "s"}.`,
    link: "/admin/approvals", linkLabel: "Open Approvals", kind: "warning",
  });
  return batch;
}

/** Approve (registers every row) or reject. Only the first decision counts. */
export function decideBatch(id: string, approve: boolean, by: { id: string; name: string }, reason?: string, approvedIds?: string[]): boolean {
  const all = readAll();
  const i = all.findIndex((b) => b.id === id);
  if (i < 0 || all[i].status !== "pending") return false;
  const b = all[i];
  const chosen = approve && approvedIds ? b.rows.filter((r) => approvedIds.includes(r.nationalId)) : b.rows;
  if (approve && chosen.length === 0) return false;
  const partial = approve && chosen.length < b.rows.length;
  if (approve) chosen.forEach((r) => upsertMember({ id: r.nationalId, name: r.fullName, phone: r.phone, email: r.email, party: r.party || null, source: "Bulk upload" }, { sync: true }));
  all[i] = { ...b, status: approve ? "approved" : "rejected", decidedBy: by, decidedAt: new Date().toISOString(), reason: reason?.trim() || undefined, approvedIds: partial ? chosen.map((r) => r.nationalId) : undefined };
  writeAll(all);
  logActivity({
    category: "Bulk registration", action: `Bulk registration ${approve ? "approved" : "rejected"}: ${b.name}`, count: approve ? chosen.length : 0,
    detail: `Submitted by ${b.submittedBy.name}${partial ? ` · ${chosen.length} of ${b.rows.length} approved` : ""}${reason?.trim() ? ` · Comment: ${reason.trim()}` : ""}`, outcome: approve ? "success" : "failure",
  });
  const others = [b.managerId, "admin"].filter((x) => x !== by.id);
  notify(b.submittedBy.id, approve
    ? { title: "Bulk registration approved", body: partial ? `${by.name} approved ${chosen.length} of ${b.rows.length} members in “${b.name}”. The rest were not registered.${reason?.trim() ? ` Comment: ${reason.trim()}` : ""}` : `${by.name} approved “${b.name}”. ${b.rows.length} member${b.rows.length === 1 ? " is" : "s are"} now registered.${reason?.trim() ? ` Comment: ${reason.trim()}` : ""}`, link: "/admin/approvals", linkLabel: "Open Approvals", kind: "success" }
    : { title: "Bulk registration rejected", body: `${by.name} rejected “${b.name}”.${reason?.trim() ? ` Comment: ${reason.trim()}` : ""}`, link: "/admin/approvals", linkLabel: "Open Approvals", kind: "warning" });
  // the other approver learns it is already handled
  notify(others, { title: `Bulk registration ${approve ? "approved" : "rejected"}`, body: `${by.name} ${approve ? "approved" : "rejected"} “${b.name}” from ${b.submittedBy.name}.`, link: "/admin/approvals", linkLabel: "Open Approvals", kind: "info" });
  return true;
}

/** Decide several batches at once. Returns how many were decided and how many members were registered. */
export function decideMany(ids: string[], approve: boolean, by: { id: string; name: string }, reason?: string) {
  let done = 0, members = 0;
  const before = readAll();
  for (const id of ids) {
    const b = before.find((x) => x.id === id);
    if (b && decideBatch(id, approve, by, reason)) { done++; if (approve) members += b.rows.length; }
  }
  return { done, members };
}
