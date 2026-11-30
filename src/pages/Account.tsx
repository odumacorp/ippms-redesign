import { useState } from "react";
import { Link } from "react-router-dom";
import { Crumb, Field, EmptyState, Combobox, PARTIES, COUNTIES, Notice } from "./ui";
import { CONSTITUENCIES, wardsFor, pollingCentresFor, ETHNICITIES, GENDERS, RELIGIONS } from "../data/kenya";
import { useMembership, setMembership, type Membership } from "../membership";
import { maskPhone, maskEmail } from "../mock";
import { logActivity } from "../activity";
import { useUser } from "../auth";
import { displayName, initialsOf, upperName } from "../session";

function Profile({ badge }: { badge: React.ReactNode }) {
  const u = useUser();
  return (
    <div className="profile">
      <div className="avatar-lg">{initialsOf(u)}</div>
      <div className="who">
        <h3>{displayName(u)}</h3>
        <span>{[`ID No ${u.id}`, u.phone && maskPhone(u.phone), u.email && maskEmail(u.email)].filter(Boolean).join(" · ")}</span>
      </div>
      {badge}
    </div>
  );
}

function HowItWorks({ title, steps }: { title: string; steps: { b: string; t: string }[] }) {
  return (
    <>
      <div className="section-head"><h3>{title}</h3></div>
      <ol className="how">
        {steps.map((x) => <li key={x.b}><b>{x.b}</b><span>{x.t}</span></li>)}
      </ol>
    </>
  );
}

function Part({ v }: { v: string }) {
  const sample = v.includes("(sample)");
  const clean = v.replace(" (sample)", "");
  return <>{clean || "—"}{sample && <span className="tag pending" style={{ marginLeft: 8, fontSize: 11, verticalAlign: "middle" }}>sample</span>}</>;
}

function MembershipCard({ m }: { m: Membership }) {
  return (
    <div className="mcard">
      <div className="mcard-head">
        <div>
          <div className="label">Political party</div>
          <div className="party">{m.party}</div>
        </div>
        <span className="badge-active">● Active member</span>
      </div>
      <div className="dgrid">
        <div><div className="k">Application ref</div><div className="v mono">{m.ref}</div></div>
        <div><div className="k">Approved on</div><div className="v">{m.approvedOn}</div></div>
        <div><div className="k">Status</div><div className="v" style={{ color: "var(--ok)" }}>Approved</div></div>
        <div><div className="k">County</div><div className="v"><Part v={m.county} /></div></div>
        <div><div className="k">Constituency</div><div className="v"><Part v={m.constituency} /></div></div>
        <div><div className="k">Ward</div><div className="v"><Part v={m.ward} /></div></div>
        <div style={{ gridColumn: "1 / -1" }}><div className="k">Polling centre</div><div className="v"><Part v={m.pollingCentre} /></div></div>
      </div>
    </div>
  );
}

export function RegistrationStatus() {
  const m = useMembership();
  return (
    <>
      <Crumb subtitle="Your current standing on the party register." title="Membership Status" path="Membership Status" />
      <Profile badge={m ? <span className="badge-active">● Active member</span> : <span className="pill-badge">Not a member</span>} />

      {m ? (
        <MembershipCard m={m} />
      ) : (
        <>
          <div className="card state-card">
            <div className="ic">!</div>
            <h3>You're not registered with a political party</h3>
            <p>You are not a registered member of any political party. Join one to take part in its activities, vote in its elections and hold office.</p>
            <div className="toolbar" style={{ justifyContent: "center", marginBottom: 0 }}>
              <Link to="/account/registration" className="btn sm" style={{ textDecoration: "none" }}>Register with a party</Link>
              <Link to="/account/clearance" className="btn ghost sm" style={{ textDecoration: "none" }}>Request clearance</Link>
            </div>
          </div>
          <HowItWorks title="How registration works" steps={[
            { b: "Choose a party", t: "Pick the political party you want to join from the register." },
            { b: "Confirm your details", t: "Check your personal details and tell us where you vote." },
            { b: "Get your membership", t: "Your application is processed and shows here once approved." },
          ]} />
        </>
      )}
    </>
  );
}

export function MembershipRegistration() {
  const m = useMembership();
  const u = useUser();

  const [surname, setSurname] = useState(u.surname.toUpperCase());
  const [otherNames, setOtherNames] = useState(u.firstName.toUpperCase());
  const [gender, setGender] = useState("Male");
  const [dob, setDob] = useState(u.dob ?? "");
  const [email, setEmail] = useState(u.email);
  const [phone, setPhone] = useState(u.phone);
  const [religion, setReligion] = useState("");
  const [ethnicity, setEthnicity] = useState("");
  const [party, setParty] = useState("");
  const [pwd, setPwd] = useState(false);
  const [county, setCounty] = useState("");
  const [constituency, setConstituency] = useState("");
  const [ward, setWard] = useState("");
  const [polling, setPolling] = useState("");
  const [done, setDone] = useState(false);

  // Changing a parent field clears everything below it.
  function pickCounty(v: string) { setCounty(v); setConstituency(""); setWard(""); setPolling(""); }
  function pickConstituency(v: string) { setConstituency(v); setWard(""); setPolling(""); }
  function pickWard(v: string) { setWard(v); setPolling(""); }

  const valid = surname && otherNames && dob && phone && party && county && constituency && ward;

  function submit() {
    // TEST MODE: applications are approved immediately (no review step).
    const ref = `MR-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 9000) + 1000)}`;
    setMembership({
      party, status: "Approved", ref, approvedOn: new Date().toLocaleDateString("en-GB"),
      county, constituency, ward, pollingCentre: polling,
    });
    setDone(true);
  }

  if (done || m) {
    return (
      <>
        <Crumb subtitle="Join a political party. Fields marked * are required." title="Membership Registration" path="Membership Registration" />
        {done && (
          <div className="alert good">
            <div className="ic">✓</div>
            <div>
              <h4>Application approved</h4>
              <p>Your membership was approved immediately. <span className="muted">(Test mode — there is no review step.)</span></p>
            </div>
          </div>
        )}
        {m && <MembershipCard m={m} />}
        <div className="card" style={{ marginTop: 18 }}>
          <div className="section-title">What would you like to do next?</div>
          <div className="toolbar" style={{ marginBottom: 6 }}>
            <Link to="/account/status" className="btn sm" style={{ textDecoration: "none" }}>View membership status</Link>
            <Link to="/account/clearance" className="btn ghost sm" style={{ textDecoration: "none" }}>Request clearance</Link>
            <Link to="/account/resignation" className="btn ghost sm" style={{ textDecoration: "none", color: "var(--err)", borderColor: "#f0c4c4" }}>Resign from party</Link>
          </div>
          <p className="muted" style={{ margin: 0, fontSize: 13 }}>You can belong to one party at a time. To join another party, resign from this one first.</p>
        </div>
      </>
    );
  }

  return (
    <>
      <Crumb subtitle="Join a political party. Fields marked * are required." title="Membership Registration" path="Membership Registration" />
      <div className="banner info">
        <b>Test mode:</b> submitting this form approves your membership immediately — there is no review step.
      </div>
      <div className="card">
        <div className="section-title" style={{ marginBottom: 16 }}>Membership Details</div>
        <div className="form-grid">
          <Field label="Surname" req><input className="input" value={surname} onChange={(e) => setSurname(e.target.value)} /></Field>
          <Field label="Other Names" req><input className="input" value={otherNames} onChange={(e) => setOtherNames(e.target.value)} /></Field>
          <Field label="Gender">
            <Combobox value={gender} onChange={setGender} options={GENDERS} placeholder="Select gender" />
          </Field>
          <Field label="Date of Birth" req><input className="input" type="date" value={dob} onChange={(e) => setDob(e.target.value)} /></Field>

          <Field label="Email"><input className="input" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          <Field label="Phone Number" req><input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} /></Field>
          <Field label="Religion">
            <Combobox value={religion} onChange={setReligion} options={RELIGIONS} placeholder="Select religion" />
          </Field>
          <Field label="Ethnicity"><Combobox value={ethnicity} onChange={setEthnicity} options={ETHNICITIES} placeholder="Type to search ethnicity…" /></Field>

          <Field label="Party" req span={2}><Combobox value={party} onChange={setParty} options={PARTIES} placeholder="Type to search party…" /></Field>
          <div className="col-2" style={{ display: "flex", alignItems: "flex-end" }}>
            <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14 }}>
              <input type="checkbox" checked={pwd} onChange={(e) => setPwd(e.target.checked)} /> I am a person with disability (PWD)
            </label>
          </div>

          <Field label="County" req><Combobox value={county} onChange={pickCounty} options={COUNTIES} placeholder="Type to search county…" /></Field>
          <Field label="Constituency" req><Combobox value={constituency} onChange={pickConstituency} options={county ? CONSTITUENCIES[county] : []} disabled={!county} /></Field>
          <Field label="Ward" req><Combobox value={ward} onChange={pickWard} options={wardsFor(constituency)} disabled={!constituency} /></Field>
          <Field label="Polling Centre"><Combobox value={polling} onChange={setPolling} options={pollingCentresFor(ward)} disabled={!ward} /></Field>
        </div>
        <p className="muted" style={{ fontSize: 12.5, marginTop: 14, marginBottom: 0 }}>
          Constituency, Ward and Polling Centre depend on the one before them — pick the County first. Wards are real for Nairobi; other counties use sample wards, and all polling centres are samples.
        </p>
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <button className="btn sm" disabled={!valid} onClick={submit}>Submit &amp; approve (test)</button>
          <button className="btn ghost sm" onClick={() => { pickCounty(""); setParty(""); setEthnicity(""); }}>Reset</button>
        </div>
      </div>
    </>
  );
}

export function MembershipResignation() {
  const m = useMembership();
  const [reason, setReason] = useState("");
  const [note, setNote] = useState("");
  const [ack, setAck] = useState(false);
  const [resignedFrom, setResignedFrom] = useState<string | null>(null);

  const steps = [
    { b: "Give written notice", t: "Write to the Secretary General of your party to say you are resigning." },
    { b: "Notify the Registrar", t: "Tell the Registrar of Political Parties within seven days." },
    { b: "Removed from the register", t: "On receiving your notice, the Registrar removes your name from the party's membership register." },
  ];

  function confirm() {
    if (!m) return;
    setResignedFrom(m.party);
    setMembership(null);
    setReason(""); setNote(""); setAck(false);
  }

  return (
    <>
      <Crumb subtitle="Leave your current political party." title="Member Resignation" path="Member Resignation" />

      {resignedFrom && (
        <div className="alert good">
          <div className="ic">✓</div>
          <div>
            <h4>You have resigned from {resignedFrom}</h4>
            <p>Your name has been removed from the party's membership register. You can now join another party or request clearance.</p>
          </div>
        </div>
      )}

      {!m ? (
        <>
          <div className="card state-card">
            <div className="ic">!</div>
            <h3>You're not registered with a political party</h3>
            <p>You do not have an active party membership at the moment, so there is no membership to resign from.</p>
            <div className="toolbar" style={{ justifyContent: "center", marginBottom: 0 }}>
              <Link to="/account/registration" className="btn sm" style={{ textDecoration: "none" }}>Join a party</Link>
              <Link to="/account/status" className="btn ghost sm" style={{ textDecoration: "none" }}>View my status</Link>
            </div>
          </div>
          <HowItWorks title="How resignation works" steps={steps} />
        </>
      ) : (
        <>
          <MembershipCard m={m} />
          <HowItWorks title="Before you resign" steps={steps} />

          <div className="card" style={{ marginTop: 24 }}>
            <div className="section-title" style={{ marginBottom: 16 }}>Resignation details</div>
            <div className="form-grid">
              <Field label="Reason for resigning" span={2}>
                <Combobox value={reason} onChange={setReason} placeholder="Select a reason"
                  options={["I am joining another party", "I am running as an independent candidate", "I no longer support the party", "Personal reasons", "Other"]} />
              </Field>
              <Field label="Additional notes (optional)" span="full">
                <textarea className="input" rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add any details you would like on record…" />
              </Field>
            </div>
            <label style={{ display: "flex", alignItems: "flex-start", gap: 10, margin: "20px 0 4px", fontSize: 14, lineHeight: 1.5 }}>
              <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} style={{ marginTop: 3 }} />
              <span>I understand that I will be removed from the membership register of <b>{m.party}</b>, and that I must give the party's Secretary General written notice.</span>
            </label>
            <div className="toolbar" style={{ marginBottom: 0 }}>
              <button className="btn danger sm" disabled={!ack || !reason} onClick={confirm}>Confirm resignation</button>
              <Link to="/account/status" className="btn ghost sm" style={{ textDecoration: "none" }}>Cancel</Link>
            </div>
          </div>
        </>
      )}
    </>
  );
}

interface ClearanceReq {
  ref: string; fromParty: string; toParty: string | null; purpose: string; date: string; status: "Pending" | "Approved" | "Rejected";
}

const PURPOSES = ["To join another party", "To vie as an independent candidate", "Resignation clearance", "Other"] as const;

export function MembershipClearance() {
  const u = useUser();
  const m = useMembership();
  const storeKey = `ippms_clearance:${u.id}`;

  const [view, setView] = useState<"list" | "form">("list");
  const [reqs, setReqs] = useState<ClearanceReq[]>(() => { try { return JSON.parse(localStorage.getItem(storeKey) || "[]"); } catch { return []; } });
  const [q, setQ] = useState("");
  const [sent, setSent] = useState<string | null>(null);

  const [fromParty, setFromParty] = useState("");
  const [toParty, setToParty] = useState("");
  const [purpose, setPurpose] = useState<string>(PURPOSES[0]);
  const [agree, setAgree] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const joining = purpose === "To join another party";
  const from = m?.party ?? fromParty;                       // a member's current party is fixed; otherwise they pick (demo)

  function openForm() {
    setFromParty(m?.party ?? ""); setToParty(""); setPurpose(PURPOSES[0]); setAgree(false); setErrors({}); setSent(null); setView("form");
  }

  function submit() {
    const er: Record<string, string> = {};
    if (!from) er.from = "Choose the party you are leaving.";
    if (joining && !toParty) er.to = "Choose the party you want to join.";
    else if (joining && toParty === from) er.to = "That is the party you are leaving. Choose a different one.";
    if (!agree) er.agree = "Please confirm the declaration to continue.";
    setErrors(er);
    if (Object.keys(er).length) return;

    let current: ClearanceReq[] = [];
    try { current = JSON.parse(localStorage.getItem(storeKey) || "[]"); } catch { /* start fresh */ }
    const ref = `MC-${new Date().getFullYear()}-${String(current.length + 1).padStart(4, "0")}`;
    const next: ClearanceReq[] = [{ ref, fromParty: from, toParty: joining ? toParty : null, purpose, date: new Date().toLocaleDateString("en-GB"), status: "Pending" }, ...current];
    setReqs(next);
    localStorage.setItem(storeKey, JSON.stringify(next));
    logActivity({ category: "Applications", action: `Clearance requested (${ref})`, detail: joining ? `${from} → ${toParty}` : `${from} · ${purpose}` });
    setSent(ref);
    setView("list");
  }

  const filtered = reqs.filter((r) => [r.ref, r.fromParty, r.toParty ?? "", r.purpose, r.status].join(" ").toLowerCase().includes(q.toLowerCase()));
  const err = (k: string) => errors[k] && <p className="field-err" role="alert">{errors[k]}</p>;

  if (view === "form") {
    return (
      <>
        <Crumb subtitle="Tell us which party you are leaving, why, and which party you want to join." title="Make Clearance Application" path="My Membership Clearance Requests › Make Application" />

        {Object.keys(errors).length > 0 && (
          <Notice title="Please check your application" onClose={() => setErrors({})}>Some details are missing or need changing. They are marked below.</Notice>
        )}
        {!m && (
          <Notice kind="info" title="You aren't registered with a party yet">
            Clearance applies to members, so there is nothing to clear for you right now. For this demo you can still pick a party below to try the form.
          </Notice>
        )}

        <div className="card">
          <div className="section-title" style={{ marginBottom: 16 }}>Clearance Application</div>
          <div className="form-grid">
            <Field label="ID No / Passport" span={2}><input className="input" defaultValue={u.id} /></Field>
            <Field label="Applicant Names" span={2}><input className="input" defaultValue={upperName(u)} /></Field>

            <Field label="Purpose of clearance" req span="full">
              <Combobox value={purpose} onChange={(v) => { setPurpose(v); setErrors({}); }} clearable={false} options={[...PURPOSES]} />
            </Field>

            <Field label="Party you are leaving" req span={2}>
              {m ? (
                <input className="input" value={m.party} readOnly aria-readonly="true" style={{ background: "#f8f9fc" }} />
              ) : (
                <Combobox value={fromParty} onChange={(v) => { setFromParty(v); setErrors((x) => ({ ...x, from: "" })); }} options={PARTIES} clearable={false} placeholder="Type to search party…" />
              )}
              <div className="muted" style={{ fontSize: 12.5, marginTop: 5 }}>{m ? "Your current party" : "Pick the party you want to be cleared from"}</div>
              {err("from")}
            </Field>

            <Field label="New party" req={joining} span={2}>
              {joining ? (
                <Combobox value={toParty} onChange={(v) => { setToParty(v); setErrors((x) => ({ ...x, to: "" })); }}
                  options={PARTIES.filter((p) => p !== from)} clearable={false} placeholder="Type to search the party you want to join…" />
              ) : (
                <input className="input" disabled value={purpose === "To vie as an independent candidate" ? "Independent candidate (no party)" : "Not needed for this purpose"} />
              )}
              <div className="muted" style={{ fontSize: 12.5, marginTop: 5 }}>{joining ? "The party you want to move to" : "Only used when you are joining another party"}</div>
              {err("to")}
            </Field>

            <div className="full">
              <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14 }}>
                <input type="checkbox" checked={agree} onChange={(e) => { setAgree(e.target.checked); setErrors((x) => ({ ...x, agree: "" })); }} />
                I declare that the information provided is true and correct.
              </label>
              {err("agree")}
            </div>
          </div>
          <div className="toolbar" style={{ marginBottom: 0 }}>
            <button className="btn sm" onClick={submit}>Submit Application</button>
            <button className="btn ghost sm" onClick={() => setView("list")}>Cancel</button>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <Crumb subtitle="Request clearance to change party or to run as an independent candidate." title="My Membership Clearance Requests" path="My Membership Clearance Requests" />
      {sent && <Notice kind="success" title="Application submitted" onClose={() => setSent(null)}>Your clearance request <b>{sent}</b> is pending review.</Notice>}
      <div className="listbar">
        <button className="btn sm" onClick={openForm}>Make Application</button>
        <div className="search">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" />
          <button title="Search" aria-label="Search" onClick={(e) => (e.currentTarget.parentElement?.querySelector("input") as HTMLInputElement | null)?.focus()}>⌕</button>
          <button title="Clear" onClick={() => setQ("")}>×</button>
        </div>
      </div>
      <div className="card">
        {reqs.length === 0 ? (
          <EmptyState title="No clearance requests" note="You have not made any membership clearance requests. Click “Make Application” to request clearance." />
        ) : (
          <table>
            <thead><tr><th>Ref</th><th>Leaving</th><th>New party</th><th>Purpose</th><th>Date</th><th>Status</th></tr></thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.ref}>
                  <td className="mono">{r.ref}</td>
                  <td>{r.fromParty}</td>
                  <td>{r.toParty ?? <span className="muted">{r.purpose === "To vie as an independent candidate" ? "Independent" : "—"}</span>}</td>
                  <td>{r.purpose}</td>
                  <td>{r.date}</td>
                  <td><span className={`tag ${r.status === "Approved" ? "ok" : r.status === "Rejected" ? "err" : "warn"}`}>{r.status}</span></td>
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
