import { useState } from "react";
import { Icon } from "../icons";
import { Credential } from "./Credential";
import { generateTempPassword } from "../staff";

const rules = (p: string) => [
  { ok: p.length >= 8, label: "8+ characters" },
  { ok: /[a-z]/.test(p) && /[A-Z]/.test(p), label: "Upper & lower case" },
  { ok: /\d/.test(p), label: "A number" },
];

/** Lets an administrator (or a manager) set a new sign-in password for someone. The password is shown once afterwards. */
export function PasswordSection({ name, username, email, phone, onSet }: {
  name: string; username: string; email?: string; phone?: string; onSet: (password: string) => Promise<void>;
}) {
  const [pw, setPw] = useState("");
  const [show, setShow] = useState(true);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const checks = rules(pw), valid = checks.every((c) => c.ok);

  async function save() {
    if (!valid) return;
    setBusy(true); await onSet(pw); setBusy(false);
    setDone(pw); setPw("");
  }

  if (done) return <Credential name={name} id={username} password={done} email={email} phone={phone} title="Password changed" onDone={() => setDone(null)} />;

  return (
    <div className="pwsec">
      <div className="section-title" style={{ margin: "22px 0 4px" }}>Sign-in password</div>
      <p className="muted" style={{ margin: "0 0 10px", fontSize: 13.5 }}>Set a new password for {name}. They’ll be asked to choose their own at their next sign-in where possible.</p>
      <div className="ifield pw">
        <Icon name="lock" size={17} className="lead" />
        <input className="input mono" type={show ? "text" : "password"} value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password" autoComplete="new-password" aria-label={`New password for ${name}`} />
        <button type="button" onClick={() => setShow((v) => !v)}>{show ? "Hide" : "Show"}</button>
      </div>
      <ul className="checks" aria-label="Password requirements" style={{ marginTop: 8 }}>
        {checks.map((c) => <li key={c.label} className={c.ok ? "ok" : ""}><span>{c.ok ? "✓" : "○"}</span>{c.label}</li>)}
      </ul>
      <div className="toolbar" style={{ margin: "8px 0 0" }}>
        <button type="button" className="btn ghost sm" onClick={() => { setPw(generateTempPassword()); setShow(true); }}>Generate</button>
        <button type="button" className="btn sm" disabled={!valid || busy} onClick={save}>Set password</button>
      </div>
    </div>
  );
}
