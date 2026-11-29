import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Shield } from "../Logo";
import { Icon } from "../icons";
import { DEMO, ADMIN_DEMO } from "../mock";
import { verifyPassword, setPassword, hasCustomPassword, restoreDemoPasswords, type Account } from "../creds";
import type { Role } from "../auth";

type Method = "sms" | "email";
const EMPTY = ["", "", "", "", "", ""];

function OtpBoxes({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  return (
    <div className="otp-boxes">
      {value.map((d, i) => (
        <input key={i} inputMode="numeric" maxLength={1} value={d} aria-label={`Digit ${i + 1}`}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "");
            const next = [...value]; next[i] = v; onChange(next);
            if (v && i < 5) (e.target.nextElementSibling as HTMLInputElement)?.focus();
          }} />
      ))}
    </div>
  );
}

export default function Auth({ onLogin }: { onLogin: (role: Role) => void }) {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const isAdmin = params.get("as") === "admin";
  const account: Account = isAdmin ? "admin" : "member";

  // sign-in
  const [view, setView] = useState<"signin" | "reset">("signin");
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [username, setUsername] = useState("");
  const [password, setPw] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [method, setMethod] = useState<Method>("sms");
  const [err, setErr] = useState("");
  const [otp, setOtp] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [, force] = useState(0);

  // password reset
  const [rstep, setRStep] = useState<1 | 2 | 3 | 4>(1);
  const [rUser, setRUser] = useState("");
  const [rOtp, setROtp] = useState(EMPTY);
  const [np, setNp] = useState("");
  const [np2, setNp2] = useState("");
  const [showNp, setShowNp] = useState(false);

  const sms = isAdmin ? "+25*******01" : "+25*******00";
  const mail = isAdmin ? "s*******n@ippms.example" : "j*****e@example.com";
  const creds = isAdmin ? ADMIN_DEMO : DEMO;
  const custom = hasCustomPassword(account);

  const pct = view === "signin" ? (step === 1 ? 33 : step === 2 ? 66 : 100) : rstep * 25;

  function resetAll() {
    setView("signin"); setStep(1); setRStep(1); setErr("");
    setUsername(""); setPw(""); setShowPw(false); setOtp(EMPTY);
    setRUser(""); setROtp(EMPTY); setNp(""); setNp2(""); setShowNp(false);
  }
  function switchMode(admin: boolean) {
    setParams(admin ? { as: "admin" } : {}, { replace: true });
    resetAll();
  }

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const okHere = await verifyPassword(account, username, password);
    const okOther = !okHere && !isAdmin && (await verifyPassword("admin", username, password));
    setBusy(false);

    if (okHere) { setErr(""); setStep(2); }
    else if (okOther) setErr("That is an administrator account. Use “Sign in as administrator” below.");
    else setErr(isAdmin ? "Invalid administrator credentials." : "Invalid username or password. (Demo: see hint below.)");
  }

  function verify(e: React.FormEvent) {
    e.preventDefault();
    // Prototype accepts any 6-digit code.
    if (otp.join("").length === 6) { onLogin(isAdmin ? "admin" : "member"); nav("/"); }
    else setErr("Enter the 6-digit code (any digits work in this demo).");
  }

  // ---- password reset ----
  function startReset() { setView("reset"); setRStep(1); setErr(""); setRUser(username); setROtp(EMPTY); setNp(""); setNp2(""); }

  function sendResetCode(e: React.FormEvent) {
    e.preventDefault();
    if (rUser.trim() !== creds.username) {
      setErr(`No ${isAdmin ? "administrator" : "member"} account found for “${rUser.trim() || "…"}”. (Demo: use ${creds.username}.)`);
      return;
    }
    setErr(""); setRStep(2);
  }
  function checkResetCode(e: React.FormEvent) {
    e.preventDefault();
    if (rOtp.join("").length === 6) { setErr(""); setRStep(3); }
    else setErr("Enter the 6-digit code (any digits work in this demo).");
  }
  const checks = [
    { ok: np.length >= 8, label: "At least 8 characters" },
    { ok: /[a-z]/.test(np) && /[A-Z]/.test(np), label: "Upper and lower case letters" },
    { ok: /\d/.test(np), label: "At least one number" },
    { ok: np.length > 0 && np === np2, label: "Both passwords match" },
  ];
  async function saveNewPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!checks.every((c) => c.ok)) return;
    setBusy(true); await setPassword(account, np); setBusy(false);
    setErr(""); setRStep(4);
  }

  const options: { id: Method; icon: string; title: string; dest: string }[] = [
    { id: "sms", icon: "sms", title: "Text message (SMS)", dest: sms },
    { id: "email", icon: "mail", title: "Email", dest: mail },
  ];

  const heading = view === "reset" ? "Reset password" : isAdmin ? "Administrator Sign In" : "Sign In";
  const subtitle = view === "reset"
    ? "We'll verify it's you, then you can choose a new password."
    : isAdmin ? "Restricted to authorised system administrators. Multi-factor authentication is required." : "Sign in securely using multi-factor authentication.";

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="brand">
          <Shield size={64} />
          {isAdmin && <span className="pill-badge" style={{ background: "var(--navy)", color: "#fff" }}>Administrator</span>}
          <h1>{heading}</h1>
        </div>
        <p className="sub">{subtitle}</p>
        <div className="stepper" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><span style={{ width: pct + "%" }} /></div>

        {/* ------------------------------ SIGN IN ------------------------------ */}
        {view === "signin" && step === 1 && (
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
                  onChange={(e) => setPw(e.target.value)} autoComplete="current-password" />
                {password && <button type="button" onClick={() => setShowPw((v) => !v)}>{showPw ? "Hide" : "Show"}</button>}
              </div>
            </div>
            <button type="button" className="link" style={{ marginBottom: 12, fontSize: 14 }} onClick={startReset}>Forgot your password?</button>
            <div className="human-ok"><span className="ok">✓</span> Success!</div>
            {err && <p role="alert" style={{ color: "var(--err)", fontSize: 14, margin: "0 0 12px" }}>{err}</p>}
            <button className="btn" type="submit" disabled={busy}>{isAdmin ? "Sign in as administrator" : "Sign In"}</button>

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
              {custom ? (
                <span>pass <b>your new password</b> · <button type="button" className="link" onClick={() => { restoreDemoPasswords(); force((n) => n + 1); }}>restore demo</button></span>
              ) : (
                <span>pass <b>{creds.password}</b></span>
              )}
            </div>
          </form>
        )}

        {view === "signin" && step === 2 && (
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

        {view === "signin" && step === 3 && (
          <form onSubmit={verify}>
            <h3 style={{ fontSize: 21, marginBottom: 4 }}>Enter verification code</h3>
            <p className="muted" style={{ margin: 0, fontSize: 14.5 }}>
              We sent a 6-digit code via {method === "sms" ? `SMS to ${sms}` : `email to ${mail}`}.
            </p>
            <OtpBoxes value={otp} onChange={setOtp} />
            {err && <p role="alert" style={{ color: "var(--err)", fontSize: 14 }}>{err}</p>}
            <p className="center muted" style={{ fontSize: 13 }}>Didn't get it? <button type="button" className="link">Resend code</button></p>
            <div className="row" style={{ marginTop: 10 }}>
              <button type="button" className="btn ghost sm" onClick={() => setStep(2)}>Back</button>
              <button type="submit" className="btn sm">Verify &amp; continue</button>
            </div>
          </form>
        )}

        {/* ------------------------------ RESET PASSWORD ------------------------------ */}
        {view === "reset" && rstep === 1 && (
          <form onSubmit={sendResetCode}>
            <h3 style={{ fontSize: 21, marginBottom: 4 }}>Find your account</h3>
            <p className="muted" style={{ margin: "0 0 16px", fontSize: 14.5 }}>
              Enter your {isAdmin ? "administrator username" : "National ID / username"}. We'll send a code to the phone and email on file ({sms} · {mail}).
            </p>
            <div className="field">
              <label htmlFor="ru">Username <span className="req">*</span></label>
              <div className="ifield">
                <Icon name="user" size={17} className="lead" />
                <input id="ru" className="input" autoFocus value={rUser} onChange={(e) => setRUser(e.target.value)}
                  placeholder={isAdmin ? "Administrator username" : "National ID / Username"} autoComplete="username" />
              </div>
            </div>
            {err && <p role="alert" style={{ color: "var(--err)", fontSize: 14, margin: "0 0 12px" }}>{err}</p>}
            <div className="row">
              <button type="button" className="btn ghost sm" onClick={() => { setView("signin"); setErr(""); }}>← Back to sign in</button>
              <button type="submit" className="btn gold sm" disabled={!rUser.trim()}>Send reset code</button>
            </div>
          </form>
        )}

        {view === "reset" && rstep === 2 && (
          <form onSubmit={checkResetCode}>
            <h3 style={{ fontSize: 21, marginBottom: 4 }}>Enter the code</h3>
            <p className="muted" style={{ margin: 0, fontSize: 14.5 }}>We sent a 6-digit code to {sms} and {mail}.</p>
            <OtpBoxes value={rOtp} onChange={setROtp} />
            {err && <p role="alert" style={{ color: "var(--err)", fontSize: 14 }}>{err}</p>}
            <p className="center muted" style={{ fontSize: 13 }}>Didn't get it? <button type="button" className="link">Resend code</button></p>
            <div className="row" style={{ marginTop: 10 }}>
              <button type="button" className="btn ghost sm" onClick={() => { setRStep(1); setErr(""); }}>Back</button>
              <button type="submit" className="btn sm">Continue</button>
            </div>
          </form>
        )}

        {view === "reset" && rstep === 3 && (
          <form onSubmit={saveNewPassword}>
            <h3 style={{ fontSize: 21, marginBottom: 4 }}>Choose a new password</h3>
            <p className="muted" style={{ margin: "0 0 16px", fontSize: 14.5 }}>Demo only — don't use a password you use anywhere else.</p>
            <div className="field">
              <label htmlFor="np">New password <span className="req">*</span></label>
              <div className="ifield pw">
                <Icon name="lock" size={17} className="lead" />
                <input id="np" className="input" autoFocus type={showNp ? "text" : "password"} value={np} onChange={(e) => setNp(e.target.value)} autoComplete="new-password" />
                {np && <button type="button" onClick={() => setShowNp((v) => !v)}>{showNp ? "Hide" : "Show"}</button>}
              </div>
            </div>
            <div className="field">
              <label htmlFor="np2">Confirm new password <span className="req">*</span></label>
              <div className="ifield">
                <Icon name="lock" size={17} className="lead" />
                <input id="np2" className="input" type={showNp ? "text" : "password"} value={np2} onChange={(e) => setNp2(e.target.value)} autoComplete="new-password" />
              </div>
            </div>
            <ul className="checks" aria-label="Password requirements">
              {checks.map((c) => <li key={c.label} className={c.ok ? "ok" : ""}><span>{c.ok ? "✓" : "○"}</span>{c.label}</li>)}
            </ul>
            <div className="row" style={{ marginTop: 16 }}>
              <button type="button" className="btn ghost sm" onClick={() => setRStep(2)}>Back</button>
              <button type="submit" className="btn sm" disabled={busy || !checks.every((c) => c.ok)}>Update password</button>
            </div>
          </form>
        )}

        {view === "reset" && rstep === 4 && (
          <div className="center">
            <div className="ok-ring"><Icon name="check" size={26} stroke={2.6} /></div>
            <h3 style={{ fontSize: 21, margin: "4px 0 6px" }}>Password updated</h3>
            <p className="muted" style={{ margin: "0 0 20px" }}>You can now sign in with your new password.</p>
            <button className="btn" onClick={() => { const u = rUser; resetAll(); setUsername(u.trim()); }}>Back to sign in</button>
          </div>
        )}
      </div>
    </div>
  );
}
