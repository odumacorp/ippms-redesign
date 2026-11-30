import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Shield } from "../Logo";
import { Icon } from "../icons";
import { useBranding } from "../branding";
import { accountExists, createAccount } from "../creds";
import { maskEmail, maskPhone } from "../mock";
import { upsertMember } from "../members";
import { logActivity } from "../activity";
import { Notice } from "./ui";
import { EMAIL_RE, NAME_RE, normalisePhone } from "../validation";

type DocType = "National ID" | "Passport";
type Method = "sms" | "email";
const EMPTY = ["", "", "", "", "", ""];


function Wizard({ step }: { step: 1 | 2 | 3 | 4 }) {
  const items = ["Request OTP", "Verify OTP", "Complete signup"];
  return (
    <ol className="wiz" aria-label="Sign-up progress">
      {items.map((label, i) => {
        const n = i + 1;
        const state = step > n ? "done" : step === n ? "active" : "";
        return (
          <li key={label} className={`w ${state}`} aria-current={step === n ? "step" : undefined}>
            <span className="n">{step > n ? <Icon name="check" size={16} stroke={3} /> : n}</span>
            <span className="t">{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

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

export default function Register() {
  const nav = useNavigate();
  const brand = useBranding();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{ title: string; text: string; action?: React.ReactNode } | null>(null);
  const [busy, setBusy] = useState(false);

  // step 1
  const [docType, setDocType] = useState<DocType>("National ID");
  const [docNo, setDocNo] = useState("");
  const [first, setFirst] = useState("");
  const [surname, setSurname] = useState("");
  const [method, setMethod] = useState<Method>("sms");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  // step 2
  const [otp, setOtp] = useState(EMPTY);
  const [cooldown, setCooldown] = useState(0);
  // step 3
  const [extra, setExtra] = useState("");           // the other contact, optional
  const [pw, setPw] = useState("");
  const [pw2, setPw2] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [agree, setAgree] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const phoneNorm = normalisePhone(phone);
  const destination = method === "sms" ? maskPhone(phoneNorm ?? "") : maskEmail(email.trim());

  // ---------- step 1 ----------
  function requestOtp(e: React.FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    const id = docNo.trim();
    if (!id) er.docNo = `Enter your ${docType === "National ID" ? "National ID" : "passport"} number.`;
    else if (docType === "National ID" && !/^\d{7,8}$/.test(id)) er.docNo = "A National ID has 7 or 8 digits.";
    else if (docType === "Passport" && !/^[A-Za-z0-9]{6,9}$/.test(id)) er.docNo = "A passport number has 6 to 9 letters or digits.";
    else if (accountExists(id)) er.docNo = "This number is already registered.";

    if (!NAME_RE.test(first.trim())) er.first = "Enter your first name (letters only).";
    if (!NAME_RE.test(surname.trim())) er.surname = "Enter your surname (letters only).";
    if (method === "sms" && !phoneNorm) er.phone = "Enter a valid Kenyan mobile number, e.g. 712 345 678.";
    if (method === "email" && !EMAIL_RE.test(email.trim())) er.email = "Enter a valid email address.";

    setErrors(er);
    if (Object.keys(er).length) {
      if (er.docNo === "This number is already registered.") {
        setNotice({
          title: "Account already exists",
          text: `An account already exists for this ${docType === "National ID" ? "National ID" : "passport"} number. Please sign in instead.`,
          action: <Link className="link" to="/login" state={{ username: id }}>Go to sign in →</Link>,
        });
      } else setNotice({ title: "Please check your details", text: "Some fields need attention. Fix the highlighted fields and try again." });
      return;
    }
    setNotice(null);
    setOtp(EMPTY); setCooldown(30); setStep(2);
  }

  // ---------- step 2 ----------
  function verifyOtp(e: React.FormEvent) {
    e.preventDefault();
    // Prototype accepts any 6-digit code.
    if (otp.join("").length !== 6) { setErrors({ otp: "Enter all 6 digits." }); setNotice({ title: "That code didn’t work", text: "Enter the 6-digit code we sent you (any digits work in this demo)." }); return; }
    setErrors({}); setNotice(null); setStep(3);
  }

  // ---------- step 3 ----------
  const checks = [
    { ok: pw.length >= 8, label: "At least 8 characters" },
    { ok: /[a-z]/.test(pw) && /[A-Z]/.test(pw), label: "Upper and lower case letters" },
    { ok: /\d/.test(pw), label: "At least one number" },
    { ok: pw.length > 0 && pw === pw2, label: "Both passwords match" },
  ];

  async function complete(e: React.FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (method === "sms" && extra.trim() && !EMAIL_RE.test(extra.trim())) er.extra = "That email address doesn't look right.";
    if (method === "email" && extra.trim() && !normalisePhone(extra)) er.extra = "Enter a valid Kenyan mobile number, or leave it blank.";
    if (!checks.every((c) => c.ok)) er.pw = "Your password doesn't meet all the requirements yet.";
    if (!agree) er.agree = "Please accept the terms to continue.";
    setErrors(er);
    if (Object.keys(er).length) { setNotice({ title: "Please check your details", text: "Some fields need attention. Fix the highlighted fields and try again." }); return; }
    setNotice(null);

    setBusy(true);
    await createAccount({
      id: docNo.trim(), docType, firstName: first.trim(), surname: surname.trim(),
      phone: method === "sms" ? phoneNorm! : normalisePhone(extra) ?? "",
      email: method === "email" ? email.trim() : extra.trim(),
    }, pw);
    upsertMember({
      id: docNo.trim(), name: `${first.trim()} ${surname.trim()}`, party: null, county: null, source: "Self sign-up",
      phone: method === "sms" ? phoneNorm! : normalisePhone(extra) ?? "", email: method === "email" ? email.trim() : extra.trim(),
    });
    logActivity({ category: "Account", action: "Account created", detail: `${docType} sign-up · code sent by ${method === "sms" ? "SMS" : "email"}`,
      actor: `${first.trim()} ${surname.trim()}`, actorId: docNo.trim(), role: "member" });
    setBusy(false);
    setStep(4);
  }

  const err = (k: string) => errors[k] && <p className="field-err" role="alert">{errors[k]}</p>;

  return (
    <div className="auth-wrap">
      <div className="auth-card wide">
        <div className="brand">
          {brand.logo ? <img className="login-logo" src={brand.logo} alt={`${brand.appName} logo`} /> : <Shield size={64} />}
          <div className="login-app">{brand.appName}</div>
          <h1>{step === 4 ? "Account created" : "Create Your Account"}</h1>
        </div>
        <p className="sub">{step === 4 ? "You're all set." : "Complete the steps below to create your account."}</p>
        {step < 4 && <Wizard step={step} />}

        {step < 4 && notice && <Notice title={notice.title} action={notice.action} onClose={() => setNotice(null)}>{notice.text}</Notice>}

        {/* ---------------------------- 1 · request OTP ---------------------------- */}
        {step === 1 && (
          <form onSubmit={requestOtp} noValidate>
            <div className="field">
              <label>Document type</label>
              <div className="seg" role="radiogroup" aria-label="Document type">
                {(["National ID", "Passport"] as DocType[]).map((t) => (
                  <label key={t} className={`sopt ${docType === t ? "active" : ""}`}>
                    <input type="radio" name="doc" checked={docType === t} onChange={() => { setDocType(t); setErrors((x) => ({ ...x, docNo: "" })); }} />
                    <span className="dot" />{t}
                  </label>
                ))}
              </div>
            </div>

            <div className="field">
              <label htmlFor="docno">Document number <span className="req">*</span></label>
              <input id="docno" className="input" value={docNo} onChange={(e) => setDocNo(e.target.value)} inputMode={docType === "National ID" ? "numeric" : "text"}
                placeholder="Enter National ID or Passport number" autoComplete="off" aria-invalid={!!errors.docNo} />
              {err("docNo")}
            </div>

            <div className="two">
              <div className="field">
                <label htmlFor="fn">First name <span className="req">*</span></label>
                <input id="fn" className="input" value={first} onChange={(e) => setFirst(e.target.value)} placeholder="Enter first name" autoComplete="given-name" aria-invalid={!!errors.first} />
                {err("first")}
              </div>
              <div className="field">
                <label htmlFor="sn">Surname <span className="req">*</span></label>
                <input id="sn" className="input" value={surname} onChange={(e) => setSurname(e.target.value)} placeholder="Enter surname" autoComplete="family-name" aria-invalid={!!errors.surname} />
                {err("surname")}
              </div>
            </div>

            <div className="field">
              <label>How would you like to receive your OTP?</label>
              <div className="seg" role="radiogroup" aria-label="OTP delivery">
                {([["sms", "SMS"], ["email", "Email"]] as [Method, string][]).map(([m, label]) => (
                  <label key={m} className={`sopt ${method === m ? "active" : ""}`}>
                    <input type="radio" name="method" checked={method === m} onChange={() => { setMethod(m); setErrors((x) => ({ ...x, phone: "", email: "" })); }} />
                    <span className="dot" />{label}
                  </label>
                ))}
              </div>
            </div>

            {method === "sms" ? (
              <div className="field">
                <label htmlFor="ph">Phone number <span className="req">*</span></label>
                <div className="phone">
                  <span className="cc"><span className="flag" aria-hidden="true" />+254</span>
                  <input id="ph" className="input" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="712 123456" autoComplete="tel-national" aria-invalid={!!errors.phone} />
                </div>
                {err("phone")}
              </div>
            ) : (
              <div className="field">
                <label htmlFor="em">Email address <span className="req">*</span></label>
                <div className="ifield">
                  <Icon name="mail" size={17} className="lead" />
                  <input id="em" className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" autoComplete="email" aria-invalid={!!errors.email} />
                </div>
                {err("email")}
              </div>
            )}

            <div className="row" style={{ marginTop: 8 }}>
              <span />
              <button type="submit" className="btn sm">Request OTP</button>
            </div>
          </form>
        )}

        {/* ---------------------------- 2 · verify OTP ---------------------------- */}
        {step === 2 && (
          <form onSubmit={verifyOtp}>
            <h3 style={{ fontSize: 20, marginBottom: 4 }}>Enter the code</h3>
            <p className="muted" style={{ margin: 0, fontSize: 14.5 }}>
              We sent a 6-digit code {method === "sms" ? "by SMS to" : "by email to"} <b>{destination}</b>.
            </p>
            <OtpBoxes value={otp} onChange={setOtp} />
            <div className="demo-hint" style={{ marginTop: 0, marginBottom: 12 }}><span>Demo: enter any 6 digits, e.g. <b>123456</b></span></div>
            {err("otp")}
            <p className="center muted" style={{ fontSize: 13 }}>
              {cooldown > 0
                ? <>You can request a new code in {cooldown}s</>
                : <>Didn't get it? <button type="button" className="link" onClick={() => { setCooldown(30); setOtp(EMPTY); }}>Resend code</button></>}
            </p>
            <div className="row" style={{ marginTop: 10 }}>
              <button type="button" className="btn ghost sm" onClick={() => { setStep(1); setErrors({}); setNotice(null); }}>← Change details</button>
              <button type="submit" className="btn sm">Verify</button>
            </div>
          </form>
        )}

        {/* ---------------------------- 3 · complete signup ---------------------------- */}
        {step === 3 && (
          <form onSubmit={complete} noValidate>
            <div className="verified">
              <span className="vi"><Icon name="check" size={16} stroke={3} /></span>
              <div>
                <b>{first.trim()} {surname.trim()}</b>
                <span>{docType} {docNo.trim()} · {destination} verified</span>
              </div>
            </div>

            {method === "sms" ? (
              <div className="field">
                <label htmlFor="x">Email address (optional)</label>
                <div className="ifield">
                  <Icon name="mail" size={17} className="lead" />
                  <input id="x" className="input" type="email" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="you@example.com" autoComplete="email" />
                </div>
                {err("extra")}
              </div>
            ) : (
              <div className="field">
                <label htmlFor="x">Phone number (optional)</label>
                <div className="phone">
                  <span className="cc"><span className="flag" aria-hidden="true" />+254</span>
                  <input id="x" className="input" value={extra} onChange={(e) => setExtra(e.target.value)} inputMode="tel" placeholder="712 123456" autoComplete="tel-national" />
                </div>
                {err("extra")}
              </div>
            )}

            <div className="field">
              <label htmlFor="pw">Create password <span className="req">*</span></label>
              <div className="ifield pw">
                <Icon name="lock" size={17} className="lead" />
                <input id="pw" className="input" type={showPw ? "text" : "password"} value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
                {pw && <button type="button" onClick={() => setShowPw((v) => !v)}>{showPw ? "Hide" : "Show"}</button>}
              </div>
            </div>
            <div className="field">
              <label htmlFor="pw2">Confirm password <span className="req">*</span></label>
              <div className="ifield">
                <Icon name="lock" size={17} className="lead" />
                <input id="pw2" className="input" type={showPw ? "text" : "password"} value={pw2} onChange={(e) => setPw2(e.target.value)} autoComplete="new-password" />
              </div>
            </div>
            <ul className="checks" aria-label="Password requirements">
              {checks.map((c) => <li key={c.label} className={c.ok ? "ok" : ""}><span>{c.ok ? "✓" : "○"}</span>{c.label}</li>)}
            </ul>
            {err("pw")}

            <label className="agree">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span>I confirm the details above are mine and agree to the terms of use and privacy notice.</span>
            </label>
            {err("agree")}

            <div className="row" style={{ marginTop: 14 }}>
              <button type="button" className="btn ghost sm" onClick={() => { setStep(2); setNotice(null); }}>Back</button>
              <button type="submit" className="btn sm" disabled={busy}>Create account</button>
            </div>
            <p className="muted center" style={{ fontSize: 12.5, marginTop: 14 }}>Demo only — don't use a password you use anywhere else.</p>
          </form>
        )}

        {/* ---------------------------- done ---------------------------- */}
        {step === 4 && (
          <div className="center">
            <div className="ok-ring"><Icon name="check" size={26} stroke={2.6} /></div>
            <h3 style={{ fontSize: 21, margin: "4px 0 6px" }}>Welcome, {first.trim()}!</h3>
            <p className="muted" style={{ margin: "0 0 6px" }}>Your account has been created.</p>
            <p className="muted" style={{ margin: "0 0 20px", fontSize: 14 }}>Sign in with your {docType} number <b>{docNo.trim()}</b> and the password you just chose.</p>
            <button className="btn" onClick={() => nav("/login", { state: { username: docNo.trim() } })}>Continue to sign in</button>
          </div>
        )}

        {step < 4 && (
          <div className="alt-foot">
            Already have an account? <Link to="/login" className="strong">Sign In</Link>
          </div>
        )}
      </div>
    </div>
  );
}
