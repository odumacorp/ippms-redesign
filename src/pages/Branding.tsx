import { useRef, useState } from "react";
import { Crumb, Field } from "./ui";
import { logActivity } from "../activity";
import { BrandMark } from "../Brand";
import { Shield } from "../Logo";
import {
  DEFAULT_BRANDING, LIMITS, processLogo, resetBranding, saveBranding, useBranding, type Branding,
} from "../branding";

const same = (a: Branding, b: Branding) =>
  a.appName === b.appName && a.orgName === b.orgName && a.tagline === b.tagline && a.logo === b.logo;

export default function BrandingPage() {
  const saved = useBranding();
  const [d, setD] = useState<Branding>(saved);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  const dirty = !same(d, saved);
  const valid = d.appName.trim().length > 0 && d.orgName.trim().length > 0;
  const isDefault = same(saved, DEFAULT_BRANDING);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try {
      const logo = await processLogo(f);
      setD((x) => ({ ...x, logo }));
      setMsg(null);
    } catch (err) {
      setMsg({ kind: "err", text: (err as Error).message });
    }
  }

  function save() {
    try {
      const next = { ...d, appName: d.appName.trim(), orgName: d.orgName.trim(), tagline: d.tagline.trim() };
      const changed = (["appName", "orgName", "tagline", "logo"] as const).filter((k) => next[k] !== saved[k]);
      saveBranding(next);
      logActivity({ category: "Branding", action: "Branding updated", detail: changed.join(", ") || "no changes" });
      setMsg({ kind: "ok", text: "Branding updated — the new name and logo now show across the site, including the sign-in page." });
    } catch {
      setMsg({ kind: "err", text: "Couldn't save: this browser's storage is full. Try a smaller logo." });
    }
  }

  function doReset() {
    resetBranding();
    logActivity({ category: "Branding", action: "Branding reset to defaults" });
    setD(DEFAULT_BRANDING);
    setConfirmReset(false);
    setMsg({ kind: "ok", text: "Branding reset to the defaults." });
  }

  const appName = d.appName.trim() || DEFAULT_BRANDING.appName;
  const orgName = d.orgName.trim() || DEFAULT_BRANDING.orgName;

  return (
    <>
      <Crumb title="Branding" path="Admin › Branding" subtitle="Change the app name and logo. Changes apply to the sidebar, top bar, sign-in page and browser tab." />

      {msg && (
        <div className={`banner ${msg.kind === "ok" ? "good" : ""}`} role={msg.kind === "err" ? "alert" : "status"}
          style={msg.kind === "err" ? { background: "var(--err-soft)", border: "1px solid #f5c2c2", color: "var(--err)" } : undefined}>
          {msg.text}
        </div>
      )}

      <div className="brand-grid">
        <div className="card" style={{ margin: 0 }}>
          <div className="section-title" style={{ marginBottom: 16 }}>Identity</div>

          <div className="form-grid" style={{ gridTemplateColumns: "1fr" }}>
            <Field label="App name" req>
              <input className="input" value={d.appName} maxLength={LIMITS.appName}
                onChange={(e) => setD({ ...d, appName: e.target.value })} />
              <div className="muted" style={{ fontSize: 12.5, marginTop: 5 }}>Shown in the sidebar, footer and browser tab · {d.appName.length}/{LIMITS.appName}</div>
            </Field>
            <Field label="Organisation name" req>
              <input className="input" value={d.orgName} maxLength={LIMITS.orgName}
                onChange={(e) => setD({ ...d, orgName: e.target.value })} />
              <div className="muted" style={{ fontSize: 12.5, marginTop: 5 }}>Shown in the top bar · {d.orgName.length}/{LIMITS.orgName}</div>
            </Field>
            <Field label="Tagline (optional)">
              <input className="input" value={d.tagline} maxLength={LIMITS.tagline}
                onChange={(e) => setD({ ...d, tagline: e.target.value })} />
              <div className="muted" style={{ fontSize: 12.5, marginTop: 5 }}>Small line under the organisation name · {d.tagline.length}/{LIMITS.tagline}</div>
            </Field>
          </div>

          <div className="section-title" style={{ margin: "26px 0 12px" }}>Logo</div>
          <div className="logo-row">
            <div className="logo-box">
              {d.logo ? <img src={d.logo} alt={`${appName} logo`} /> : <BrandMark logo={null} text={appName} size={56} />}
            </div>
            <div>
              <input ref={file} type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" style={{ display: "none" }} onChange={onFile} />
              <div className="toolbar" style={{ margin: "0 0 8px" }}>
                <button className="btn ghost sm" onClick={() => file.current?.click()}>⬆ {d.logo ? "Replace logo" : "Upload logo"}</button>
                {d.logo && <button className="btn ghost sm" style={{ color: "var(--err)" }} onClick={() => setD({ ...d, logo: null })}>Remove</button>}
              </div>
              <div className="muted" style={{ fontSize: 12.5, lineHeight: 1.5 }}>
                PNG, JPG, WebP or SVG · up to 1 MB. A square image with a transparent or light background works best.
                {!d.logo && " With no logo, a badge with the app's initials is shown."}
              </div>
            </div>
          </div>

          <div className="toolbar" style={{ marginBottom: 0, marginTop: 26 }}>
            <button className="btn sm" disabled={!dirty || !valid} onClick={save}>Save changes</button>
            <button className="btn ghost sm" disabled={!dirty} onClick={() => { setD(saved); setMsg(null); }}>Discard changes</button>
            <span style={{ flex: 1 }} />
            {confirmReset ? (
              <>
                <span className="muted" style={{ fontSize: 13 }}>Reset to defaults?</span>
                <button className="btn danger sm" onClick={doReset}>Yes, reset</button>
                <button className="btn ghost sm" onClick={() => setConfirmReset(false)}>No</button>
              </>
            ) : (
              <button className="link" style={{ fontSize: 13.5, color: "var(--muted)" }} disabled={isDefault && !dirty} onClick={() => setConfirmReset(true)}>Reset to defaults</button>
            )}
          </div>
          <p className="muted" style={{ fontSize: 12.5, margin: "16px 0 0" }}>
            Prototype note: branding is saved in this browser only. In the real system it is stored on the server, shown to everyone (including on the sign-in page), editable by admins only, and every change is logged.
          </p>
        </div>

        <div>
          <div className="pv">
            <h5>Sign-in page</h5>
            <div className="pv-login">
              {d.logo ? <img className="login-logo" src={d.logo} alt="" /> : <Shield size={52} />}
              <div className="login-app">{appName}</div>
              <b style={{ fontSize: 18 }}>Sign In</b>
            </div>
          </div>
          <div className="pv">
            <h5>Sidebar</h5>
            <div className="pv-side">
              <BrandMark logo={d.logo} text={appName} />
              <strong style={{ fontSize: 18 }}>{appName}</strong>
            </div>
          </div>
          <div className="pv">
            <h5>Top bar</h5>
            <div className="pv-top">
              <BrandMark logo={d.logo} text={orgName} />
              <div className="seal-text"><b>{orgName}</b>{d.tagline.trim() && <span>{d.tagline.trim()}</span>}</div>
            </div>
          </div>
          <p className="muted" style={{ fontSize: 12.5, margin: "4px 2px 0" }}>Live preview — nothing changes on the site until you save.</p>
        </div>
      </div>
    </>
  );
}
