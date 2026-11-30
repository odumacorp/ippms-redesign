import { useEffect, useRef, useState } from "react";
import { Combobox, Field, Notice, PARTIES, COUNTIES } from "./ui";
import { Icon } from "../icons";
import { CONSTITUENCIES, wardsFor, pollingCentresFor, ETHNICITIES, GENDERS, RELIGIONS } from "../data/kenya";
import type { Member } from "../members";
import { EMAIL_RE, FULLNAME_RE, normalisePhone } from "../validation";

interface Form {
  name: string; phone: string; email: string; gender: string; dob: string; religion: string; ethnicity: string; pwd: boolean;
  party: string; county: string; constituency: string; ward: string; pollingCentre: string;
}

const toForm = (m: Member): Form => ({
  name: m.name, phone: m.phone, email: m.email, gender: m.gender ?? "", dob: m.dob ?? "", religion: m.religion ?? "", ethnicity: m.ethnicity ?? "", pwd: !!m.pwd,
  party: m.party ?? "", county: m.county ?? "", constituency: m.constituency ?? "", ward: m.ward ?? "", pollingCentre: m.pollingCentre ?? "",
});

export type MemberPatch = Partial<Omit<Member, "id">>;

import { PasswordSection } from "./PasswordSection";
import { adminSetMemberPassword } from "../creds";
import { logActivity } from "../activity";
import { useAccess } from "../auth";

export default function MemberDrawer({ member, position, total, hasPrev, hasNext, onPrev, onNext, onClose, onSave, changes }: {
  changes?: { key: string; label: string; from?: string; to?: string }[];
  member: Member; position: number; total: number; hasPrev: boolean; hasNext: boolean;
  onPrev: () => void; onNext: () => void; onClose: () => void;
  onSave: (id: string, patch: MemberPatch) => void;
}) {
  const isAdmin = useAccess().role === "admin";
  const ch = (key: string) => changes?.find((c) => c.key === key) ?? null;
  const [f, setF] = useState<Form>(() => toForm(member));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState<null | (() => void)>(null);   // navigation waiting on a decision about unsaved changes
  const first = useRef<HTMLInputElement>(null);

  const dirty = JSON.stringify(f) !== JSON.stringify(toForm(member));
  const set = (patch: Partial<Form>) => { setF((x) => ({ ...x, ...patch })); setErrors({}); };

  const warnRef = useRef<HTMLDivElement>(null);

  useEffect(() => { first.current?.focus(); }, []);
  // The unsaved-changes warning sits at the top of the panel: bring it into view, or the click seems to do nothing.
  useEffect(() => { if (pending) warnRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [pending]);

  // After a save the stored record changes (e.g. a phone typed as "0712 345 678" is kept as "+254712345678"),
  // so show the saved values — otherwise the form would still look as if it had unsaved changes.
  useEffect(() => { setF(toForm(member)); }, [member.updated]);   // eslint-disable-line react-hooks/exhaustive-deps

  /** Run `action` now, or first ask what to do with unsaved changes. */
  const guard = (action: () => void) => { if (dirty) setPending(() => action); else action(); };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") guard(onClose); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });                                    // re-bound each render so it always sees the latest `dirty`

  function validate(): MemberPatch | null {
    const er: Record<string, string> = {};
    if (!FULLNAME_RE.test(f.name.trim())) er.name = "Enter the person’s full name (letters only).";
    const phone = f.phone.trim() ? normalisePhone(f.phone) : "";
    if (phone === null) er.phone = "Enter a valid Kenyan mobile number, e.g. 0712 345 678 — or leave it blank.";
    if (f.email.trim() && !EMAIL_RE.test(f.email.trim())) er.email = "That email address doesn’t look right.";
    if (f.party && !PARTIES.includes(f.party)) er.party = "Pick a party from the list, or clear it to unregister.";
    setErrors(er);
    if (Object.keys(er).length) return null;
    return {
      name: f.name.trim(), phone: phone ?? "", email: f.email.trim(),
      gender: f.gender || undefined, dob: f.dob || undefined, religion: f.religion || undefined, ethnicity: f.ethnicity || undefined, pwd: f.pwd,
      party: f.party || null, county: f.county || null, constituency: f.constituency || null, ward: f.ward || null, pollingCentre: f.pollingCentre || null,
    };
  }

  /** Save, then optionally carry on (next member / close). Returns false when validation failed. */
  function save(after?: () => void): boolean {
    const patch = validate();
    if (!patch) return false;
    onSave(member.id, patch);
    after?.();
    return true;
  }

  const registered = !!f.party;

  return (
    <>
      <div className="drawer-scrim" onClick={() => guard(onClose)} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="drawer-title">
        <header className="dhead">
          <div style={{ minWidth: 0 }}>
            <h2 id="drawer-title">{member.name}</h2>
            <div className="dsub">
              <span className="mono">ID {member.id}</span>
              <span className={`tag ${member.party ? "ok" : "pending"}`}>{member.party ? "Registered" : "Unregistered"}</span>
            </div>
          </div>
          <div className="dnav">
            <button className="iconsq" aria-label="Previous member" disabled={!hasPrev} onClick={() => guard(onPrev)}><Icon name="chevron" size={16} className="flip" /></button>
            <span className="muted" style={{ fontSize: 13, whiteSpace: "nowrap" }}>{position > 0 ? `${position} of ${total}` : "—"}</span>
            <button className="iconsq" aria-label="Next member" disabled={!hasNext} onClick={() => guard(onNext)}><Icon name="chevron" size={16} /></button>
            <button className="iconsq" aria-label="Close" onClick={() => guard(onClose)}><Icon name="close" size={16} /></button>
          </div>
        </header>

        <div className="dbody">
          {Object.keys(errors).length > 0 && <Notice title="Please check the details" onClose={() => setErrors({})}>Some fields need attention. They are marked below.</Notice>}

          {pending && (
            <div ref={warnRef}>
            <Notice kind="warning" title="You have unsaved changes"
              action={
                <span style={{ display: "inline-flex", gap: 14, flexWrap: "wrap" }}>
                  <button className="link" onClick={() => { const go = pending; if (save(() => go())) setPending(null); else setPending(null); }}>Save &amp; continue</button>
                  <button className="link" style={{ color: "var(--err)" }} onClick={() => { const go = pending; setPending(null); go(); }}>Discard changes</button>
                  <button className="link" onClick={() => setPending(null)}>Keep editing</button>
                </span>
              }>
              Save them before moving on, or they will be lost.
            </Notice>
            </div>
          )}

          {changes && changes.length > 0 && <div className="chg-note">The <span className="chg-badge"><i />Changed</span> fields were edited. {changes.some((c) => c.from !== undefined) ? "Each shows its value before the edit." : "The old values weren’t recorded for this notification."}</div>}
          <div className="section-title" style={{ margin: "4px 0 12px" }}>Personal details</div>
          <div className="form-grid">
            <Field label="Full name" changed={ch("name")} req span={2}>
              <input ref={first} className="input" value={f.name} onChange={(e) => set({ name: e.target.value })} aria-invalid={!!errors.name} />
              {errors.name && <p className="field-err" role="alert">{errors.name}</p>}
            </Field>
            <Field label="National ID / Passport" changed={ch("id")}>
              <input className="input" value={member.id} readOnly aria-readonly="true" style={{ background: "#f8f9fc" }} />
              <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Identifies the person — can’t be changed</div>
            </Field>
            <Field label="Date of birth" changed={ch("dob")}><input className="input" type="date" value={f.dob} onChange={(e) => set({ dob: e.target.value })} /></Field>
            <Field label="Phone number" changed={ch("phone")}>
              <input className="input" value={f.phone} onChange={(e) => set({ phone: e.target.value })} inputMode="tel" aria-invalid={!!errors.phone} />
              {errors.phone && <p className="field-err" role="alert">{errors.phone}</p>}
            </Field>
            <Field label="Email" changed={ch("email")}>
              <input className="input" type="email" value={f.email} onChange={(e) => set({ email: e.target.value })} aria-invalid={!!errors.email} />
              {errors.email && <p className="field-err" role="alert">{errors.email}</p>}
            </Field>
            <Field label="Gender" changed={ch("gender")}><Combobox value={f.gender} onChange={(v) => set({ gender: v })} options={GENDERS} placeholder="Select gender" /></Field>
            <Field label="Religion" changed={ch("religion")}><Combobox value={f.religion} onChange={(v) => set({ religion: v })} options={RELIGIONS} placeholder="Select religion" /></Field>
            <Field label="Ethnicity" changed={ch("ethnicity")} span={2}><Combobox value={f.ethnicity} onChange={(v) => set({ ethnicity: v })} options={ETHNICITIES} placeholder="Type to search ethnicity…" /></Field>
            <div className={`full ${ch("pwd") ? "fld-changed" : ""}`}>
              <label className="agree" style={{ marginTop: 0 }}>
                <input type="checkbox" checked={f.pwd} onChange={(e) => set({ pwd: e.target.checked })} />
                <span>Person with disability (PWD)</span>{ch("pwd") && <span className="chg-badge"><i />Changed</span>}
              </label>
            </div>
          </div>

          <div className="section-title" style={{ margin: "22px 0 12px" }}>Party registration</div>
          <div className="form-grid">
            <Field label="Party" changed={ch("party")} span="full">
              <Combobox value={f.party} onChange={(v) => set({ party: v })} options={PARTIES} placeholder="Unregistered — type to search a party" />
              <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>
                {registered ? "Clear the field to unregister this person." : "Pick a party to register this person."}
              </div>
              {errors.party && <p className="field-err" role="alert">{errors.party}</p>}
            </Field>
            <Field label="County" changed={ch("county")} span={2}>
              <Combobox value={f.county} onChange={(v) => set({ county: v, constituency: "", ward: "", pollingCentre: "" })} options={COUNTIES} placeholder="Type to search county…" />
            </Field>
            <Field label="Constituency" changed={ch("constituency")} span={2}>
              <Combobox value={f.constituency} onChange={(v) => set({ constituency: v, ward: "", pollingCentre: "" })} options={f.county ? CONSTITUENCIES[f.county] ?? [] : []} disabled={!f.county} />
            </Field>
            <Field label="Ward" changed={ch("ward")} span={2}>
              <Combobox value={f.ward} onChange={(v) => set({ ward: v, pollingCentre: "" })} options={wardsFor(f.constituency)} disabled={!f.constituency} />
            </Field>
            <Field label="Polling centre" changed={ch("pollingCentre")} span={2}>
              <Combobox value={f.pollingCentre} onChange={(v) => set({ pollingCentre: v })} options={pollingCentresFor(f.ward)} disabled={!f.ward} />
            </Field>
          </div>

          <p className="muted" style={{ fontSize: 12.5, margin: "18px 0 0" }}>
            Changes to the party and location also update what this person sees on their own Registration Status, and their contact details on their account. You can undo a save right after.
          </p>
          {isAdmin && (
            <PasswordSection name={member.name} username={member.id} email={member.email} phone={member.phone}
              onSet={async (pw) => {
                await adminSetMemberPassword(member, pw);
                logActivity({ category: "Account", action: `Password set by administrator for ${member.name}`, detail: `Member ${member.id}` });
              }} />
          )}
        </div>

        <footer className="dfoot">
          <button className="btn sm" disabled={!dirty} onClick={() => save()}>Save changes</button>
          <button className="btn ghost sm" disabled={!hasNext} onClick={() => (dirty ? save(onNext) : onNext())} title={dirty ? "Save, then open the next member" : "Open the next member"}>
            {dirty ? "Save & next" : "Next"} <Icon name="arrow" size={15} />
          </button>
          <span style={{ flex: 1 }} />
          {/* Cancel means "throw my edits away"; the × , Escape and the arrows still ask first. */}
          <button className="btn ghost sm" onClick={onClose}>{dirty ? "Cancel" : "Close"}</button>
        </footer>
      </aside>
    </>
  );
}
