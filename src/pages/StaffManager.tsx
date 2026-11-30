import { useEffect, useMemo, useState } from "react";
import { Crumb, Combobox, EmptyState, Field, Notice } from "./ui";
import { Icon } from "../icons";
import { Credential } from "./Credential";
import { PasswordSection } from "./PasswordSection";
import { adminSetStaffPassword } from "../staff";
import { useAccess, useUser } from "../auth";
import { PERMISSIONS, ALL_PERMISSIONS, CLERK_PERMISSIONS, DEFAULT_CLERK, DEFAULT_OPERATOR, MAX_OPERATORS, type Permission } from "../permissions";
import { clerksOf, createStaff, operatorsOf, removeStaff, resetStaffPassword, suggestUsernames, updateStaff, USERNAME_RE, useStaff, type StaffAccount, type StaffRole } from "../staff";
import { EMAIL_RE, normalisePhone } from "../validation";

const fmtDate = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "Never");
const ADMIN_LABEL = "System Administrator (no operator)";

export default function StaffManager({ kind }: { kind: StaffRole }) {
  const access = useAccess();
  const me = useUser();
  const staff = useStaff();
  const isAdmin = access.role === "admin";
  const isOp = kind === "operator";
  const label = isOp ? "operator" : "data clerk";

  const operators = useMemo(() => operatorsOf(staff), [staff]);
  const rows = useMemo(() => (isOp ? operators : clerksOf(staff, isAdmin ? undefined : me.id)), [staff, isOp, isAdmin, me.id, operators]);

  const [q, setQ] = useState("");
  const [status, setStatus] = useState<"all" | "active" | "suspended">("all");
  const [drawer, setDrawer] = useState<null | { mode: "create" } | { mode: "edit"; id: string }>(null);
  const [reveal, setReveal] = useState<null | { name: string; id: string; pw: string; email: string; phone: string }>(null);
  const [removing, setRemoving] = useState<null | { acc: StaffAccount; transfer: string }>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const atLimit = isOp && operators.length >= MAX_OPERATORS;
  const nameOf = (id: string) => (id === "admin" ? "System Administrator" : staff.find((x) => x.id === id)?.name ?? id);

  const shown = rows.filter((a) => {
    if (status !== "all" && a.status !== status) return false;
    const n = q.trim().toLowerCase();
    return !n || [a.name, a.id, a.email, a.phone].join(" ").toLowerCase().includes(n);
  });

  function toggleStatus(a: StaffAccount) {
    const next = a.status === "active" ? "suspended" : "active";
    updateStaff(a.id, { status: next });
    setBanner(`${a.name} was ${next === "suspended" ? "suspended — they are signed out and can’t sign in" : "reactivated"}.`);
  }
  async function resetPw(a: StaffAccount) {
    const pw = await resetStaffPassword(a.id);
    if (pw) { setReveal({ name: a.name, id: a.id, pw, email: a.email, phone: a.phone }); setBanner(null); }
  }
  function confirmRemove() {
    if (!removing) return;
    const { acc, transfer } = removing;
    const target = transfer && transfer !== "suspend" ? transfer : null;
    const moved = removeStaff(acc.id, target);
    setRemoving(null);
    setBanner(`${acc.name} was removed.${moved ? (target ? ` Their ${moved} data clerk${moved === 1 ? "" : "s"} moved to ${nameOf(target)}.` : ` Their ${moved} data clerk${moved === 1 ? " was" : "s were"} suspended.`) : ""}`);
  }

  const clerkCount = (opId: string) => clerksOf(staff, opId).length;

  return (
    <>
      <Crumb
        title={isOp ? "Operators" : "Data clerks"}
        path={isOp ? "Admin › Operators" : isAdmin ? "Admin › Data clerks" : "Staff › Data clerks"}
        subtitle={isOp
          ? "Operators are staff you choose and give specific privileges. They create and manage the data clerks."
          : isAdmin ? "Data clerks do the day-to-day data work. Each is managed by an operator, within the privileges that operator holds."
          : "Create and manage your data clerks. You can give them only privileges that you hold yourself."}
      />

      {banner && <Notice kind="success" onClose={() => setBanner(null)}>{banner}</Notice>}
      {reveal && <Credential name={reveal.name} id={reveal.id} password={reveal.pw} email={reveal.email} phone={reveal.phone} title="New temporary password" onDone={() => setReveal(null)} />}

      {/* ---- capacity / summary ---- */}
      {isOp ? (
        <div className="card meter-card">
          <div className="row" style={{ alignItems: "flex-end" }}>
            <div>
              <div className="muted" style={{ fontSize: 12.5, fontWeight: 700, letterSpacing: ".5px", textTransform: "uppercase" }}>Operator accounts</div>
              <div style={{ fontSize: 28, fontWeight: 700, color: "var(--navy)", lineHeight: 1.2 }}>{operators.length} <span className="muted" style={{ fontSize: 18, fontWeight: 600 }}>of {MAX_OPERATORS}</span></div>
            </div>
            <button className="btn sm" disabled={atLimit} onClick={() => { setReveal(null); setDrawer({ mode: "create" }); }}>+ Add operator</button>
          </div>
          <div className="meter" aria-hidden="true"><div style={{ width: `${(operators.length / MAX_OPERATORS) * 100}%` }} /></div>
          <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>
            {atLimit ? `You have reached the limit of ${MAX_OPERATORS} operators. Remove one to add another.` : `You can add ${MAX_OPERATORS - operators.length} more. There is no limit on data clerks.`}
          </p>
        </div>
      ) : (
        <div className="listbar">
          <button className="btn sm" onClick={() => { setReveal(null); setDrawer({ mode: "create" }); }}
            disabled={isAdmin ? false : !access.can("clerks.manage")}>+ Add data clerk</button>
          <span className="muted" style={{ fontSize: 13.5 }}>{rows.length} data clerk{rows.length === 1 ? "" : "s"} · no limit</span>
        </div>
      )}

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        <div className="mfilters">
          <div className="search" style={{ maxWidth: "none", flex: 2, minWidth: 220 }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${label}s by name, username or contact…`} aria-label={`Search ${label}s`} />
            <button title="Clear" aria-label="Clear search" onClick={() => setQ("")}>×</button>
          </div>
          <div className="pill-tabs" role="tablist" aria-label="Status">
            {([["all", "All"], ["active", "Active"], ["suspended", "Suspended"]] as const).map(([k, l]) => (
              <button key={k} role="tab" aria-selected={status === k} className={status === k ? "on" : ""} onClick={() => setStatus(k)}>{l}</button>
            ))}
          </div>
        </div>

        {removing && (
          <div className="bulkbar">
            <div className="confirm" role="alertdialog" aria-label="Confirm removal">
              <p><b>Remove {removing.acc.name}?</b> Their account is deleted and they can no longer sign in. This can’t be undone.</p>
              {removing.acc.role === "operator" && clerkCount(removing.acc.id) > 0 && (
                <div style={{ margin: "10px 0", maxWidth: 420 }}>
                  <p className="muted" style={{ fontSize: 13.5 }}>
                    They manage <b>{clerkCount(removing.acc.id)}</b> data clerk{clerkCount(removing.acc.id) === 1 ? "" : "s"}. What should happen to them?
                  </p>
                  <Combobox clearable={false} value={removing.transfer === "suspend" || !removing.transfer ? "Suspend them" : `Move to ${nameOf(removing.transfer)}`}
                    options={["Suspend them", ...operators.filter((o) => o.id !== removing.acc.id && o.status === "active").map((o) => `Move to ${o.name}`)]}
                    onChange={(v) => setRemoving({ ...removing, transfer: v === "Suspend them" ? "suspend" : operators.find((o) => `Move to ${o.name}` === v)?.id ?? "suspend" })} />
                </div>
              )}
              <div className="toolbar" style={{ margin: "10px 0 0" }}>
                <button className="btn danger sm" onClick={confirmRemove}>Remove {removing.acc.role === "operator" ? "operator" : "data clerk"}</button>
                <button className="btn ghost sm" onClick={() => setRemoving(null)}>Cancel</button>
              </div>
            </div>
          </div>
        )}

        <div className="mtable">
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Contact</th>
                <th>Privileges</th>
                {isOp ? <th>Data clerks</th> : isAdmin && <th>Managed by</th>}
                <th>Status</th>
                <th>Last sign-in</th>
                <th style={{ width: 1 }}></th>
              </tr>
            </thead>
            <tbody>
              {shown.map((a) => (
                <tr key={a.id}>
                  <td><b>{a.name}</b><div className="muted mono" style={{ fontSize: 12.5 }}>{a.id}</div></td>
                  <td className="muted" style={{ fontSize: 13 }}>{a.email || "—"}<div>{a.phone || ""}</div></td>
                  <td style={{ maxWidth: 280 }}>
                    {a.permissions.length === 0 ? <span className="muted">No privileges</span> : (
                      <div className="permchips" title={a.permissions.map((p) => PERMISSIONS[p].label).join(", ")}>
                        {a.permissions.slice(0, 2).map((p) => <span key={p} className="tag pending">{PERMISSIONS[p].label}</span>)}
                        {a.permissions.length > 2 && <span className="tag pending">+{a.permissions.length - 2} more</span>}
                      </div>
                    )}
                  </td>
                  {isOp ? <td>{clerkCount(a.id)}</td> : isAdmin && <td className="muted" style={{ fontSize: 13 }}>{nameOf(a.createdBy)}</td>}
                  <td>
                    <span className={`tag ${a.status === "active" ? "ok" : "err"}`}>{a.status === "active" ? "Active" : "Suspended"}</span>
                    {a.mustChange && <div className="muted" style={{ fontSize: 12 }}>Hasn’t set a password yet</div>}
                  </td>
                  <td className="muted" style={{ fontSize: 13, whiteSpace: "nowrap" }}>{fmtDate(a.lastSignIn)}</td>
                  <td>
                    <div className="rowacts">
                      <button className="btn ghost sm" onClick={() => { setReveal(null); setDrawer({ mode: "edit", id: a.id }); }}>Edit</button>
                      <button className="btn ghost sm" onClick={() => resetPw(a)}>Reset password</button>
                      <button className="btn ghost sm" onClick={() => toggleStatus(a)}>{a.status === "active" ? "Suspend" : "Reactivate"}</button>
                      <button className="btn ghost sm" style={{ color: "var(--err)", borderColor: "#f0c4c4" }} onClick={() => setRemoving({ acc: a, transfer: "suspend" })}>Remove</button>
                    </div>
                  </td>
                </tr>
              ))}
              {shown.length === 0 && (
                <tr><td colSpan={7} style={{ padding: 8 }}>
                  {rows.length === 0 ? (
                    <EmptyState title={`No ${label}s yet`} note={isOp ? "Add your first operator, choose what they may do, and they will be able to create data clerks." : "Add a data clerk and choose what they may do."} />
                  ) : <p className="muted" style={{ textAlign: "center", padding: 24, margin: 0 }}>No {label}s match these filters.</p>}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {drawer && (
        <StaffDrawer
          key={drawer.mode === "edit" ? drawer.id : "new"}
          kind={kind}
          account={drawer.mode === "edit" ? staff.find((s) => s.id === drawer.id) ?? null : null}
          onClose={() => setDrawer(null)}
          onSaved={(msg) => setBanner(msg)}
        />
      )}
    </>
  );
}

// ---------------------------------------------------------------------------------------------------------
function StaffDrawer({ kind, account, onClose, onSaved }: { kind: StaffRole; account: StaffAccount | null; onClose: () => void; onSaved: (msg: string) => void }) {
  const access = useAccess();
  const me = useUser();
  const staff = useStaff();
  const isAdmin = access.role === "admin";
  const operators = operatorsOf(staff);
  const label = kind === "operator" ? "operator" : "data clerk";
  const editing = !!account;

  const [name, setName] = useState(account?.name ?? "");
  const [username, setUsername] = useState(account?.id ?? "");
  const [email, setEmail] = useState(account?.email ?? "");
  const [phone, setPhone] = useState(account?.phone ?? "");
  const [managedBy, setManagedBy] = useState(account?.createdBy ?? (isAdmin ? "admin" : me.id));
  const [perms, setPerms] = useState<Permission[]>(account?.permissions ?? (kind === "operator" ? DEFAULT_OPERATOR : DEFAULT_CLERK));
  const [userTouched, setUserTouched] = useState(false);   // stop auto-filling once they type their own
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<null | { id: string; name: string; pw: string; email: string; phone: string }>(null);

  // A data clerk can hold only what the person managing them holds (and only the clerk-level privileges).
  const allowed: Permission[] = useMemo(() => {
    if (kind === "operator") return ALL_PERMISSIONS;
    const base = isAdmin ? (managedBy === "admin" ? null : staff.find((x) => x.id === managedBy)?.permissions ?? []) : access.permissions;
    return base ? CLERK_PERMISSIONS.filter((p) => base.includes(p)) : CLERK_PERMISSIONS;
  }, [kind, isAdmin, managedBy, staff, access.permissions]);

  useEffect(() => { setPerms((p) => p.filter((x) => allowed.includes(x))); }, [allowed.join(",")]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const suggestions = useMemo(() => (editing ? [] : suggestUsernames(name, staff)), [name, staff, editing]);
  // Fill the username from the name until the person types their own.
  useEffect(() => { if (!editing && !userTouched) setUsername(suggestions[0] ?? ""); }, [suggestions, editing, userTouched]);

  const unameState = useMemo(() => {
    const u = username.trim();
    if (!USERNAME_RE.test(u)) return { ok: false, msg: "Invalid" };
    if (staff.some((x) => x.id === u) || ["admin", "administrator", "root", "system", "operator", "clerk"].includes(u)) return { ok: false, msg: "Taken" };
    return { ok: true, msg: "" };
  }, [username, staff]);

  const toggle = (p: Permission) => setPerms((cur) => (cur.includes(p) ? cur.filter((x) => x !== p) : [...cur, p]));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const er: Record<string, string> = {};
    if (!/^[A-Za-z0-9][A-Za-z0-9'’. -]{1,79}$/.test(name.trim())) er.name = "Enter a name of at least 2 characters (letters, digits, spaces, . - ' only).";
    if (email.trim() && !EMAIL_RE.test(email.trim())) er.email = "That email address doesn’t look right.";
    const ph = phone.trim() ? normalisePhone(phone) : "";
    if (ph === null) er.phone = "Enter a valid Kenyan mobile number, e.g. 0712 345 678.";
    if (!er.email && !er.phone && !email.trim() && !ph) er.contact = "Add a phone number or an email so they can receive their sign-in codes.";
    setErrors(er); setFormError(null);
    if (Object.keys(er).length) {
      // the errors can be out of sight above the button, so say it here and scroll to the first one
      setFormError(Object.values(er).filter(Boolean).join(" "));
      setTimeout(() => document.querySelector<HTMLElement>(".dbody [aria-invalid=true], .dbody .notice")?.scrollIntoView({ block: "center", behavior: "smooth" }), 0);
      return;
    }

    const granted = perms.filter((p) => allowed.includes(p));
    if (editing && account) {
      updateStaff(account.id, { name: name.trim(), email: email.trim(), phone: ph ?? "", permissions: granted, ...(kind === "clerk" && isAdmin ? { createdBy: managedBy } : {}) });
      onSaved(`${name.trim()} was updated.`);
      onClose();
      return;
    }
    setBusy(true);
    const res = await createStaff({ id: username, name: name.trim(), role: kind, email: email.trim(), phone: ph ?? "", permissions: granted, createdBy: kind === "clerk" ? (isAdmin ? managedBy : me.id) : "admin" });
    setBusy(false);
    if (!res.ok) { setFormError(res.error); return; }
    onSaved(`${res.account.name} was added as ${kind === "operator" ? "an operator" : "a data clerk"}.`);
    setCreated({ id: res.account.id, name: res.account.name, pw: res.tempPassword, email: res.account.email, phone: res.account.phone });
  }

  const managerOptions = [ADMIN_LABEL, ...operators.map((o) => `${o.name} (${o.id})`)];
  const managerValue = managedBy === "admin" ? ADMIN_LABEL : (() => { const o = operators.find((x) => x.id === managedBy); return o ? `${o.name} (${o.id})` : managedBy; })();

  return (
    <>
      <div className="drawer-scrim" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-labelledby="staff-title">
        <header className="dhead">
          <div style={{ minWidth: 0 }}>
            <h2 id="staff-title">{created ? "Account created" : editing ? `Edit ${label}` : `Add ${label === "operator" ? "an operator" : "a data clerk"}`}</h2>
            {editing && account && <div className="dsub"><span className="mono">{account.id}</span><span className={`tag ${account.status === "active" ? "ok" : "err"}`}>{account.status === "active" ? "Active" : "Suspended"}</span></div>}
          </div>
          <div className="dnav"><button className="iconsq" aria-label="Close" onClick={onClose}><Icon name="close" size={16} /></button></div>
        </header>

        {created ? (
          <div className="dbody">
            <Credential name={created.name} id={created.id} password={created.pw} email={created.email} phone={created.phone} onDone={onClose} />
          </div>
        ) : (
          <form onSubmit={submit} style={{ display: "contents" }} noValidate>
            <div className="dbody">

              <div className="section-title" style={{ margin: "4px 0 12px" }}>Account</div>
              <div className="form-grid">
                <Field label="Full name" req span={2}>
                  <input className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!errors.name} />
                  {errors.name && <p className="field-err" role="alert">{errors.name}</p>}
                </Field>
                <Field label="Username" req span="full">
                  <div className="ifield uname-field">
                    <span className="lead-at" aria-hidden="true">@</span>
                    <input className="input mono" value={username} onChange={(e) => { setUserTouched(true); setUsername(e.target.value.toLowerCase().replace(/\s/g, "")); }} readOnly={editing} aria-readonly={editing}
                      style={editing ? { background: "#f8f9fc" } : undefined} placeholder="jane.doe" autoComplete="off" spellCheck={false} />
                    {!editing && username && (
                      <span className={`uavail ${unameState.ok ? "ok" : "bad"}`}>{unameState.ok ? "✓ Available" : unameState.msg}</span>
                    )}
                  </div>
                  {!editing && suggestions.length > 0 && (
                    <div className="sugg" role="group" aria-label="Suggested usernames">
                      <span className="sugg-l"><Icon name="info" size={13} /> Suggested from the name</span>
                      {suggestions.map((u) => <button key={u} type="button" className={u === username ? "on" : ""} onClick={() => { setUserTouched(true); setUsername(u); }}>{u}</button>)}
                    </div>
                  )}
                  <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>{editing ? "Can’t be changed" : "4–20 characters: letters, digits, dot, dash or underscore. Used to sign in."}</div>
                </Field>
                <Field label="Email" span={2}>
                  <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} aria-invalid={!!errors.email || !!errors.contact} />
                  {errors.email && <p className="field-err" role="alert">{errors.email}</p>}
                </Field>
                <Field label="Phone" span={2}>
                  <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" placeholder="0712 345 678" aria-invalid={!!errors.phone} />
                  {errors.phone && <p className="field-err" role="alert">{errors.phone}</p>}
                </Field>
                {kind === "clerk" && isAdmin && (
                  <Field label="Managed by" span="full">
                    <Combobox clearable={false} value={managerValue} options={managerOptions}
                      onChange={(v) => setManagedBy(v === ADMIN_LABEL ? "admin" : operators.find((o) => `${o.name} (${o.id})` === v)?.id ?? "admin")} />
                    <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>A data clerk can never hold more than the operator who manages them.</div>
                  </Field>
                )}
              </div>

              <div className="section-title" style={{ margin: "22px 0 4px" }}>Privileges</div>
              <p className="muted" style={{ margin: "0 0 10px", fontSize: 13.5 }}>
                {kind === "operator"
                  ? "Choose what this operator may do. They can pass on only the “clerk-level” privileges to the data clerks they manage."
                  : isAdmin ? "Choose what this data clerk may do." : "You can give only privileges that you hold yourself."}
              </p>
              <div style={{ display: "flex", gap: 14, marginBottom: 8 }}>
                <button type="button" className="link" style={{ fontSize: 13 }} onClick={() => setPerms((kind === "operator" ? DEFAULT_OPERATOR : DEFAULT_CLERK).filter((p) => allowed.includes(p)))}>Recommended set</button>
                <button type="button" className="link" style={{ fontSize: 13 }} onClick={() => setPerms([...allowed])}>Select all</button>
                <button type="button" className="link" style={{ fontSize: 13, color: "var(--muted)" }} onClick={() => setPerms([])}>Clear all</button>
              </div>
              <div className="permlist">
                {ALL_PERMISSIONS.filter((p) => kind === "operator" || PERMISSIONS[p].clerk).map((p) => {
                  const ok = allowed.includes(p);
                  return (
                    <label key={p} className={`permrow ${ok ? "" : "off"}`}>
                      <input type="checkbox" checked={perms.includes(p)} disabled={!ok} onChange={() => toggle(p)} />
                      <span>
                        <b>{PERMISSIONS[p].label}{kind === "operator" && PERMISSIONS[p].clerk && <em className="tag pending" style={{ marginLeft: 8 }}>can be passed to clerks</em>}</b>
                        <small>{ok ? PERMISSIONS[p].help : "Not available — the person managing this account doesn’t hold it."}</small>
                      </span>
                    </label>
                  );
                })}
              </div>
              {editing && account && (
                <PasswordSection name={account.name} username={account.id} email={account.email} phone={account.phone} onSet={(pw) => adminSetStaffPassword(account.id, pw)} />
              )}
              {!editing && <p className="muted" style={{ fontSize: 12.5, margin: "16px 0 0" }}>A temporary password is generated when you create the account. It is shown once, and they must choose their own at first sign-in.</p>}
            </div>

            <footer className="dfoot" style={{ flexWrap: "wrap" }}>
              {formError && <div style={{ flexBasis: "100%" }}><Notice title="Can’t save yet" onClose={() => setFormError(null)}>{formError}</Notice></div>}
              <button type="submit" className="btn sm" disabled={busy}>{editing ? "Save changes" : `Create ${label} account`}</button>
              <span style={{ flex: 1 }} />
              <button type="button" className="btn ghost sm" onClick={onClose}>Cancel</button>
            </footer>
          </form>
        )}
      </aside>
    </>
  );
}
