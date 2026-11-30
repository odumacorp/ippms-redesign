import { useEffect, useRef, useState } from "react";
import { Crumb, Field, EmptyState, Combobox, Notice } from "./ui";
import { Icon } from "../icons";
import { useUser } from "../auth";
import { processImage } from "../branding";
import { logActivity } from "../activity";

const POSTAL_CODES: [string, string][] = [
  ["00000", "NOT KNOWN"], ["00100", "NAIROBI GPO"], ["00101", "JAMIA"], ["00102", "STATE LAW OFFICE-SHERIA HSE"],
  ["00200", "CITY SQUARE"], ["00202", "KENYATTA HOSPITAL"], ["00204", "ATHI RIVER"], ["00205", "MAGADI"],
  ["00206", "KISERIAN"], ["00207", "NAMANGA"], ["00208", "NGONG HILLS"], ["00209", "LOITOKITOK"],
  ["00216", "GITHUNGURI"], ["00217", "LIMURU"], ["00218", "NGECHA"], ["00219", "KARURI"],
  ["00220", "KIJABE"], ["00221", "MATATHIA"], ["00222", "UPLANDS"], ["00223", "KAGWE"], ["00227", "KINALE / KINARI"],
  ["20100", "NAKURU"], ["30100", "ELDORET"], ["40100", "KISUMU"], ["50100", "KAKAMEGA"], ["80100", "MOMBASA"],
];
const ELECTIONS = ["2027 General Election", "By-Election"];
const POSITIONS = ["President", "Governor", "Senator", "Member of Parliament", "Woman Representative", "Member of County Assembly"];
const SYMBOLS = ["🌳", "⭐", "🔑", "☀️", "🚜", "🐘", "🦁", "📚", "⚽", "🔨", "🌻", "🚲", "🕊️", "🏠", "💡"];
const SLOTS = 5;

interface IndApp { ref: string; election: string; position: string; symbols: string[]; date: string; status: "Pending" | "Approved" | "Rejected"; }

/** Everything on the form. A symbol is an emoji, or a data: URL when the person uploaded their own picture. */
interface Draft {
  id: string; surname: string; other: string; phone: string; email: string;
  postal: string; postalCode: string; town: string; physical: string;
  election: string; position: string; symbols: (string | null)[];
}

const isImage = (s: string) => s.startsWith("data:image/");
function Sym({ s, size = 54 }: { s: string; size?: number }) {
  return isImage(s)
    ? <img className="symimg" src={s} alt="Uploaded symbol" />      // fills its box (see .symimg in styles.css)
    : <span style={{ fontSize: size * 0.9, lineHeight: 1 }}>{s}</span>;
}

export function IndependentApplications() {
  const u = useUser();
  const draftKey = `ippms_indep_draft:${u.id}`;
  const appsKey = `ippms_indep_apps:${u.id}`;

  const blank = (): Draft => ({
    id: u.id, surname: u.surname.toUpperCase(), other: u.firstName.toUpperCase(), phone: u.phone, email: u.email,
    postal: "", postalCode: "", town: "", physical: "", election: "", position: "", symbols: Array(SLOTS).fill(null),
  });

  // The draft is restored on every load, so refreshing, closing the tab or a dev-server reload never loses work.
  const stored = (() => { try { return JSON.parse(localStorage.getItem(draftKey) || "null") as (Draft & { open?: boolean; savedAt?: string }) | null; } catch { return null; } })();
  const [d, setD] = useState<Draft>(() => (stored ? { ...blank(), ...stored, symbols: [...(stored.symbols ?? []), ...Array(SLOTS).fill(null)].slice(0, SLOTS) } : blank()));
  const [view, setView] = useState<"list" | "form">(stored?.open ? "form" : "list");
  const [apps, setApps] = useState<IndApp[]>(() => { try { return JSON.parse(localStorage.getItem(appsKey) || "[]"); } catch { return []; } });
  const [savedAt, setSavedAt] = useState<string | null>(stored?.savedAt ?? null);
  const [saveFailed, setSaveFailed] = useState(false);
  const touched = useRef(!!stored);

  const [q, setQ] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pickerFor, setPickerFor] = useState<number | null>(null);
  const [symError, setSymError] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const uploadFor = useRef<number>(0);

  const set = (patch: Partial<Draft>) => { touched.current = true; setD((x) => ({ ...x, ...patch })); };

  // Autosave on every change (and when the form is opened or closed).
  useEffect(() => {
    if (!touched.current) return;
    try {
      const now = new Date().toISOString();
      localStorage.setItem(draftKey, JSON.stringify({ ...d, open: view === "form", savedAt: now }));
      setSavedAt(now); setSaveFailed(false);
    } catch { setSaveFailed(true); }   // storage full (e.g. several large pictures)
  }, [d, view]);                        // eslint-disable-line react-hooks/exhaustive-deps

  // If another tab saves an application, show it here straight away.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === appsKey) { try { setApps(JSON.parse(e.newValue || "[]")); } catch { /* ignore */ } } };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [appsKey]);

  const hasDraft = touched.current && !!localStorage.getItem(draftKey);

  // ---- symbols ----
  function setSymbol(i: number, sym: string | null) { set({ symbols: d.symbols.map((x, j) => (j === i ? sym : x)) }); }
  function chooseEmoji(sym: string) { if (pickerFor === null) return; setSymbol(pickerFor, sym); setPickerFor(null); setSymError(null); }
  async function addImage(file: File | undefined, slot: number) {
    if (!file) return;
    try { setSymbol(slot, await processImage(file)); setSymError(null); setPickerFor(null); }
    catch (e) { setSymError((e as Error).message); }
  }
  function startUpload(slot: number) { uploadFor.current = slot; fileRef.current?.click(); }

  // ---- actions ----
  function discardDraft() {
    localStorage.removeItem(draftKey); touched.current = false;
    setD(blank()); setSavedAt(null); setErrors({}); setPickerFor(null); setSymError(null);
  }
  function submit() {
    const er: Record<string, string> = {};
    if (!d.election) er.election = "Choose the election.";
    if (!d.position) er.position = "Choose the elective position.";
    if (!d.symbols.some(Boolean)) er.symbols = "Add at least one symbol.";
    setErrors(er);
    if (Object.keys(er).length) return;

    // Add to what is saved *right now* (another tab may have saved something since this page loaded) — never overwrite the list.
    let current: IndApp[] = [];
    try { current = JSON.parse(localStorage.getItem(appsKey) || "[]"); } catch { /* start fresh */ }
    const ref = `IND-${new Date().getFullYear()}-${String(current.length + 1).padStart(4, "0")}`;
    const next: IndApp[] = [{ ref, election: d.election, position: d.position, symbols: d.symbols.filter(Boolean) as string[], date: new Date().toLocaleDateString("en-GB"), status: "Pending" }, ...current];
    try { localStorage.setItem(appsKey, JSON.stringify(next)); } catch { setErrors({ save: "Couldn't save the application: this browser's storage is full. Try smaller pictures." }); return; }
    setApps(next);
    logActivity({ category: "Applications", action: `Independent candidate application saved (${ref})`, detail: `${d.position} · ${d.election}` });
    localStorage.removeItem(draftKey); touched.current = false;
    setD(blank()); setSavedAt(null); setErrors({}); setPickerFor(null); setSent(ref); setView("list");
  }

  const err = (k: string) => errors[k] && <p className="field-err" role="alert">{errors[k]}</p>;
  const filtered = apps.filter((a) => (a.ref + a.election + a.position + a.status).toLowerCase().includes(q.toLowerCase()));
  const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

  if (view === "form") {
    return (
      <>
        <Crumb subtitle="Candidate details, election, and your preferred symbols." title="Make Application" path="Independent Candidate Applications › Make Application" />

        {Object.keys(errors).length > 0 && (
          <Notice title="Please check your application" onClose={() => setErrors({})}>
            {errors.save ?? "Some details are missing. They are marked below."}
          </Notice>
        )}
        {saveFailed && (
          <Notice kind="warning" title="Your draft couldn’t be saved">This browser’s storage is full, so changes since the last save may be lost. Remove or shrink a picture and it will resume.</Notice>
        )}

        <div className="draftbar" aria-live="polite">
          {savedAt && !saveFailed
            ? <span><Icon name="check" size={14} stroke={3} /> Draft saved automatically · {fmtTime(savedAt)}</span>
            : <span className="muted">Changes are saved automatically as you type.</span>}
          <button className="link" onClick={discardDraft}>Discard draft</button>
        </div>

        <div className="card">
          <div className="form-grid">
            <Field label="ID No / Passport"><input className="input" value={d.id} onChange={(e) => set({ id: e.target.value })} /></Field>
            <Field label="Surname"><input className="input" value={d.surname} onChange={(e) => set({ surname: e.target.value })} /></Field>
            <Field label="Other Names" span={2}><input className="input" value={d.other} onChange={(e) => set({ other: e.target.value })} /></Field>
            <Field label="Phone Number" span={2}><input className="input" value={d.phone} onChange={(e) => set({ phone: e.target.value })} /></Field>
            <Field label="Email" span={2}><input className="input" value={d.email} onChange={(e) => set({ email: e.target.value })} /></Field>

            <Field label="Postal Address"><input className="input" value={d.postal} onChange={(e) => set({ postal: e.target.value })} /></Field>
            <Field label="Postal Code"><Combobox value={d.postalCode ? `${d.postalCode} - ${POSTAL_CODES.find(([c]) => c === d.postalCode)?.[1] ?? ""}` : ""}
              onChange={(label) => {
                const code = label.split(" - ")[0];
                const hit = POSTAL_CODES.find(([c]) => c === code);
                set({ postalCode: code, ...(hit && code !== "00000" ? { town: hit[1] } : {}) });
              }}
              options={POSTAL_CODES.map(([c, t]) => `${c} - ${t}`)} placeholder="Type code or office…" /></Field>
            <Field label="Town"><input className="input" value={d.town} onChange={(e) => set({ town: e.target.value })} /></Field>
            <div />

            <Field label="Physical Address" span="full"><textarea className="input" rows={3} value={d.physical} onChange={(e) => set({ physical: e.target.value })} /></Field>

            <Field label="Election" req span={2}>
              <Combobox value={d.election} onChange={(v) => { set({ election: v }); setErrors((x) => ({ ...x, election: "" })); }} options={ELECTIONS} />
              {err("election")}
            </Field>
            <Field label="Elective Position" req span={2}>
              <Combobox value={d.position} onChange={(v) => { set({ position: v }); setErrors((x) => ({ ...x, position: "" })); }} options={POSITIONS} />
              {err("position")}
            </Field>
          </div>

          <p className="muted" style={{ marginTop: 24, marginBottom: 12 }}>
            Add up to 5 symbols in the order of your preference. Pick one from the list (<b>+</b>) or <b>upload your own image</b> (<Icon name="upload" size={13} /> or drag a picture onto a box).
          </p>

          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" style={{ display: "none" }}
            onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; addImage(f, uploadFor.current); }} />

          <div className="symgrid">
            {d.symbols.map((sym, i) => (
              <div key={i} className={`symslot ${dragOver === i ? "drag" : ""}`}
                onDragOver={(e) => { e.preventDefault(); setDragOver(i); }}
                onDragLeave={() => setDragOver((x) => (x === i ? null : x))}
                onDrop={(e) => { e.preventDefault(); setDragOver(null); addImage(e.dataTransfer.files?.[0], i); }}>
                <div className={`symbox ${sym && isImage(sym) ? "has-img" : ""}`}>
                  {sym ? <Sym s={sym} /> : <span className="muted" style={{ fontSize: 13, textAlign: "center" }}>Preference {i + 1}<br /><small>drop a picture here</small></span>}
                  {sym && <button className="iconbtn" style={{ position: "absolute", top: 4, right: 4 }} aria-label={`Remove symbol ${i + 1}`} onClick={() => setSymbol(i, null)}>×</button>}
                </div>
                <div className="symfoot">
                  <button className="btn sm" style={{ width: "auto", padding: "8px 16px" }} aria-label={`Pick symbol ${i + 1} from the list`} title="Pick from the list" onClick={() => setPickerFor(pickerFor === i ? null : i)}>+</button>
                  <button className="btn ghost sm" style={{ width: "auto", padding: "8px 12px" }} aria-label={`Upload an image for symbol ${i + 1}`} title="Upload your own image" onClick={() => startUpload(i)}>
                    <Icon name="upload" size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
          {err("symbols")}
          {symError && <div style={{ marginTop: 12 }}><Notice title="Couldn’t use that image" onClose={() => setSymError(null)}>{symError}</Notice></div>}

          {pickerFor !== null && (
            <div className="sympicker">
              <div className="muted" style={{ fontSize: 13, marginBottom: 10 }}>Choose a symbol for preference {pickerFor + 1}:</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {SYMBOLS.map((s) => (
                  <button key={s} onClick={() => chooseEmoji(s)} disabled={d.symbols.includes(s)}
                    style={{ fontSize: 28, width: 54, height: 54, borderRadius: 8, border: "1px solid var(--line)", background: d.symbols.includes(s) ? "#eef1f8" : "#fff", cursor: d.symbols.includes(s) ? "not-allowed" : "pointer", opacity: d.symbols.includes(s) ? 0.4 : 1 }}>
                    {s}
                  </button>
                ))}
              </div>
              <div className="or-line"><span>or</span></div>
              <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                <button className="btn ghost sm" onClick={() => startUpload(pickerFor)}><Icon name="upload" size={16} /> Upload your own image</button>
                <span className="muted" style={{ fontSize: 12.5 }}>PNG, JPG, WebP or SVG · up to 1 MB</span>
              </div>
            </div>
          )}

          <div className="toolbar" style={{ marginBottom: 0, marginTop: 22 }}>
            <button className="btn sm" onClick={submit}>Save application</button>
            <button className="btn ghost sm" onClick={() => { setPickerFor(null); setView("list"); }}>Close (keeps your draft)</button>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <Crumb subtitle="Applications to contest an election as an independent candidate." title="Independent Candidate Applications" path="Independent Candidate Applications" />
      {sent && <Notice kind="success" title="Application saved" onClose={() => setSent(null)}>Your application <b>{sent}</b> is pending review.</Notice>}
      {hasDraft && (
        <Notice kind="info" title="You have a draft application" action={<button className="link" onClick={() => setView("form")}>Continue editing →</button>}>
          Your entries were saved automatically{savedAt ? ` at ${fmtTime(savedAt)}` : ""}.
        </Notice>
      )}
      <div className="listbar">
        <button className="btn sm" onClick={() => setView("form")}>{hasDraft ? "Continue draft" : "New"}</button>
        <div className="search">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" />
          <button title="Search" aria-label="Search" onClick={(e) => (e.currentTarget.parentElement?.querySelector("input") as HTMLInputElement | null)?.focus()}>⌕</button>
          <button title="Clear" onClick={() => setQ("")}>×</button>
        </div>
      </div>
      <div className="card">
        {apps.length === 0 ? (
          <EmptyState title="No applications" note="You have not submitted any independent candidate applications. Click “New” to begin an application." />
        ) : (
          <table>
            <thead><tr><th>Ref</th><th>Election</th><th>Position</th><th>Symbols</th><th>Date</th><th>Status</th></tr></thead>
            <tbody>
              {filtered.map((a) => (
                <tr key={a.ref}>
                  <td className="mono">{a.ref}</td>
                  <td>{a.election}</td>
                  <td>{a.position}</td>
                  <td><div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>{a.symbols.length ? a.symbols.map((s, i) => <span key={i} className="symthumb"><Sym s={s} size={30} /></span>) : "—"}</div></td>
                  <td>{a.date}</td>
                  <td><span className={`tag ${a.status === "Approved" ? "ok" : a.status === "Rejected" ? "err" : "warn"}`}>{a.status}</span></td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={6} className="muted" style={{ textAlign: "center", padding: 20 }}>No matches for “{q}”.</td></tr>}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}
