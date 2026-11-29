import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Shield } from "../Logo";
import { Icon } from "../icons";
import { DEMO, ADMIN_DEMO } from "../mock";
import type { Role } from "../auth";

type Method = "sms" | "email";

export default function Auth({ onLogin }: { onLogin: (role: Role) => void }) {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const isAdmin = params.get("as") === "admin";

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [method, setMethod] = useState<Method>("sms");
  const [err, setErr] = useState("");
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);

  const pct = step === 1 ? 33 : step === 2 ? 66 : 100;
  const sms = isAdmin ? "+25*******01" : "+25*******00";
  const mail = isAdmin ? "s*******n@ippms.example" : "j*****e@example.com";
  const creds = isAdmin ? ADMIN_DEMO : DEMO;

  function switchMode(admin: boolean) {
    setParams(admin ? { as: "admin" } : {}, { replace: true });
    setStep(1); setErr(""); setUsername(""); setPassword(""); setShowPw(false); setOtp(["", "", "", "", "", ""]);
  }

  function signIn(e: React.FormEvent) {
    e.preventDefault();
    const isAdminCreds = username === ADMIN_DEMO.username && password === ADMIN_DEMO.password;
    const isMemberCreds = username === DEMO.username && password === DEMO.password;

    if (isAdmin) {
      if (isAdminCreds) { setErr(""); setStep(2); }
      else setErr("Invalid administrator credentials.");
    } else if (isMemberCreds) { setErr(""); setStep(2); }
    else if (isAdminCreds) setErr("That is an administrator account. Use “Sign in as administrator” below.");
    else setErr("Invalid username or password. (Demo: see hint below.)");
  }

  function verify(e: React.FormEvent) {
    e.preventDefault();
    // Prototype accepts any 6-digit code.
    if (otp.join("").length === 6) { onLogin(isAdmin ? "admin" : "member"); nav("/"); }
    else setErr("Enter the 6-digit code (any digits work in this demo).");
  }

  const options: { id: Method; icon: string; title: string; dest: string }[] = [
    { id: "sms", icon: "sms", title: "Text message (SMS)", dest: sms },
    { id: "email", icon: "mail", title: "Email", dest: mail },
  ];

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="brand">
          <Shield size={64} />
          {isAdmin && <span className="pill-badge" style={{ background: "var(--navy)", color: "#fff" }}>Administrator</span>}
          <h1>{isAdmin ? "Administrator Sign In" : "Sign In"}</h1>
        </div>
        <p className="sub">
          {isAdmin ? "Restricted to authorised system administrators. Multi-factor authentication is required." : "Sign in securely using multi-factor authentication."}
        </p>
        <div className="stepper" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><span style={{ width: pct + "%" }} /></div>

        {step === 1 && (
          <form onSubmit={signIn}>
            <div className="field">
              <label htmlFor="u">Username <span className="req">*</span></label>
              <div className="ifield">
                <Icon name="user" size={17} className="lead" />
                <input id="u" className="input" value={username} onChange={(e) => setUsername(e.target.value)}
                  placeholder={isAdmin ? "Administrator username" : "National ID / Username"} autoComplete="username" />
              </div>
            </div>
            <div className="field">
              <label htmlFor="p">Password <span className="req">*</span></label>
              <div className="ifield pw">
                <Icon name="lock" size={17} className="lead" />
                <input id="p" className="input" type={showPw ? "text" : "password"} value={password}
                  onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
                {password && <button type="button" onClick={() => setShowPw((v) => !v)}>{showPw ? "Hide" : "Show"}</button>}
              </div>
            </div>
            <button type="button" className="link" style={{ marginBottom: 12, fontSize: 14 }}>Forgot your password?</button>
            <div className="turnstile"><span className="ok">✓</span> Success! <span className="muted" style={{ marginLeft: "auto" }}>Turnstile</span></div>
            {err && <p role="alert" style={{ color: "var(--err)", fontSize: 14, margin: "0 0 12px" }}>{err}</p>}
            <button className="btn" type="submit">{isAdmin ? "Sign in as administrator" : "Sign In"}</button>

            <div className="divider">OR</div>
            {isAdmin ? (
              <button type="button" className="btn ghost" onClick={() => switchMode(false)}>← Back to member sign in</button>
            ) : (
              <>
                <div className="alt-row">
                  <button type="button" className="btn ghost">Continue with eCitizen</button>
                  <button type="button" className="btn ghost" onClick={() => switchMode(true)}>
                    <Icon name="shield" size={16} /> Sign in as administrator
                  </button>
                </div>
                <p className="center muted" style={{ marginTop: 16, fontSize: 14 }}>
                  Don't have an account? <button type="button" className="link">Create account</button>
                </p>
              </>
            )}

            <div className="demo-hint">
              <span>{isAdmin ? "Demo admin" : "Demo login"}</span>
              <span>user <b>{creds.username}</b></span>
              <span>pass <b>{creds.password}</b></span>
            </div>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={(e) => { e.preventDefault(); setStep(3); setErr(""); }}>
            <h3 style={{ fontSize: 21, marginBottom: 4 }}>Choose verification method</h3>
            <p className="muted" style={{ margin: 0, fontSize: 14.5 }}>Where should we send your one-time verification code?</p>

            <div className="method" role="radiogroup" aria-label="Verification method">
              {options.map((o) => (
                <label key={o.id} className={`mopt ${method === o.id ? "active" : ""}`}>
                  <input type="radio" name="method" checked={method === o.id} onChange={() => setMethod(o.id)} />
                  <span className="tick"><Icon name="check" size={13} stroke={3} /></span>
                  <span className="mi"><Icon name={o.icon} size={19} /></span>
                  <span className="mt">{o.title}</span>
                  <span className="md">{o.dest}</span>
                </label>
              ))}
            </div>

            <div className="row">
              <button type="button" className="btn ghost sm" onClick={() => setStep(1)}>Back</button>
              <button type="submit" className="btn gold sm">Send code</button>
            </div>
          </form>
        )}

        {step === 3 && (
          <form onSubmit={verify}>
            <h3 style={{ fontSize: 21, marginBottom: 4 }}>Enter verification code</h3>
            <p className="muted" style={{ margin: 0, fontSize: 14.5 }}>
              We sent a 6-digit code via {method === "sms" ? `SMS to ${sms}` : `email to ${mail}`}.
            </p>
            <div className="otp-boxes">
              {otp.map((d, i) => (
                <input key={i} inputMode="numeric" maxLength={1} value={d} aria-label={`Digit ${i + 1}`}
                  onChange={(e) => {
                    const v = e.target.value.replace(/\D/g, "");
                    const next = [...otp]; next[i] = v; setOtp(next);
                    if (v && i < 5) (e.target.nextElementSibling as HTMLInputElement)?.focus();
                  }} />
              ))}
            </div>
            {err && <p role="alert" style={{ color: "var(--err)", fontSize: 14 }}>{err}</p>}
            <p className="center muted" style={{ fontSize: 13 }}>Didn't get it? <button type="button" className="link">Resend code</button></p>
            <div className="row" style={{ marginTop: 10 }}>
              <button type="button" className="btn ghost sm" onClick={() => setStep(2)}>Back</button>
              <button type="submit" className="btn sm">Verify &amp; continue</button>
            </div>
          </form>
        )}
      </div>
      <p className="auth-foot">🔒 Protected by multi-factor authentication · placeholder branding</p>
    </div>
  );
}
