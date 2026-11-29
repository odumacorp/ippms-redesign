import { useState } from "react";
import { Crumb, Field, EmptyState, Combobox } from "./ui";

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

interface IndApp { ref: string; election: string; position: string; symbols: string[]; date: string; status: "Pending" | "Approved" | "Rejected"; }

export function IndependentApplications() {
  const [view, setView] = useState<"list" | "form">("list");
  const [apps, setApps] = useState<IndApp[]>([]);
  const [q, setQ] = useState("");

  const [postal, setPostal] = useState("");
  const [postalCode, setPostalCode] = useState("");
  const [town, setTown] = useState("");
  const [physical, setPhysical] = useState("");
  const [election, setElection] = useState("");
  const [position, setPosition] = useState("");
  const [symbols, setSymbols] = useState<(string | null)[]>([null, null, null, null, null]);
  const [pickerFor, setPickerFor] = useState<number | null>(null);

  function resetForm() {
    setPostal(""); setPostalCode(""); setTown(""); setPhysical("");
    setElection(""); setPosition(""); setSymbols([null, null, null, null, null]); setPickerFor(null);
  }
  function chooseSymbol(sym: string) {
    if (pickerFor === null) return;
    setSymbols((s) => s.map((x, i) => (i === pickerFor ? sym : x)));
    setPickerFor(null);
  }
  function clearSymbol(i: number) {
    setSymbols((s) => s.map((x, j) => (j === i ? null : x)));
  }
  function save() {
    const ref = `IND-${new Date().getFullYear()}-${String(apps.length + 1).padStart(4, "0")}`;
    setApps((a) => [{ ref, election, position, symbols: symbols.filter(Boolean) as string[], date: new Date().toLocaleDateString("en-GB"), status: "Pending" }, ...a]);
    resetForm();
    setView("list");
  }

  const filtered = apps.filter((a) => (a.ref + a.election + a.position + a.status).toLowerCase().includes(q.toLowerCase()));

  if (view === "form") {
    return (
      <>
        <Crumb subtitle="Candidate details, election, and your preferred symbols." title="Make Application" path="Independent Candidate Applications › Make Application" />
        <div className="card">
          <div className="form-grid">
            <Field label="ID No / Passport"><input className="input" defaultValue="34229052" /></Field>
            <Field label="Surname"><input className="input" defaultValue="ODUMA" /></Field>
            <Field label="Other Names" span={2}><input className="input" defaultValue="AUSTIN AUSTIN" /></Field>
            <Field label="Phone Number" span={2}><input className="input" defaultValue="+254182759166" /></Field>
            <Field label="Email" span={2}><input className="input" defaultValue="odumacorp@gmail.com" /></Field>

            <Field label="Postal Address"><input className="input" value={postal} onChange={(e) => setPostal(e.target.value)} /></Field>
            <Field label="Postal Code"><Combobox value={postalCode ? `${postalCode} - ${POSTAL_CODES.find(([c]) => c === postalCode)?.[1] ?? ""}` : ""}
              onChange={(label) => {
                const code = label.split(" - ")[0];
                setPostalCode(code);
                const hit = POSTAL_CODES.find(([c]) => c === code);
                if (hit && code !== "00000") setTown(hit[1]);
              }}
              options={POSTAL_CODES.map(([c, t]) => `${c} - ${t}`)} placeholder="Type code or office…" /></Field>
            <Field label="Town"><input className="input" value={town} onChange={(e) => setTown(e.target.value)} /></Field>
            <div />

            <Field label="Physical Address" span="full"><textarea className="input" rows={3} value={physical} onChange={(e) => setPhysical(e.target.value)} /></Field>

            <Field label="Election" req span={2}><Combobox value={election} onChange={setElection} options={ELECTIONS} /></Field>
            <Field label="Elective Position" req span={2}><Combobox value={position} onChange={setPosition} options={POSITIONS} /></Field>
          </div>

          <p className="muted" style={{ marginTop: 24, marginBottom: 12 }}>
            Please add a maximum of 5 symbols in the order of your preference. Click the plus sign to add or update symbol.
          </p>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(5, 1fr)", gap: 14 }}>
            {symbols.map((sym, i) => (
              <div key={i} style={{ border: "1px solid var(--line)", borderRadius: 10, overflow: "hidden", background: "#f1f5fd" }}>
                <div style={{ height: 120, display: "grid", placeItems: "center", fontSize: 54, position: "relative" }}>
                  {sym ?? <span className="muted" style={{ fontSize: 13 }}>Preference {i + 1}</span>}
                  {sym && <button className="iconbtn" style={{ position: "absolute", top: 4, right: 4 }} onClick={() => clearSymbol(i)}>×</button>}
                </div>
                <div style={{ display: "grid", placeItems: "center", padding: 10, background: "#fff", borderTop: "1px solid var(--line)" }}>
                  <button className="btn sm" style={{ width: "auto", padding: "8px 16px" }} onClick={() => setPickerFor(pickerFor === i ? null : i)}>+</button>
                </div>
              </div>
            ))}
          </div>

          {pickerFor !== null && (
            <div style={{ marginTop: 14, border: "1px dashed var(--line)", borderRadius: 10, padding: 14 }}>
              <div className="muted" style={{ fontSize: 13, marginBottom: 10 }}>Choose a symbol for preference {pickerFor + 1}:</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {SYMBOLS.map((s) => (
                  <button key={s} onClick={() => chooseSymbol(s)} disabled={symbols.includes(s)}
                    style={{ fontSize: 28, width: 54, height: 54, borderRadius: 8, border: "1px solid var(--line)", background: symbols.includes(s) ? "#eef1f8" : "#fff", cursor: symbols.includes(s) ? "not-allowed" : "pointer", opacity: symbols.includes(s) ? 0.4 : 1 }}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="toolbar" style={{ marginBottom: 0, marginTop: 20 }}>
            <button className="btn sm" disabled={!election || !position} onClick={save}>Save</button>
            <button className="btn ghost sm" onClick={() => { resetForm(); setView("list"); }}>Cancel</button>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <Crumb subtitle="Applications to contest an election as an independent candidate." title="Independent Candidate Applications" path="Independent Candidate Applications" />
      <div className="listbar">
        <button className="btn sm" onClick={() => setView("form")}>New</button>
        <div className="search">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" />
          <button title="Search">⌕</button>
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
                  <td style={{ fontSize: 20 }}>{a.symbols.join(" ") || "—"}</td>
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
