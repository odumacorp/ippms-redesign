import { useMemo, useSyncExternalStore } from "react";
import { displayName, membershipKey, readUser } from "./session";
import { upsertMember } from "./members";
import { logActivity } from "./activity";

// Tiny persisted store (localStorage), one record per signed-in person, so approval shows up on every page.
export interface Membership {
  party: string;
  status: "Approved";
  approvedOn: string;
  ref: string;
  county: string; constituency: string; ward: string; pollingCentre: string;
}

const key = () => membershipKey(readUser().id);
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function setMembership(m: Membership | null) {
  let prevParty: string | null = null;
  try { prevParty = JSON.parse(localStorage.getItem(key()) || "null")?.party ?? null; } catch { /* none */ }
  if (m) localStorage.setItem(key(), JSON.stringify(m)); else localStorage.removeItem(key());
  emit();
  logActivity({
    category: "Membership", action: m ? `Registered with ${m.party}` : `Resigned from ${prevParty ?? "their party"}`,
    detail: m ? [m.county, m.constituency, m.ward].filter(Boolean).join(" › ") : undefined,
  });
  // keep the admin's Members list in step with what the member just did
  const u = readUser();
  upsertMember({ id: u.id, name: displayName(u), phone: u.phone, email: u.email, party: m?.party ?? null, county: m?.county ?? null, constituency: m?.constituency ?? null, ward: m?.ward ?? null, pollingCentre: m?.pollingCentre ?? null, source: "Member registration" });
}

export function useMembership(): Membership | null {
  const raw = useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    () => localStorage.getItem(key()),
  );
  return useMemo(() => (raw ? (JSON.parse(raw) as Membership) : null), [raw]);
}
