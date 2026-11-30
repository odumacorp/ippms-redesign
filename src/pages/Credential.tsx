import { useState } from "react";
import { Icon } from "../icons";
import { logActivity } from "../activity";
import { maskEmail, maskPhone } from "../mock";

/** One-time display of a temporary password. */
export function Credential({ name, id, password, email, phone, onDone, title = "Temporary password" }: { name: string; id: string; password: string; email?: string; phone?: string; onDone: () => void; title?: string }) {
  const [copied, setCopied] = useState(false);
  const [sent, setSent] = useState<string[]>([]);
  // PROTOTYPE: nothing is actually delivered. In production the server sends this (never the browser) and never logs the password.
  function send(via: "SMS" | "email") {
    const dest = via === "SMS" ? maskPhone(phone!) : maskEmail(email!);
    logActivity({ category: "Staff accounts", action: `Temporary password sent by ${via} to ${name}`, detail: `Sent to ${dest}` });
    setSent((x) => [...x, `${via} to ${dest}`]);
  }
  async function copy() { try { await navigator.clipboard.writeText(password); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked */ } }
  const wasSent = (v: string) => sent.some((x) => x.startsWith(v));
  const channels = [
    ...(phone ? [{ via: "SMS" as const, icon: "sms", label: "Text message", dest: maskPhone(phone) }] : []),
    ...(email ? [{ via: "email" as const, icon: "mail", label: "Email", dest: maskEmail(email) }] : []),
  ];
  return (
    <div className="cred" role="status">
      <div className="cred-top">
        <span className="cred-ok"><Icon name="check" size={18} stroke={2.8} /></span>
        <div>
          <b>{title}</b>
          <div className="muted" style={{ fontSize: 13.5 }}>{name} · username <span className="mono">{id}</span></div>
        </div>
      </div>

      <div className="cred-pw">
        <div className="cred-lbl">Password</div>
        <div className="cred-pwrow">
          <code className="pwbox mono">{password}</code>
          <button className="btn ghost sm" onClick={copy}>{copied ? "Copied ✓" : "Copy"}</button>
        </div>
        <p className="cred-note"><Icon name="info" size={14} /> Shown only once. They must choose their own password at first sign-in.</p>
      </div>

      {channels.length > 0 && (
        <div className="cred-send">
          <div className="cred-lbl">Send it to them</div>
          <div className="cred-chan">
            {channels.map((c) => (
              <button key={c.via} className={`chan ${wasSent(c.via) ? "done" : ""}`} onClick={() => send(c.via)} disabled={wasSent(c.via)}>
                <span className="ci"><Icon name={c.icon} size={18} /></span>
                <span className="ct"><b>{c.label}</b><small>{c.dest}</small></span>
                <span className="cs">{wasSent(c.via) ? <>Sent <Icon name="check" size={14} stroke={3} /></> : "Send"}</span>
              </button>
            ))}
          </div>
          {sent.length > 0 && <p className="cred-note" style={{ marginTop: 8 }}>Demo only — this prototype doesn’t deliver real messages.</p>}
        </div>
      )}

      <button className="btn" style={{ marginTop: 18 }} onClick={onDone}>Done</button>
    </div>
  );
}

