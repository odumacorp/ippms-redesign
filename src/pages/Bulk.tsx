import { useMemo, useRef, useState } from "react";
import {
  BulkRow, RegMode, SAMPLE_CSV, parseCsv, dispatchOtps, verifyRow, revalidate, blankRow,
  beginAttestation, verifyAttestation, maskPhone, maskEmail,
} from "../mock";
import { Crumb, Combobox, PARTIES } from "./ui";
import { upsertMember } from "../members";
import { logActivity } from "../activity";
import { Link } from "react-router-dom";
import { useAccess, useUser } from "../auth";
import { displayName } from "../session";
import { submitBatch } from "../approvals";
import { notifySupervisors } from "../supervisors";
import { useStaff } from "../staff";

type Stage = 1 | 2 | 3 | 4;

// Spreadsheet formats read with the xlsx library: Excel workbooks and templates (old and new), OpenDocument, and tab-separated text.
const SHEET_TYPES = [".xlsx", ".xlsm", ".xlsb", ".xls", ".xltx", ".xltm", ".xlt", ".xml", ".ods", ".fods", ".tsv"];

export default function Bulk() {
  const access = useAccess();
  const me = useUser();
  const staff = useStaff();
  const isClerk = access.role === "clerk";
  const managerId = (() => { const m = staff.find((s) => s.id === me.id)?.createdBy ?? "admin"; return m === "admin" || staff.find((s) => s.id === m)?.status === "active" ? m : "admin"; })();
  const managerName = managerId === "admin" ? "the administrator" : staff.find((s) => s.id === managerId)?.name ?? "your operator";
  const [submittedTo, setSubmittedTo] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());   // rows ticked for a bulk action (stage 2)
  const [stage, setStage] = useState<Stage>(1);
  const [mode, setMode] = useState<RegMode>("otp");
  // A clerk's in-person attestation batch must be approved. With unique OTPs each member proves consent themselves, so no approval is needed.
  const needsApproval = isClerk && mode === "attest";
  const [batchName, setBatchName] = useState("November Enrollment Drive");
  const [raw, setRaw] = useState(SAMPLE_CSV);
  const [rows, setRows] = useState<BulkRow[]>([]);
  const [uploadMsg, setUploadMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const name = file.name.toLowerCase();
    try {
      if (name.endsWith(".csv") || file.type === "text/csv") {
        setRaw(await file.text());
      } else if (SHEET_TYPES.some((ext) => name.endsWith(ext))) {
        const XLSX = await import("xlsx").catch(() => null);
        if (!XLSX) {
          setUploadMsg({ kind: "err", text: "The spreadsheet reader didn’t load. Refresh the page and try again." });
          e.target.value = "";
          return;
        }
        const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
        const ws = wb.Sheets[wb.SheetNames[0]];
        setRaw(XLSX.utils.sheet_to_csv(ws));
      } else {
        setUploadMsg({ kind: "err", text: `Unsupported file type: ${file.name}. Use .csv or one of ${SHEET_TYPES.join(", ")}.` });
        e.target.value = "";
        return;
      }
      setUploadMsg({ kind: "ok", text: `Loaded "${file.name}" — review and edit the rows below, then choose a method.` });
    } catch (err) {
      setUploadMsg({ kind: "err", text: `Could not read "${file.name}". Make sure it is a valid CSV or Excel file.` });
    }
    e.target.value = ""; // allow re-selecting the same file
  }

  const counts = useMemo(() => {
    const c = { valid: 0, duplicate: 0, error: 0, registered: 0, failed: 0, sent: 0 };
    for (const r of rows) {
      if (r.status in c) (c as any)[r.status]++;
      if (r.reg === "registered") c.registered++;
      if (r.reg === "failed" || r.reg === "expired") c.failed++;
      if (r.reg === "sent") c.sent++;
    }
    return c;
  }, [rows]);

  const editable = stage === 2; // fields are editable only before OTPs are dispatched

  function startWith(m: RegMode) { setPicked(new Set()); setMode(m); setRows(parseCsv(raw)); setStage(2); }
  function doDispatch() {
    logActivity({
      category: "Bulk registration", count: sendCount, detail: batchName,
      action: mode === "otp" ? `Sent one-time codes to ${sendCount} members` : `Began in-person attestation for ${sendCount} members`,
    });
    const send = mode === "otp" ? dispatchOtps : beginAttestation;
    setRows((rs) => rs.map((r) => (picked.size === 0 || picked.has(r.uid) ? send([r])[0] : r)));   // unticked rows are skipped
    setPicked(new Set());
    setStage(3);
  }
  function back() { setStage((s) => (s > 1 ? ((s - 1) as Stage) : s)); }

  // inline grid editing
  function update(uid: string, field: keyof BulkRow, value: string) {
    setRows((rs) => revalidate(rs.map((r) => (r.uid === uid ? { ...r, [field]: value } : r))));
  }
  const pickedRows = rows.filter((r) => picked.has(r.uid));
  // When rows are ticked, only those (valid ones) are sent; otherwise every valid row is.
  const sendCount = pickedRows.length ? pickedRows.filter((r) => r.status === "valid").length : counts.valid;
  const allPicked = rows.length > 0 && pickedRows.length === rows.length;
  const togglePick = (uid: string) => setPicked((s) => { const n = new Set(s); n.has(uid) ? n.delete(uid) : n.add(uid); return n; });
  const problemRows = rows.filter((r) => r.status !== "valid");
  function deletePicked() { setRows((rs) => revalidate(rs.filter((r) => !picked.has(r.uid)))); setPicked(new Set()); }
  function partyForPicked(party: string) { setRows((rs) => revalidate(rs.map((r) => (picked.has(r.uid) ? { ...r, party } : r)))); }
  function addRow() { setRows((rs) => revalidate([...rs, blankRow()])); }
  function deleteRow(uid: string) { setRows((rs) => revalidate(rs.filter((r) => r.uid !== uid))); }

  function setEntered(uid: string, v: string) {
    setRows((rs) => rs.map((r) => (r.uid === uid && (r.reg === "sent" || r.reg === "failed") ? { ...r, entered: v } : r)));
  }
  // Consent ticks: one at a time, a Shift-click range, or all from the column header. Each member still needs their own signature.
  const lastTicked = useRef<string | null>(null);
  const attestable = rows.filter((r) => r.reg === "sent" || r.reg === "failed");
  const attestedCount = attestable.filter((r) => r.attested).length;
  const unsigned = attestable.filter((r) => r.attested && (r.signature ?? "").trim().length < 2).length;
  function markAttested(uids: string[], v: boolean) {
    const ids = new Set(uids);
    setRows((rs) => rs.map((r) => (ids.has(r.uid) && (r.reg === "sent" || r.reg === "failed") ? { ...r, attested: v } : r)));
  }
  function setAttested(uid: string, v: boolean, range: boolean) {
    const ids = attestable.map((r) => r.uid);
    const from = range && lastTicked.current ? ids.indexOf(lastTicked.current) : -1, to = ids.indexOf(uid);
    markAttested(from >= 0 && to >= 0 ? ids.slice(Math.min(from, to), Math.max(from, to) + 1) : [uid], v);
    lastTicked.current = uid;
  }
  function setSignature(uid: string, v: string) {
    setRows((rs) => rs.map((r) => (r.uid === uid && (r.reg === "sent" || r.reg === "failed") ? { ...r, signature: v } : r)));
  }
  function doVerify() {
    const next = rows.map(mode === "otp" ? verifyRow : verifyAttestation);
    setRows(next);
    const nOk = next.filter((r) => r.reg === "registered").length, nBad = next.filter((r) => r.reg === "failed").length;
    logActivity({
      category: "Bulk registration", action: needsApproval ? `Bulk registration verified: ${nOk} ready for approval, ${nBad} failed` : `Bulk registration verified: ${nOk} registered, ${nBad} failed`, count: needsApproval ? 0 : nOk,
      detail: `${batchName} · ${mode === "otp" ? "unique OTP" : "in-person attestation"}`, outcome: nBad ? "info" : "success",
    });
    const verified = next.filter((r) => r.reg === "registered");
    if (needsApproval) {
      // a data clerk only submits: the operator / administrator approves before anyone joins the Members list
      if (verified.length) {
        submitBatch({ name: batchName, mode, by: { id: me.id, name: displayName(me) }, managerId,
          rows: verified.map((r) => ({ nationalId: r.nationalId, fullName: r.fullName, phone: r.phone, email: r.email, party: r.party })) });
        setSubmittedTo(managerName);
      }
    } else {
      // everyone whose own consent was verified joins the Members list under their party
      if (verified.length) notifySupervisors("Members registered in bulk", (who) => `${who} registered ${verified.length} member${verified.length === 1 ? "" : "s"} (“${batchName}”)${nBad ? `; ${nBad} failed` : ""}.`, { kind: "success", details: verified.slice(0, 200).map((r) => ({ label: `${r.fullName} (${r.nationalId})`, from: "Not registered", to: r.party || "Registered, no party" })),
        changes: verified.slice(0, 200).map((r) => ({ id: r.nationalId, name: r.fullName, isNew: true, fields: [{ key: "party", label: "Party", to: r.party || "No party" }, { key: "name", label: "Name", to: r.fullName }] })),
        link: "/admin/members?review={id}", linkLabel: "View the registered members" });
      verified.forEach((r) =>
        upsertMember({ id: r.nationalId, name: r.fullName, phone: r.phone, email: r.email, party: r.party || null, source: "Bulk upload" }, { sync: true }));
    }
    setStage(4);
  }
  function resendFailed() {
    setRows((rs) => rs.map((r) => {
      if (r.reg !== "failed") return r;
      if (mode === "otp") return { ...r, reg: "sent", entered: "", otp: String(Math.floor(100000 + Math.random() * 900000)), note: undefined };
      return { ...r, reg: "sent", attested: false, signature: "", note: undefined };
    }));
    setStage(3);
  }

  const step3Label = mode === "otp" ? "3 · Dispatch & Verify" : "3 · Attest & Register";
  const stepLabels = ["1 · Upload", "2 · Review & Edit", step3Label, "4 · Results"];

  return (
    <>
      <Crumb title="Bulk Registration" path="Admin › Bulk Registration" subtitle="Register many members at once — every member still verifies individually." />

      {(stage === 1 || mode === "otp") && (
        <div className="banner info">
          <b>Unique OTP mode:</b> every member receives their <b>own</b> one-time code on their own phone/email.
          A group coordinator collects the codes on one approval sheet, and you enter them here in a single pass.
          One code = one member's verification — no member is registered without their own code.
        </div>
      )}
      {stage > 1 && mode === "attest" && (
        <div className="banner info">
          <b>In-person attestation mode:</b> members are enrolled on site. For each member you record a
          <b> "present &amp; consented"</b> check and capture their <b>signature / initials</b>. That per-member
          attestation is the consent record and is written to the audit trail — no member is registered without it.
        </div>
      )}

      <div className="steps">
        {stepLabels.map((l, i) => {
          const n = (i + 1) as Stage;
          const cls = n < stage ? "s done" : n === stage ? "s active" : "s";
          return <div key={l} className={cls}>{l}</div>;
        })}
      </div>

      {stage === 1 && (
        <div className="card">
          <div className="field" style={{ maxWidth: 420 }}>
            <label>Batch name</label>
            <input className="input" value={batchName} onChange={(e) => setBatchName(e.target.value)} />
          </div>
          <div className="field">
            <label>Members list <span className="muted">(columns: national_id, full_name, phone, email, party)</span></label>
            <input ref={fileRef} type="file" accept={[".csv", ...SHEET_TYPES, "text/csv"].join(",")} style={{ display: "none" }} onChange={onFile} />
            <div className="toolbar" style={{ margin: "0 0 10px" }}>
              <button className="btn ghost sm" onClick={() => fileRef.current?.click()}>⬆ Upload CSV / Excel file</button>
              <span className="muted" style={{ fontSize: 13 }}>or paste rows below</span>
            </div>
            {uploadMsg && (
              <div className={`banner ${uploadMsg.kind === "ok" ? "good" : ""}`} style={uploadMsg.kind === "err" ? { background: "#fdecec", border: "1px solid #f5c2c2", color: "var(--err)" } : undefined}>
                {uploadMsg.text}
              </div>
            )}
            <textarea className="input mono" rows={9} value={raw} onChange={(e) => setRaw(e.target.value)} />
          </div>
          <label style={{ display: "block", fontSize: 15, margin: "6px 0 10px" }}>Choose registration method</label>
          <div className="toolbar" style={{ margin: 0 }}>
            <button className="btn sm" onClick={() => startWith("otp")}>Register with unique OTP</button>
            <button className="btn ghost sm" onClick={() => startWith("attest")}>Register with in-person attestation</button>
          </div>
          <p className="muted" style={{ fontSize: 13, marginTop: 12 }}>
            Both validate the CSV and open the editable grid next. <b>Unique OTP</b> verifies each member by a code sent to them;
            <b> in-person attestation</b> records each member's on-site consent and signature. (A single shared code for the whole batch
            is intentionally not offered — it would register members without individual consent.)
          </p>
        </div>
      )}

      {stage >= 2 && (
        <div className="card">
          <div className="row">
            <h3 style={{ margin: 0 }}>{batchName}</h3>
            <span className="muted">{rows.length} rows{editable && " · click any cell to edit"}</span>
          </div>
          <div className="stat">
            <div><b>{counts.valid}</b><span>valid</span></div>
            <div><b>{counts.duplicate}</b><span>duplicate</span></div>
            <div><b>{counts.error}</b><span>error</span></div>
            {stage >= 4 && <><div><b style={{ color: "var(--ok)" }}>{counts.registered}</b><span>{needsApproval ? "awaiting approval" : "registered"}</span></div>
              <div><b style={{ color: "var(--err)" }}>{counts.failed}</b><span>failed</span></div></>}
          </div>

          {editable && rows.length > 0 && (
            <div className="selbar" style={{ position: "static" }}>
              <label className="selall"><input type="checkbox" checked={allPicked} onChange={() => setPicked(allPicked ? new Set() : new Set(rows.map((r) => r.uid)))} /> {pickedRows.length ? `${pickedRows.length} selected` : "Select all"}</label>
              {problemRows.length > 0 && <button className="btn ghost sm" onClick={() => setPicked(new Set(problemRows.map((r) => r.uid)))}>Select {problemRows.length} duplicate / error row{problemRows.length === 1 ? "" : "s"}</button>}
              {pickedRows.length > 0 && (
                <>
                  <span className="muted" style={{ fontSize: 13.5 }}>Set party for selected:</span>
                  <div style={{ width: 240 }}><Combobox clearable={false} value="" onChange={partyForPicked} options={PARTIES} placeholder="Choose a party…" width={240} /></div>
                  <button className="btn ghost sm" style={{ color: "var(--err)", borderColor: "#f0c4c4" }} onClick={deletePicked}>Delete {pickedRows.length}</button>
                  <button className="link" style={{ fontSize: 13 }} onClick={() => setPicked(new Set())}>Clear</button>
                </>
              )}
            </div>
          )}
          <div className="scrollbox">
            <table>
              <thead>
                <tr>
                  {editable && <th style={{ width: 36 }}><input type="checkbox" aria-label="Select all rows" checked={allPicked} onChange={() => setPicked(allPicked ? new Set() : new Set(rows.map((r) => r.uid)))} /></th>}
                  <th className="rownum">#</th>
                  <th>National ID</th><th>Full name</th><th>Phone</th><th>Email</th><th>Party</th>
                  <th>Row</th>
                  {stage >= 3 && (
                    <th>
                      {mode === "attest" && stage === 3 ? (
                        <label style={{ display: "flex", alignItems: "center", gap: 6, whiteSpace: "nowrap", cursor: "pointer" }} title="Tick or untick every member. Shift-click two rows to tick a range.">
                          <input type="checkbox" aria-label="Mark all members present and consented"
                            checked={attestable.length > 0 && attestedCount === attestable.length}
                            ref={(el) => { if (el) el.indeterminate = attestedCount > 0 && attestedCount < attestable.length; }}
                            onChange={() => markAttested(attestable.map((r) => r.uid), attestedCount < attestable.length)} />
                          Consent &amp; signature ({attestedCount}/{attestable.length})
                        </label>
                      ) : mode === "otp" ? "Member code" : "Consent & signature"}
                    </th>
                  )}
                  {stage >= 3 && <th>Registration</th>}
                  {editable && <th></th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.uid} className={r.status === "error" ? "bad" : r.status === "duplicate" ? "dup" : ""}>
                    {editable && <td><input type="checkbox" aria-label={`Select row ${i + 1}`} checked={picked.has(r.uid)} onChange={() => togglePick(r.uid)} /></td>}
                    <td className="rownum">{i + 1}</td>

                    {editable ? (
                      <>
                        <td><input className="grid-in mono" value={r.nationalId} onChange={(e) => update(r.uid, "nationalId", e.target.value)} placeholder="ID" /></td>
                        <td><input className="grid-in" value={r.fullName} onChange={(e) => update(r.uid, "fullName", e.target.value)} placeholder="Full name" /></td>
                        <td><input className="grid-in mono" value={r.phone} onChange={(e) => update(r.uid, "phone", e.target.value)} placeholder="+2547…" /></td>
                        <td><input className="grid-in" value={r.email} onChange={(e) => update(r.uid, "email", e.target.value)} placeholder="email@…" /></td>
                        <td style={{ minWidth: 260 }}><Combobox variant="cell" clearable={false} value={r.party} onChange={(v) => update(r.uid, "party", v)} options={PARTIES} placeholder="Select party" width={260} /></td>
                      </>
                    ) : (
                      <>
                        <td className="mono">{r.nationalId || "—"}</td>
                        <td>{r.fullName || <span className="muted">missing</span>}</td>
                        <td className="muted" colSpan={2}>{r.phone ? maskPhone(r.phone) : ""}{r.phone && r.email ? " · " : ""}{r.email ? maskEmail(r.email) : ""}</td>
                        <td>{r.party}</td>
                      </>
                    )}

                    <td>
                      <span className={`tag ${r.status === "valid" ? "ok" : r.status === "duplicate" ? "warn" : "err"}`}>{r.status}</span>
                      {r.note && r.reg !== "failed" && <div className="muted" style={{ fontSize: 12, marginTop: 4, whiteSpace: "normal", maxWidth: 220 }}>{r.note}</div>}
                    </td>

                    {stage >= 3 && (
                      <td>
                        {!(r.reg === "sent" || r.reg === "failed") ? (
                          <span className="muted">—</span>
                        ) : mode === "otp" ? (
                          <input className="code-in mono" maxLength={6} value={r.entered ?? ""} placeholder="000000" onChange={(e) => setEntered(r.uid, e.target.value.replace(/\D/g, ""))} />
                        ) : (
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <label style={{ display: "flex", alignItems: "center", gap: 5, fontSize: 13, whiteSpace: "nowrap" }}>
                              <input type="checkbox" checked={!!r.attested} onChange={(e) => setAttested(r.uid, e.target.checked, (e.nativeEvent as MouseEvent).shiftKey)} /> present &amp; consented
                            </label>
                            <input className="grid-in" style={{ minWidth: 110, maxWidth: 140, fontStyle: "italic" }} value={r.signature ?? ""} placeholder="signature" onChange={(e) => setSignature(r.uid, e.target.value)} />
                          </div>
                        )}
                      </td>
                    )}
                    {stage >= 3 && (
                      <td>
                        {r.reg === "registered" && (needsApproval ? <span className="tag warn">awaiting approval</span> : <span className="tag ok">registered</span>)}
                        {r.reg === "failed" && <span className="tag err">failed</span>}
                        {r.reg === "sent" && <span className="tag pending">awaiting code</span>}
                        {r.reg === "pending" && <span className="tag pending">skipped</span>}
                        {r.reg === "failed" && r.note && <div className="muted" style={{ fontSize: 12, marginTop: 4, whiteSpace: "normal", maxWidth: 220 }}>{r.note}</div>}
                      </td>
                    )}

                    {editable && (
                      <td><button className="iconbtn" title="Delete row" onClick={() => deleteRow(r.uid)}>×</button></td>
                    )}
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr><td colSpan={10} className="muted" style={{ textAlign: "center", padding: 24 }}>No rows. Add one below.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          {stage === 3 && mode === "attest" && (
            <p className="muted" style={{ fontSize: 13, margin: "10px 0 0" }}>
              Tick the box in the column header to select everyone, or Shift-click to select a range. Tick only members who are present and have consented.
              {unsigned > 0 && <> <b>{unsigned}</b> ticked member{unsigned === 1 ? " still needs" : "s still need"} a signature.</>}
            </p>
          )}

          <div className="toolbar">
            {stage >= 2 && <button className="btn ghost sm" onClick={back}>← Back</button>}
            {editable && <button className="btn ghost sm" onClick={addRow}>+ Add row</button>}
            {stage === 2 && <button className="btn sm" onClick={doDispatch} disabled={sendCount === 0}>
              {mode === "otp" ? `Send OTPs to ${sendCount} ${pickedRows.length ? "selected " : ""}member${sendCount === 1 ? "" : "s"}` : `Begin attestation for ${sendCount} ${pickedRows.length ? "selected " : ""}member${sendCount === 1 ? "" : "s"}`}
            </button>}
            {stage === 3 && (
              <>
                <button className="btn sm" onClick={doVerify}>{needsApproval ? "Submit for approval" : mode === "otp" ? "Verify & register entered codes" : "Register attested members"}</button>
                {mode === "otp" && <CoordinatorSheet rows={rows} />}
              </>
            )}
            {stage === 4 && counts.failed > 0 && <button className="btn ghost sm" onClick={resendFailed}>{mode === "otp" ? "Re-send OTP for failed rows" : "Re-attempt attestation for failed rows"}</button>}
            {stage === 4 && <button className="btn ghost sm" onClick={() => { setStage(1); setRows([]); }}>Start a new batch</button>}
          </div>

          {stage === 4 && (
            <div className="banner good">
              {needsApproval
                ? <>Submitted to <b>{submittedTo ?? managerName}</b> — <b>{counts.registered}</b> member{counts.registered === 1 ? "" : "s"} awaiting approval, <b>{counts.failed}</b> failed. Nobody is registered until it is approved, and you will be notified of the decision. <Link to="/admin/approvals">Track approval</Link>. </>
                : <>Batch processed — <b>{counts.registered}</b> registered, <b>{counts.failed}</b> failed. </>}An immutable audit entry (who dispatched, who verified, timestamps, per-row outcome) would be written server-side.
            </div>
          )}
        </div>
      )}
    </>
  );
}

function CoordinatorSheet({ rows }: { rows: BulkRow[] }) {
  const [open, setOpen] = useState(false);
  const sent = rows.filter((r) => r.reg === "sent" || r.reg === "registered" || r.reg === "failed");
  return (
    <>
      <button className="btn ghost sm" onClick={() => setOpen((o) => !o)}>{open ? "Hide" : "Show"} coordinator sheet</button>
      {open && (
        <div style={{ width: "100%", marginTop: 12, border: "1px dashed var(--line)", borderRadius: 10, padding: 16 }}>
          <p className="muted" style={{ marginTop: 0 }}>
            Approval sheet — one line per member for the coordinator to collect each person's code.
            In production these codes are delivered only to each member; the demo reveals them so you can test the flow.
          </p>
          <div className="scrollbox">
            <table>
              <thead><tr><th>Member</th><th>Code delivered to</th><th>Code (demo only)</th></tr></thead>
              <tbody>
                {sent.map((r) => (
                  <tr key={r.uid}>
                    <td>{r.fullName} <span className="muted mono">{r.nationalId}</span></td>
                    <td className="muted">{r.phone ? maskPhone(r.phone) : maskEmail(r.email)}</td>
                    <td className="mono">{r.otp}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
