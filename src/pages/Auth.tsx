import { useEffect, useState } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Shield } from "../Logo";
import { Icon } from "../icons";
import { DEMO, ADMIN_DEMO, maskEmail, maskPhone } from "../mock";
import { useBranding } from "../branding";
import { Notice } from "./ui";
import { ECITIZEN_URL } from "../ecitizen";
import { authenticate, lookupUser, resetPassword, resolveMemberUsername, resolveAdminUsername, hasCustomPassword, restoreDemoPasswords, type Account } from "../creds";
import { authenticateStaff, lookupStaffUser, resolveStaffUsername, recordStaffSignIn, setStaffPassword, type StaffAccount, useStaff } from "../staff";
import { DEMO_STAFF, DEMO_STAFF_PASSWORD } from "../demoStaff";
import { ADMIN_USER, DEMO_USER, displayName, type User } from "../session";
import { logActivity } from "../activity";
import type { Role } from "../auth";

type Method = "sms" | "email";
type Mode = "member" | "operator" | "clerk" | "admin";
const EMPTY = ["", "", "", "", "", ""];

const MODES: { id: Mode; label: string }[] = [
  { id: "member", label: "Member" },
  { id: "operator", label: "Operator" },
  { id: "clerk", label: "Data clerk" },
  { id: "admin", label: "Admin" },
];
const MODE_TITLE: Record<Mode, string> = { member: "Sign In", operator: "Operator Sign In", clerk: "Data Clerk Sign In", admin: "Administrator Sign In" };
const MODE_BADGE: Record<Exclude<Mode, "member">, string> = { operator: "Operator", clerk: "Data clerk", admin: "Administrator" };
const MODE_NOUN: Record<Mode, string> = { member: "member", operator: "operator", clerk: "data clerk", admin: "administrator" };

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

export default function Auth({ onLogin }: { onLogin: (role: Role, user: User) => void }) {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const asParam = params.get("as");
  const mode: Mode = asParam === "admin" || asParam === "operator" || asParam === "clerk" ? asParam : "member";
  const isAdmin = mode === "admin";
  const isStaff = mode === "operator" || mode === "clerk";
  const account: Account = isAdmin ? "admin" : "member";       // only used for the member / admin demo accounts
  const brand = useBranding();
  // demo staff accounts that still exist, for the hint under the staff sign-in
  const staffList = useStaff();
  const demoStaff = staffList.filter((a) => a.role === mode && DEMO_STAFF.some((d) => d.id === a.id));
  const loc = useLocation();
  const prefill = (loc.state as { username?: string } | null)?.username ?? "";

  // sign-in
  const [view, setView] = useState<"signin" | "reset" | "newpw">("signin");
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [username, setUsername] = useState(prefill);
  const [password, setPw] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [method, setMethod] = useState<Method>("sms");
  const [err, setErr] = useState("");
  const [otp, setOtp] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [, force] = useState(0);
  const [signedIn, setSignedIn] = useState<User | null>(null);
  const [staffAcc, setStaffAcc] = useState<StaffAccount | null>(null);
  const [cool, setCool] = useState(0);          // seconds until a new code can be requested
  const [info, setInfo] = useState("");
  const [resetUser, setResetUser] = useState<User | null>(null);
  const [flash] = useState(() => sessionStorage.getItem("ippms_flash") ?? "");   // e.g. "Your account was suspended"
  useEffect(() => { sessionStorage.removeItem("ippms_flash"); }, []);

  // password reset / first-time password
  const [rstep, setRStep] = useState<1 | 2 | 3 | 4>(1);
  const [rUser, setRUser] = useState("");
  const [rOtp, setROtp] = useState(EMPTY);
  const [np, setNp] = useState("");
  const [np2, setNp2] = useState("");
  const [showNp, setShowNp] = useState(false);

  // Masked contact details come from whoever we are talking to: the person signing in, the person resetting, or the demo account.
  const target: User = signedIn ?? resetUser ?? (isAdmin ? ADMIN_USER : DEMO_USER);
  const sms = target.phone ? maskPhone(target.phone) : "";
  const mail = target.email ? maskEmail(target.email) : "";
  const creds = isAdmin ? ADMIN_DEMO : DEMO;
  const custom = !isStaff && hasCustomPassword(account);

  const pct = view === "signin" ? (step === 1 ? 33 : step === 2 ? 66 : 100) : view === "newpw" ? 50 : rstep * 25;

  useEffect(() => {
    if (cool <= 0) return;
    const t = setTimeout(() => setCool((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cool]);
  useEffect(() => { setInfo(""); setCool(0); }, [view, step, rstep]);

  function resend(dest: string) {
    if (cool > 0) return;
    setCool(30); setOtp(EMPTY); setROtp(EMPTY); setErr("");
    setInfo(`We sent a new 6-digit code to ${dest}.`);
  }

  function resetAll() {
    setView("signin"); setStep(1); setRStep(1); setErr("");
    setUsername(""); setPw(""); setShowPw(false); setOtp(EMPTY);
    setRUser(""); setROtp(EMPTY); setNp(""); setNp2(""); setShowNp(false);
    setSignedIn(null); setResetUser(null); setStaffAcc(null);
  }
  function switchMode(m: Mode) {
    setParams(m === "member" ? {} : { as: m }, { replace: true });
    resetAll();
  }

  const failLog = (action: string, detail: string) =>
    logActivity({ category: "Sign-in", action, detail, outcome: "failure", actor: username.trim() || "(blank)", actorId: username.trim(), role: "anonymous" });

  async function signIn(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);

    // ---- operators and data clerks ----
    if (isStaff) {
      const res = await authenticateStaff(resolveStaffUsername(username), password);
      setBusy(false);
      if (!res.ok) {
        const suspended = res.reason === "suspended";
        failLog(`${MODE_NOUN[mode][0].toUpperCase() + MODE_NOUN[mode].slice(1)} sign-in failed`, suspended ? "Account is suspended" : "Wrong username or password");
        setErr(suspended ? "This account is suspended. Contact your administrator." : "Invalid username or password.");
        return;
      }
      if (res.account.role !== mode) {
        failLog(`${MODE_NOUN[mode][0].toUpperCase() + MODE_NOUN[mode].slice(1)} sign-in failed`, `A ${MODE_NOUN[res.account.role]} account was used on the ${MODE_NOUN[mode]} sign-in`);
        setErr(`That is a ${MODE_NOUN[res.account.role]} account. Choose “${res.account.role === "clerk" ? "Data clerk" : "Operator"}” under Sign in as.`);
        return;
      }
      setSignedIn(res.user); setStaffAcc(res.account); setMethod(res.user.phone ? "sms" : "email"); setErr("");
      if (res.account.mustChange) { setNp(""); setNp2(""); setView("newpw"); } else setStep(2);
      return;
    }

    // ---- members and the administrator ----
    const user = await authenticate(account, isAdmin ? resolveAdminUsername(username) : resolveMemberUsername(username), password);
    const okOther = !user && !isAdmin && !!(await authenticate("admin", resolveAdminUsername(username), password));
    setBusy(false);

    if (!user) failLog(isAdmin ? "Administrator sign-in failed" : "Sign-in failed", okOther ? "Administrator account used on the member sign-in" : "Wrong username or password");
    if (user) { setSignedIn(user); setMethod(user.phone ? "sms" : "email"); setErr(""); setStep(2); }
    else if (okOther) setErr("That is an administrator account. Choose “Admin” under Sign in as.");
    else setErr(isAdmin ? "Invalid administrator credentials." : "Invalid username or password. (Demo: see hint below.)");
  }

  function verify(e: React.FormEvent) {
    e.preventDefault();
    // Prototype accepts any 6-digit code.
    if (otp.join("").length === 6 && signedIn) {
      logActivity({
        category: "Sign-in", action: isAdmin ? "Administrator signed in" : isStaff ? `${MODE_NOUN[mode][0].toUpperCase() + MODE_NOUN[mode].slice(1)} signed in` : "Signed in",
        detail: "Password + one-time code", actor: displayName(signedIn), actorId: signedIn.id, role: mode,
      });
      if (isStaff) recordStaffSignIn(signedIn.id);
      onLogin(mode, signedIn); nav("/");
    } else {
      setErr("Enter the 6-digit code (any digits work in this demo).");
      logActivity({ category: "Sign-in", action: "Verification code rejected", outcome: "failure", detail: "Incomplete code",
        actor: signedIn ? displayName(signedIn) : "Unknown", actorId: signedIn?.id ?? "", role: "anonymous" });
    }
  }

  // ---- password reset ----
  function startReset() { setView("reset"); setRStep(1); setErr(""); setRUser(username); setROtp(EMPTY); setNp(""); setNp2(""); }

  function sendResetCode(e: React.FormEvent) {
    e.preventDefault();
    const u = isStaff ? lookupStaffUser(resolveStaffUsername(rUser)) : lookupUser(account, isAdmin ? resolveAdminUsername(rUser) : resolveMemberUsername(rUser));
    if (!u) {
      setErr(`No ${MODE_NOUN[mode]} account found for “${rUser.trim() || "…"}”.`);
      logActivity({ category: "Account", action: "Password reset requested for an unknown account", outcome: "failure", actor: rUser.trim() || "(blank)", actorId: rUser.trim(), role: "anonymous" });
      return;
    }
    logActivity({ category: "Account", action: "Password reset requested", actor: displayName(u), actorId: u.id, role: "anonymous" });
    setResetUser(u); setErr(""); setRStep(2);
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
    setBusy(true);
    if (isStaff) await setStaffPassword(resetUser!.id, np); else await resetPassword(account, resetUser!.id, np);
    setBusy(false);
    logActivity({ category: "Account", action: "Password changed through reset", actor: resetUser ? displayName(resetUser) : rUser.trim(), actorId: rUser.trim(), role: "anonymous" });
    setErr(""); setRStep(4);
  }

  // first sign-in with a temporary password: choose your own before going on
  async function saveFirstPassword(e: React.FormEvent) {
    e.preventDefault();
    if (!checks.every((c) => c.ok) || !staffAcc) return;
    setBusy(true); await setStaffPassword(staffAcc.id, np); setBusy(false);
    logActivity({ category: "Account", action: "Chose a new password at first sign-in", actor: displayName(signedIn!), actorId: staffAcc.id, role: "anonymous" });
    setNp(""); setNp2(""); setView("signin"); setStep(2);
  }

  const allOptions: { id: Method; icon: string; title: string; dest: string }[] = [
    { id: "sms", icon: "sms", title: "Text message (SMS)", dest: sms },
    { id: "email", icon: "mail", title: "Email", dest: mail },
  ];
  const options = allOptions.filter((o) => o.dest);   // only offer contact details the person actually has

  const heading = view === "reset" ? "Reset password" : view === "newpw" ? "Set your password" : MODE_TITLE[mode];
  const subtitle = view === "reset"
    ? "We'll verify it's you, then you can choose a new password."
    : view === "newpw" ? "You signed in with a temporary password. Choose your own to continue."
    : isAdmin ? "Restricted to authorised system administrators. Multi-factor authentication is required."
    : isStaff ? "For staff accounts issued by your administrator. Multi-factor authentication is required."
    : "Sign in securely using multi-factor authentication.";
  const userPlaceholder = isAdmin ? "Username, email or phone" : isStaff ? "Username, email or phone" : "National ID, email or phone";

  const passwordFields = (
    <>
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
    </>
  );

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="brand">
          {brand.logo ? <img className="login-logo" src={brand.logo} alt={`${brand.appName} logo`} /> : <Shield size={64} />}
          <div className="login-app">{brand.appName}</div>
          {mode !== "member" && <span className="pill-badge" style={{ background: "var(--navy)", color: "#fff" }}>{MODE_BADGE[mode]}</span>}
          <h1>{heading}</h1>
        </div>
        <p className="sub">{subtitle}</p>
        <div className="stepper" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}><span style={{ width: pct + "%" }} /></div>

        {/* ------------------------------ SIGN IN ------------------------------ */}
        {view === "signin" && step === 1 && (
          <form onSubmit={signIn}>
            {flash && <Notice kind="warning" title="You were signed out">{flash}</Notice>}

            <div className="field">
              <span className="lbl-like" id="signin-as">Sign in as</span>
              <div className="rolepick" role="tablist" aria-labelledby="signin-as">
                {MODES.map((m) => (
                  <button key={m.id} type="button" role="tab" aria-selected={mode === m.id} className={mode === m.id ? "on" : ""} onClick={() => switchMode(m.id)}>{m.label}</button>
                ))}
              </div>
            </div>

            <div className="field">
              <label htmlFor="u">Username, email or phone <span className="req">*</span></label>
              <div className="ifield">
                <Icon name="user" size={17} className="lead" />
                <input id="u" className="input" value={username} onChange={(e) => setUsername(e.target.value)}
                  placeholder={userPlaceholder} autoComplete="username" />
              </div>
            </div>
            <div className="field">
              <label htmlFor="p">{isStaff ? "Password (or temporary password)" : "Password"} <span className="req">*</span></label>
              <div className="ifield pw">
                <Icon name="lock" size={17} className="lead" />
                <input id="p" className="input" type={showPw ? "text" : "password"} value={password}
                  onChange={(e) => setPw(e.target.value)} autoComplete="current-password" />
                {password && <button type="button" onClick={() => setShowPw((v) => !v)}>{showPw ? "Hide" : "Show"}</button>}
              </div>
            </div>
            <button type="button" className="link" style={{ marginBottom: 12, fontSize: 14 }} onClick={startReset}>Forgot your password?</button>
            <div className="human-ok"><span className="ok">✓</span> Success!</div>
            {err && <Notice title="Couldn’t sign you in" onClose={() => setErr("")}>{err}</Notice>}
            <button className="btn" type="submit" disabled={busy}>{mode === "member" ? "Sign In" : `Sign in as ${MODE_NOUN[mode]}`}</button>

            {mode === "member" && (
              <>
                <div className="divider">OR</div>
                <a className="btn ghost" href={ECITIZEN_URL} rel="noopener noreferrer">Continue with eCitizen</a>
                <p className="center muted" style={{ marginTop: 16, fontSize: 14 }}>
                  Don't have an account? <button type="button" className="link" onClick={() => nav("/register")}>Create account</button>
                </p>
              </>
            )}

            {isStaff ? (
              <div className="demo-hint" style={{ flexDirection: "column", gap: 2 }}>
                <span>{mode === "operator" ? "Operator accounts are issued by the system administrator." : "Data clerk accounts are issued by an operator or the administrator."}</span>
                <span>You'll be given a username and a temporary password.</span>
                {demoStaff.map((a) => (
                  <span key={a.id}>
                    Demo {MODE_NOUN[mode]} · user <button type="button" className="link" onClick={() => { setUsername(a.id); setErr(""); }}><b>{a.id}</b></button>
                    {" "}pass <b>{DEMO_STAFF_PASSWORD[a.role]}</b>{a.status !== "active" && " (suspended)"}
                  </span>
                ))}
              </div>
            ) : (
              <div className="demo-hint">
                <span>{isAdmin ? "Demo admin" : "Demo login"}</span>
                <span>user <b>{creds.username}</b></span>
                {custom ? (
                  <span>pass <b>your new password</b> · <button type="button" className="link" onClick={() => { restoreDemoPasswords(); force((n) => n + 1); }}>restore demo</button></span>
                ) : (
                  <span>pass <b>{creds.password}</b></span>
                )}
              </div>
            )}
          </form>
        )}

        {/* first sign-in with a temporary password */}
        {view === "newpw" && (
          <form onSubmit={saveFirstPassword}>
            {passwordFields}
            <div className="row" style={{ marginTop: 16 }}>
              <button type="button" className="btn ghost sm" onClick={() => { resetAll(); }}>Cancel</button>
              <button type="submit" className="btn sm" disabled={busy || !checks.every((c) => c.ok)}>Save &amp; continue</button>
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
            <div className="demo-hint" style={{ marginTop: 0, marginBottom: 12 }}><span>Demo: enter any 6 digits, e.g. <b>123456</b></span></div>
            {info && !err && <Notice kind="success" title="New code sent" onClose={() => setInfo("")}>{info}</Notice>}
            {err && <Notice title="That code didn’t work" onClose={() => setErr("")}>{err}</Notice>}
            <p className="center muted" style={{ fontSize: 13 }}>{cool > 0 ? `You can request a new code in ${cool}s` : <>Didn't get it? <button type="button" className="link" onClick={() => resend(method === "sms" ? sms : mail)}>Resend code</button></>}</p>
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
              Enter your {isAdmin ? "administrator username" : isStaff ? "staff username" : "National ID / username"}, or the email or phone number on your account. We'll send a code to the phone or email on file.
            </p>
            <div className="field">
              <label htmlFor="ru">Username, email or phone <span className="req">*</span></label>
              <div className="ifield">
                <Icon name="user" size={17} className="lead" />
                <input id="ru" className="input" autoFocus value={rUser} onChange={(e) => setRUser(e.target.value)}
                  placeholder={userPlaceholder} autoComplete="username" />
              </div>
            </div>
            {err && <Notice title="Account not found" onClose={() => setErr("")}>{err}</Notice>}
            <div className="row">
              <button type="button" className="btn ghost sm" onClick={() => { setView("signin"); setErr(""); }}>← Back to sign in</button>
              <button type="submit" className="btn gold sm" disabled={!rUser.trim()}>Send reset code</button>
            </div>
          </form>
        )}

        {view === "reset" && rstep === 2 && (
          <form onSubmit={checkResetCode}>
            <h3 style={{ fontSize: 21, marginBottom: 4 }}>Enter the code</h3>
            <p className="muted" style={{ margin: 0, fontSize: 14.5 }}>We sent a 6-digit code to {[sms, mail].filter(Boolean).join(" and ")}.</p>
            <OtpBoxes value={rOtp} onChange={setROtp} />
            <div className="demo-hint" style={{ marginTop: 0, marginBottom: 12 }}><span>Demo: enter any 6 digits, e.g. <b>123456</b></span></div>
            {info && !err && <Notice kind="success" title="New code sent" onClose={() => setInfo("")}>{info}</Notice>}
            {err && <Notice title="That code didn’t work" onClose={() => setErr("")}>{err}</Notice>}
            <p className="center muted" style={{ fontSize: 13 }}>{cool > 0 ? `You can request a new code in ${cool}s` : <>Didn't get it? <button type="button" className="link" onClick={() => resend([sms, mail].filter(Boolean).join(" and "))}>Resend code</button></>}</p>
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
            {passwordFields}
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
