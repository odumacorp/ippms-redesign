import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Shield } from "../Logo";
import { Icon } from "../icons";
import { DEMO, ADMIN_DEMO } from "../mock";
import type { Role } from "../auth";

export default function Auth({ onLogin }: { onLogin: (role: Role) => void }) {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const isAdmin = params.get("as") === "admin";

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [method, setMethod] = useState<"sms" | "email">("sms");
  const [err, setErr] = useState("");
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);

  const pct = step === 1 ? 33 : step === 2 ? 66 : 100;
  const sms = isAdmin ? "+25*******01" : "+25*******66";
  const mail = isAdmin ? "s*******n@ippms.example" : "o*****p@gmail.com";

  function switchMode(admin: boolean) {
    setParams(admin ? { as: "admin" } : {}, { replace: true });
    setStep(1); setErr(""); setUsername(""); setPassword(""); setOtp(["", "", "", "", "", ""]);
  }

  function signIn(e: React.FormEvent) {
    e.preventDefault();
    const isAdminCreds = username === ADMIN_DEMO.username && password === ADMIN_DEMO.password;
    const isMemberCreds = username === DEMO.username && password === DEMO.password;

    if (isAdmin) {
      if (isAdminCreds) { setErr(""); setStep(2); }
      else setErr("Invalid administrator credentials.");
    } else {
      if (isMemberCreds) { setErr(""); setStep(2); }
      else if (isAdminCreds) setErr("That is an administrator account. Use “Sign in as administrator” below.");
      else setErr("Invalid username or password. (Demo: see hint below.)");
    }
  }

  function verify(e: React.FormEvent) {
    e.preventDefault();
    // Prototype accepts any 6-digit code.
    if (otp.join("").length === 6) { onLogin(isAdmin ? "admin" : "member"); nav("/"); }
    else setErr("Enter the 6-digit code (any digits work in this demo).");
  }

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
        <div className="stepper"><span style={{ width: pct + "%" }} /></div>

        {step === 1 && (
          <form onSubmit={signIn}>
            <div className="field">
              <label>Username <span className="req">*</span></label>
              <div className="ifield">
                <span className="lead-wrap"><Icon name="user" size={17} /></span>
                <input className="input" value={username} onChange={(e) => setUsername(e.target.value)}
                  placeholder={isAdmin ? "Administrator username" : "National ID / Username"} autoComplete="username" />
              </div>
            </div>
            <div className="field">
              <label>Password <span className="req">*</span></label>
              <div className="ifield pw">
                <Icon name="lock" size={17} />
                <input className="input" type={showPw ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
                {password && <button type="button" onClick={() => setShowPw((s) => !s)}>{showPw ? "Hide" : "Show"}</button>}
              </div>
            </div>
            <button type="button" className="link" style={{ marginBottom: 14 }}>Forgot your password?</button>
            <div className="turnstile"><span className="ok">✓</span> Success! <span className="muted" style={{ marginLeft: "auto" }}>Turnstile</span></div>
            {err && <p role="alert" style={{ color: "var(--err)", fontSize: 14, marginTop: 0 }}>{err}</p>}
            <button className="btn" type="submit">{isAdmin ? "Sign in as administrator" : "Sign In"}</button>

            <div className="divider">OR</div>
            {isAdmin ? (
              <button type="button" className="btn ghost" onClick={() => switchMode(false)}>← Back to member sign in</button>
            ) : (
              <>
                <button type="button" className="btn ghost">Continue with eCitizen</button>
                <button type="button" className="btn ghost" style={{ marginTop: 10 }} onClick={() => switchMode(true)}>
                  <Icon name="shield" size={17} /> Sign in as administrator
                </button>
                <p className="center muted" style={{ marginTop: 22 }}>
                  Don't have an account? <button type="button" className="link">Create account</button>
                </p>
              </>
            )}

            <p className="center muted" style={{ fontSize: 13, marginTop: 18, background: "#f1f5fd", padding: 10, borderRadius: 8 }}>
              {isAdmin
                ? <>Demo admin — user <b>{ADMIN_DEMO.username}</b> / pass <b>{ADMIN_DEMO.password}</b></>
                : <>Demo login — user <b>{DEMO.username}</b> / pass <b>{DEMO.password}</b></>}
            </p>
          </form>
        )}

        {step === 2 && (
          <form onSubmit={(e) => { e.preventDefault(); setStep(3); setErr(""); }}>
            <h3 style={{ fontSize: 22, marginBottom: 6 }}>Choose Verification Method</h3>
            <p className="muted" style={{ marginTop: 0 }}>Select where you would like to receive your one-time verification code.</p>
            <label style={{ display: "block", fontSize: 15, margin: "14px 0 4px" }}>Verification Method <span className="req">*</span></label>
            <div className="method">
              <label className={method === "sms" ? "active" : ""}>
                <input type="radio" checked={method === "sms"} onChange={() => setMethod("sms")} /> SMS ({sms})
              </label>
              <label className={method === "email" ? "active" : ""}>
                <input type="radio" checked={method === "email"} onChange={() => setMethod("email")} /> Email ({mail})
              </label>
            </div>
            <div className="row">
              <button type="button" className="btn ghost sm" onClick={() => setStep(1)}>Back</button>
              <button type="submit" className="btn gold sm">Send OTP</button>
            </div>
          </form>
        )}

        {step === 3 && (
          <form onSubmit={verify}>
            <h3 style={{ fontSize: 22, marginBottom: 6 }}>Enter Verification Code</h3>
            <p className="muted" style={{ marginTop: 0 }}>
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
              <button type="submit" className="btn sm">Verify &amp; Continue</button>
            </div>
          </form>
        )}
      </div>
      <p className="auth-foot">🔒 Protected by multi-factor authentication · placeholder branding</p>
    </div>
  );
}
