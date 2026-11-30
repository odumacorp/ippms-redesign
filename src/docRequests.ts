import { useMemo, useSyncExternalStore } from "react";
import { readUser } from "./session";

// Persisted document requests, one list per signed-in person. File *names/sizes* are stored
// (a browser can't keep the File itself in localStorage).
export interface DocRequest {
  ref: string;
  date: string;
  status: "Draft" | "Submitted";
  total: number;
  lines: { document: string; target: string; pages: number; fileName: string; fileSize: number }[];
}

const key = () => `ippms_doc_requests:${readUser().id}`;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function addDocRequest(r: DocRequest) {
  const all: DocRequest[] = JSON.parse(localStorage.getItem(key()) || "[]");
  localStorage.setItem(key(), JSON.stringify([r, ...all]));
  emit();
}
export function useDocRequests(): DocRequest[] {
  const raw = useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => localStorage.getItem(key()));
  return useMemo(() => (raw ? (JSON.parse(raw) as DocRequest[]) : []), [raw]);
}
export function nextDocRef(count: number) {
  return `DR-${new Date().getFullYear()}-${String(count + 1).padStart(4, "0")}`;
}
