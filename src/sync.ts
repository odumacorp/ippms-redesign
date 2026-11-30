// DEV-ONLY shared storage. The prototype keeps everything in localStorage, which is separate for every browser profile.
// When the dev server is running, this mirrors every "ippms_*" key to a file on disk (.data/store.json) through
// /__store, so accounts created in one browser or profile exist in all of them. On a static host (GitHub Pages)
// there is no /__store, so it quietly does nothing and data stays per-browser.
const ENDPOINT = `${import.meta.env.BASE_URL}__store`;
const SKIP = new Set(["ippms_nav_collapsed"]);
const synced = (k: string | null): k is string => !!k && k.startsWith("ippms_") && !SKIP.has(k);

const proto = Storage.prototype;
const rawSet = proto.setItem, rawRemove = proto.removeItem;
let applying = false, enabled = false, rev = -1, timer: number | undefined;
const pendingSet = new Map<string, string>(), pendingDel = new Set<string>();

function setLocal(k: string, v: string | null) {
  applying = true;
  try { v === null ? rawRemove.call(localStorage, k) : rawSet.call(localStorage, k, v); } finally { applying = false; }
}

function schedule() { if (enabled) { clearTimeout(timer); timer = window.setTimeout(flush, 250); } }
async function flush() {
  if (!pendingSet.size && !pendingDel.size) return;
  const set = Object.fromEntries(pendingSet), del = [...pendingDel];
  pendingSet.clear(); pendingDel.clear();
  try {
    const r = await fetch(ENDPOINT, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ set, del }) });
    if (r.ok) rev = (await r.json()).rev;
  } catch { for (const [k, v] of Object.entries(set)) pendingSet.set(k, v); del.forEach((k) => pendingDel.add(k)); }
}

// Anything the app writes to an ippms_ key is queued for the server.
proto.setItem = function (this: Storage, k: string, v: string) {
  rawSet.call(this, k, v);
  if (this === localStorage && !applying && synced(k)) { pendingDel.delete(k); pendingSet.set(k, String(v)); schedule(); }
};
proto.removeItem = function (this: Storage, k: string) {
  rawRemove.call(this, k);
  if (this === localStorage && !applying && synced(k)) { pendingSet.delete(k); pendingDel.add(k); schedule(); }
};

const byId = (s: string): Record<string, unknown>[] | null => {
  try { const a = JSON.parse(s); return Array.isArray(a) && a.every((x) => x && typeof x === "object" && "id" in x) ? a : null; } catch { return null; }
};

/** Load the shared data once before the app starts. Returns false when there is no shared store (static hosting). */
export async function initSync(): Promise<boolean> {
  try {
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 1500);
    const r = await fetch(ENDPOINT, { signal: ctl.signal, cache: "no-store" }); clearTimeout(t);
    if (!r.ok || !(r.headers.get("content-type") ?? "").includes("json")) return false;
    const server = (await r.json()) as { rev: number; data: Record<string, string> };
    rev = server.rev;
    for (const [k, sv] of Object.entries(server.data)) {
      const lv = localStorage.getItem(k);
      let merged = sv;
      if (lv !== null && lv !== sv) {                       // both sides have it: lists of records are combined, anything else takes the shared copy
        const a = byId(sv), b = byId(lv);
        if (a && b) { const ids = new Set(a.map((x) => String(x.id))); merged = JSON.stringify([...a, ...b.filter((x) => !ids.has(String(x.id)))]); }
      }
      if (merged !== lv) setLocal(k, merged);
      if (merged !== sv) pendingSet.set(k, merged);
    }
    for (let i = 0; i < localStorage.length; i++) {          // things this browser has that the server doesn't know yet
      const k = localStorage.key(i);
      if (synced(k) && !(k in server.data)) pendingSet.set(k, localStorage.getItem(k) ?? "");
    }
    enabled = true;
    await flush();
    window.setInterval(poll, 3000);
    return true;
  } catch { return false; }
}

// Pick up changes made in other browsers / profiles.
async function poll() {
  if (!enabled || pendingSet.size || pendingDel.size || document.hidden) return;
  try {
    const r = await fetch(ENDPOINT, { cache: "no-store" });
    if (!r.ok) return;
    const server = (await r.json()) as { rev: number; data: Record<string, string> };
    if (server.rev === rev || pendingSet.size || pendingDel.size) return;
    rev = server.rev;
    const changed: string[] = [];
    for (const [k, v] of Object.entries(server.data)) if (localStorage.getItem(k) !== v) { setLocal(k, v); changed.push(k); }
    for (let i = localStorage.length - 1; i >= 0; i--) { const k = localStorage.key(i); if (synced(k) && !(k in server.data)) { setLocal(k, null); changed.push(k); } }
    changed.forEach((k) => window.dispatchEvent(new StorageEvent("storage", { key: k })));   // lets open pages re-read
  } catch { /* server stopped: keep working locally */ }
}
