import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Crumb, Field, ListPage, Combobox } from "./ui";

const ABBREVS = [
  { code: "SSC", name: "Symbols Slogans Colors" },
  { code: "PRD1", name: "Provisional Registration Documents 1" },
  { code: "PRD2", name: "Provisional Registration Documents 2" },
  { code: "FPRD", name: "Final Provisional Registration Documents" },
  { code: "NS", name: "Name Search" },
];

export function MyApplications() {
  return (
    <ListPage subtitle="Your party name search applications and the documents they lead to." title="My Name Search Applications" path="My Name Search Applications" actionLabel="New" actionTo="/party-reg/make">
      {(q) => {
        const shown = ABBREVS.filter((a) => !q || `${a.code} ${a.name}`.toLowerCase().includes(q));
        if (shown.length === 0) return <p className="muted" style={{ textAlign: "center", padding: 24, margin: 0 }}>No matches for “{q}”.</p>;
        return (
          <table>
            <thead><tr><th>Abbrev</th></tr></thead>
            <tbody>{shown.map((a) => <tr key={a.code}><td><b>{a.code}</b> - {a.name}</td></tr>)}</tbody>
          </table>
        );
      }}
    </ListPage>
  );
}

export function MakeApplication() {
  const nav = useNavigate();
  const [names, setNames] = useState<{ abbrev: string; name: string }[]>([]);
  const [abbrev, setAbbrev] = useState("NS");
  const [name, setName] = useState("");

  function addName() {
    if (!name.trim()) return;
    setNames((n) => [...n, { abbrev, name: name.trim() }]);
    setName("");
  }

  return (
    <>
      <Crumb subtitle="Check whether your proposed party names are available." title="Make NAME SEARCH Application" path="Make NAME SEARCH Application" />
      <div className="card">
        <div className="form-grid">
          <Field label="ID No / Passport" span={2}><input className="input" defaultValue="34229052" /></Field>
          <Field label="Applicant Names" span={2}><input className="input" defaultValue="AUSTIN AUSTIN ODUMA" /></Field>
          <Field label="Phone Number" span={2}><input className="input" defaultValue="+254182759166" /></Field>
          <Field label="Email" span={2}><input className="input" defaultValue="odumacorp@gmail.com" /></Field>
        </div>

        <div className="section-title" style={{ marginTop: 22 }}>Proposed name</div>
        <div className="toolbar">
          <Combobox value={abbrev} onChange={setAbbrev} clearable={false} width={130} options={ABBREVS.map((a) => a.code)} />
          <input className="input" style={{ maxWidth: 340 }} value={name} onChange={(e) => setName(e.target.value)} placeholder="Enter proposed party name" onKeyDown={(e) => e.key === "Enter" && addName()} />
          <button className="btn sm" onClick={addName}>Add Name</button>
        </div>

        <table style={{ marginTop: 8 }}>
          <thead><tr><th>Abbrev</th><th>Name</th><th></th></tr></thead>
          <tbody>
            {names.length === 0 && <tr><td colSpan={3} className="muted" style={{ textAlign: "center", padding: 20 }}>No names added yet.</td></tr>}
            {names.map((n, i) => (
              <tr key={i}><td className="mono">{n.abbrev}</td><td>{n.name}</td><td style={{ width: 60 }}><button className="iconbtn" onClick={() => setNames((arr) => arr.filter((_, j) => j !== i))}>×</button></td></tr>
            ))}
          </tbody>
        </table>

        <div className="toolbar" style={{ marginBottom: 0 }}>
          <button className="btn sm" disabled={names.length === 0}>Submit</button>
          <button className="btn ghost sm" onClick={() => nav("/party-reg/applications")}>Cancel</button>
        </div>
      </div>
      <button className="btn sm" style={{ width: "auto", marginTop: 16 }} onClick={() => nav("/party-reg/applications")}>Back</button>
    </>
  );
}
