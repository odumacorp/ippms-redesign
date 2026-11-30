import { useSyncExternalStore } from "react";

// PROTOTYPE: in-browser notifications keyed by recipient username ("admin" for the administrator).
// A real system would push these from the server (and may also email / SMS them).
export interface NoteDetail { label: string; from?: string; to?: string; }
export interface NoteChange { id: string; name: string; isNew?: boolean; fields: { key: string; label: string; from?: string; to?: string }[]; }
export interface AppNotification { changes?: NoteChange[]; details?: NoteDetail[]; linkLabel?: string; by?: string; id: string; to: string; title: string; body: string; link?: string; kind: "info" | "success" | "warning"; createdAt: string; read: boolean; }

const KEY = "ippms_notifications";
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const snapshot = () => localStorage.getItem(KEY) ?? "[]";
const readAll = (): AppNotification[] => { try { return JSON.parse(snapshot()); } catch { return []; } };
const writeAll = (l: AppNotification[]) => { try { localStorage.setItem(KEY, JSON.stringify(l.slice(0, 500))); } catch { /* storage full */ } emit(); };

if (typeof window !== "undefined") window.addEventListener("storage", (e) => { if (e.key === KEY) emit(); });

export function notify(to: string | string[], n: { title: string; body: string; link?: string; linkLabel?: string; kind?: AppNotification["kind"]; details?: NoteDetail[]; changes?: NoteChange[]; by?: string }) {
  const targets = [...new Set(Array.isArray(to) ? to : [to])].filter(Boolean);
  const now = new Date().toISOString();
  const fresh = targets.map((t) => { const id = `n_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`; return ({ id, to: t, title: n.title, body: n.body, changes: n.changes, link: n.link?.replace("{id}", id), linkLabel: n.linkLabel, details: n.details, by: n.by, kind: n.kind ?? "info", createdAt: now, read: false } as AppNotification); });
  writeAll([...fresh, ...readAll()]);
}

export function useNotifications(userId: string): AppNotification[] {
  const raw = useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, snapshot);
  try { return (JSON.parse(raw) as AppNotification[]).filter((n) => n.to === userId); } catch { return []; }
}
export const markRead = (id: string) => writeAll(readAll().map((n) => (n.id === id ? { ...n, read: true } : n)));
export const markAllRead = (userId: string) => writeAll(readAll().map((n) => (n.to === userId ? { ...n, read: true } : n)));
