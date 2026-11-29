import { useSyncExternalStore } from "react";

// Persisted list of document requests. File *names/sizes* are stored (a browser can't persist the File itself in localStorage).
export interface DocRequest {
  ref: string;
  date: string;
  status: "Draft" | "Submitted";
  total: number;
  lines: { document: string; target: string; pages: number; fileName: string; fileSize: number }[];
}

const KEY = "ippms_doc_requests";
const listeners = new Set<() => void>();
let cache = localStorage.getItem(KEY);

function emit() { cache = localStorage.getItem(KEY); listeners.forEach((l) => l()); }

export function addDocRequest(r: DocRequest) {
  const all: DocRequest[] = cache ? JSON.parse(cache) : [];
  localStorage.setItem(KEY, JSON.stringify([r, ...all]));
  emit();
}
export function useDocRequests(): DocRequest[] {
  const raw = useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => cache);
  return raw ? (JSON.parse(raw) as DocRequest[]) : [];
}
export function nextDocRef(count: number) {
  return `DR-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}`;
}
