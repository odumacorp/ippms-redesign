import { useSyncExternalStore } from "react";

// Tiny persisted store so approval shows up on every page (localStorage-backed).
export interface Membership {
  party: string;
  status: "Approved";
  approvedOn: string;
  ref: string;
  county: string; constituency: string; ward: string; pollingCentre: string;
}

const KEY = "ippms_membership";
const listeners = new Set<() => void>();
let cache: string | null = localStorage.getItem(KEY);

function emit() { cache = localStorage.getItem(KEY); listeners.forEach((l) => l()); }

export function setMembership(m: Membership | null) {
  if (m) localStorage.setItem(KEY, JSON.stringify(m)); else localStorage.removeItem(KEY);
  emit();
}

export function useMembership(): Membership | null {
  const raw = useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    () => cache,
  );
  return raw ? (JSON.parse(raw) as Membership) : null;
}
