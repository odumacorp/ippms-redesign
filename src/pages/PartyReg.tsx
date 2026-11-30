import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Crumb, Field, ListPage, Combobox, Notice, EmptyState } from "./ui";
import { Icon } from "../icons";
import { useUser } from "../auth";
import { upperName } from "../session";
import { logActivity } from "../activity";

const ABBREVS = [
  { code: "SSC", name: "Symbols Slogans Colors" },
  { code: "PRD1", name: "Provisional Registration Documents 1" },
  { code: "PRD2", name: "Provisional Registration Documents 2" },
  { code: "FPRD", name: "Final Provisional Registration Documents" },
  { code: "NS", name: "Name Search" },
];

interface NsApp { ref: string; names: { abbrev: string; name: string }[]; date: string; status: "Pending" | "Approved" | "Rejected"; }

const readApps = (key: string): NsApp[] => { try { return JSON.parse(localStorage.getItem(key) || "[]"); } catch { return []; } };

export function MyApplications() {
  const u = useUser();
  const key = `ippms_ns_apps:${u.id}`;
  const loc = useLocation();
  const [apps, setApps] = useState<NsApp[]>(() => readApps(key));
  const [sent, setSent] = useState<string | null>((loc.state as { sent?: string } | null)?.sent ?? null);
  const hasDraft = !!localStorage.getItem(`ippms_ns_draft:${u.id}`);

  // follow saves made in another tab
  useEffect(() => {
    const h = (e: StorageEvent) => { if (e.key === key) setApps(readApps(key)); };
    window.addEventListener("storage", h);
    return () => window.removeEventListener("storage", h);
  }, [key]);

  return (
    <ListPage subtitle="Your party name search applications and the documents they lead to." title="My Name Search Applications" path="My Name Search Applications" actionLabel={hasDraft ? "Continue draft" : "New"} actionTo="/party-reg/make">
      {(q) => {
        const shown = apps.filter((a) => !q || [a.ref, a.status, a.date, ...a.names.map((n) => `${n.abbrev} ${n.name}`)].join(" ").toLowerCase().includes(q));
        return (
          <>
            {sent && <Notice kind="success" title="Application submitted" onClose={() => setSent(null)}>Your name search application <b>{sent}</b> is pending review.</Notice>}
            {hasDraft && <Notice kind="info" title="You have a draft application">Your proposed names were saved automatically. Use “Continue draft” to finish it.</Notice>}

            {apps.length === 0 ? (
              <EmptyState title="No name search applications" note="You have not submitted a name search application yet. Click “New” to propose party names." />
            ) : shown.length === 0 ? (
              <p className="muted" style={{ textAlign: "center", padding: 24, margin: 0 }}>No matches for “{q}”.</p>
            ) : (
              <table>
                <thead><tr><th>Ref</th><th>Proposed names</th><th>Date</th><th>Status</th></tr></thead>
                <tbody>
                  {shown.map((a) => (
                    <tr key={a.ref}>
                      <td className="mono">{a.ref}</td>
                      <td>{a.names.map((n, i) => <div key={i}><b className="mono">{n.abbrev}</b> {n.name}</div>)}</td>
                      <td>{a.date}</td>
                      <td><span className={`tag ${a.status === "Approved" ? "ok" : a.status === "Rejected" ? "err" : "warn"}`}>{a.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            <details className="learn" style={{ marginTop: 18, marginBottom: 0 }}>
              <summary>Application types</summary>
              <ul className="activity" style={{ padding: "0 18px 12px" }}>
                {ABBREVS.map((a) => <li key={a.code}><span className="at"><b>{a.code}</b><span>{a.name}</span></span></li>)}
              </ul>
            </details>
          </>
        );
      }}
    </ListPage>
  );
}

interface NsDraft { id: string; applicant: string; phone: string; email: string; names: { abbrev: string; name: string }[]; abbrev: string; name: string; savedAt?: string; }

export function MakeApplication() {
  const nav = useNavigate();
  const u = useUser();
  const draftKey = `ippms_ns_draft:${u.id}`;
  const appsKey = `ippms_ns_apps:${u.id}`;

  const fresh = (): NsDraft => ({ id: u.id, applicant: upperName(u), phone: u.phone, email: u.email, names: [], abbrev: "NS", name: "" });
  const stored = (() => { try { return JSON.parse(localStorage.getItem(draftKey) || "null") as NsDraft | null; } catch { return null; } })();
  const [d, setD] = useState<NsDraft>(() => ({ ...fresh(), ...(stored ?? {}) }));
  const [savedAt, setSavedAt] = useState<string | null>(stored?.savedAt ?? null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const touched = useRef(!!stored);

  const set = (patch: Partial<NsDraft>) => { touched.current = true; setD((x) => ({ ...x, ...patch })); };

  // autosave every change so a refresh or dev reload never loses the names
  useEffect(() => {
    if (!touched.current) return;
    try {
      const now = new Date().toISOString();
      localStorage.setItem(draftKey, JSON.stringify({ ...d, savedAt: now }));
      setSavedAt(now); setSaveFailed(false);
    } catch { setSaveFailed(true); }
  }, [d]);                              // eslint-disable-line react-hooks/exhaustive-deps

  function addName() {
    const name = d.name.trim();
    if (!name) { setError("Type a proposed party name first."); return; }
    if (d.names.some((n) => n.abbrev === d.abbrev && n.name.toLowerCase() === name.toLowerCase())) { setError(`“${name}” is already on the list.`); return; }
    setError(null);
    set({ names: [...d.names, { abbrev: d.abbrev, name }], name: "" });
  }

  function discard() {
    localStorage.removeItem(draftKey); touched.current = false;
    setD(fresh()); setSavedAt(null); setError(null);
  }

  function submit() {
    // a name typed but not yet added still counts
    const pending = d.name.trim();
    const names = pending && !d.names.some((n) => n.abbrev === d.abbrev && n.name.toLowerCase() === pending.toLowerCase())
      ? [...d.names, { abbrev: d.abbrev, name: pending }] : d.names;
    if (names.length === 0) { setError("Add at least one proposed name before submitting."); return; }

    // add to whatever is saved right now (another tab may have saved since this page loaded)
    const current = readApps(appsKey);
    const ref = `NS-${new Date().getFullYear()}-${String(current.length + 1).padStart(4, "0")}`;
    try { localStorage.setItem(appsKey, JSON.stringify([{ ref, names, date: new Date().toLocaleDateString("en-GB"), status: "Pending" } satisfies NsApp, ...current])); }
    catch { setError("Couldn't save the application: this browser's storage is full."); return; }

    logActivity({ category: "Applications", action: `Name search application submitted (${ref})`, detail: `${names.length} proposed name${names.length === 1 ? "" : "s"}` });
    localStorage.removeItem(draftKey); touched.current = false;
    nav("/party-reg/applications", { state: { sent: ref } });
  }

  const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

  return (
    <>
      <Crumb subtitle="Check whether your proposed party names are available." title="Make NAME SEARCH Application" path="Make NAME SEARCH Application" />

      {error && <Notice title="Please check your application" onClose={() => setError(null)}>{error}</Notice>}
      {saveFailed && <Notice kind="warning" title="Your draft couldn’t be saved">This browser’s storage is full, so recent changes may be lost.</Notice>}

      <div className="draftbar" aria-live="polite">
        {savedAt && !saveFailed
          ? <span><Icon name="check" size={14} stroke={3} /> Draft saved automatically · {fmtTime(savedAt)}</span>
          : <span className="muted">Changes are saved automatically as you type.</span>}
        {(touched.current || d.names.length > 0) && <button className="link" onClick={discard}>Discard draft</button>}
      </div>

      <div className="card">
        <div className="form-grid">
          <Field label="ID No / Passport" span={2}><input className="input" value={d.id} onChange={(e) => set({ id: e.target.value })} /></Field>
          <Field label="Applicant Names" span={2}><input className="input" value={d.applicant} onChange={(e) => set({ applicant: e.target.value })} /></Field>
          <Field label="Phone Number" span={2}><input className="input" value={d.phone} onChange={(e) => set({ phone: e.target.value })} /></Field>
          <Field label="Email" span={2}><input className="input" value={d.email} onChange={(e) => set({ email: e.target.value })} /></Field>
        </div>

        <div className="section-title" style={{ marginTop: 22 }}>Proposed name</div>
        <div className="toolbar">
          <Combobox value={d.abbrev} onChange={(v) => set({ abbrev: v })} clearable={false} width={130} options={ABBREVS.map((a) => a.code)} />
          <input className="input" style={{ maxWidth: 340 }} value={d.name} onChange={(e) => { set({ name: e.target.value }); setError(null); }} placeholder="Enter proposed party name" onKeyDown={(e) => e.key === "Enter" && addName()} />
          <button className="btn sm" onClick={addName}>Add Name</button>
        </div>

        <table style={{ marginTop: 8 }}>
          <thead><tr><th>Abbrev</th><th>Name</th><th></th></tr></thead>
          <tbody>
            {d.names.length === 0 && <tr><td colSpan={3} className="muted" style={{ textAlign: "center", padding: 20 }}>No names added yet.</td></tr>}
            {d.names.map((n, i) => (
              <tr key={i}><td className="mono">{n.abbrev}</td><td>{n.name}</td><td style={{ width: 60 }}><button className="iconbtn" aria-label={`Remove ${n.name}`} onClick={() => set({ names: d.names.filter((_, j) => j !== i) })}>×</button></td></tr>
            ))}
          </tbody>
        </table>

        <div className="toolbar" style={{ marginBottom: 0 }}>
          <button className="btn sm" onClick={submit}>Submit</button>
          <button className="btn ghost sm" onClick={() => nav("/party-reg/applications")}>Close (keeps your draft)</button>
        </div>
      </div>
      <button className="btn sm" style={{ width: "auto", marginTop: 16 }} onClick={() => nav("/party-reg/applications")}>Back</button>
    </>
  );
}
