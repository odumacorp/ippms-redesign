import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Crumb, Field, ListPage, PARTIES, Combobox, EmptyState } from "./ui";
import { addDocRequest, nextDocRef, useDocRequests } from "../docRequests";
import { useUser } from "../auth";
import { logActivity } from "../activity";
import { upperName } from "../session";

interface DocLine {
  kind: "Party" | "Member"; document: string; ref: string; pages: number; costPerPage: number; searchFee: number;
  file?: File;
}

const PARTY_DOCS = ["Certificate of Registration", "Party Constitution", "Nomination Rules", "Party Membership List"];
const MEMBER_DOCS = ["Membership Certificate", "Membership Confirmation Letter", "Clearance Certificate"];

const ACCEPT = ".pdf,.jpg,.jpeg,.png,.doc,.docx";
const MAX_MB = 10;

function fmtSize(b: number) { return b < 1024 * 1024 ? `${Math.max(1, Math.round(b / 1024))} KB` : `${(b / 1024 / 1024).toFixed(1)} MB`; }

export function NewRequest() {
  const nav = useNavigate();
  const u = useUser();
  const existing = useDocRequests();
  const [lines, setLines] = useState<DocLine[]>([]);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const pickingFor = useRef<number>(-1);

  function addLine(kind: "Party" | "Member") {
    const document = kind === "Party" ? PARTY_DOCS[0] : MEMBER_DOCS[0];
    setLines((l) => [...l, { kind, document, ref: kind === "Party" ? PARTIES[0] : u.id, pages: 1, costPerPage: 50, searchFee: 100 }]);
    setMsg(null);
  }
  function update(i: number, patch: Partial<DocLine>) {
    setLines((l) => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  }
  function choose(i: number) { pickingFor.current = i; picker.current?.click(); }
  function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    const i = pickingFor.current;
    e.target.value = "";
    if (!f || i < 0) return;
    const ext = "." + (f.name.split(".").pop() ?? "").toLowerCase();
    if (!ACCEPT.split(",").includes(ext)) { setMsg({ kind: "err", text: `“${f.name}” is not allowed. Upload a PDF, JPG, PNG or Word document.` }); return; }
    if (f.size > MAX_MB * 1024 * 1024) { setMsg({ kind: "err", text: `“${f.name}” is larger than ${MAX_MB} MB.` }); return; }
    update(i, { file: f });
    setMsg(null);
  }

  const total = lines.reduce((s, l) => s + l.pages * l.costPerPage + l.searchFee, 0);
  const missing = lines.map((l, i) => (l.file ? -1 : i + 1)).filter((n) => n > 0);

  function save(status: "Draft" | "Submitted") {
    if (status === "Submitted" && missing.length) {
      setMsg({ kind: "err", text: `Attach a document to row${missing.length > 1 ? "s" : ""} ${missing.join(", ")} before submitting.` });
      return;
    }
    addDocRequest({
      ref: nextDocRef(existing.length), date: new Date().toLocaleDateString("en-GB"), status, total,
      lines: lines.map((l) => ({ document: l.document, target: l.ref, pages: l.pages, fileName: l.file?.name ?? "", fileSize: l.file?.size ?? 0 })),
    });
    logActivity({ category: "Applications", action: `Document request ${status === "Submitted" ? "submitted" : "saved as a draft"}`, detail: `${lines.length} document${lines.length === 1 ? "" : "s"} · KES ${total.toFixed(2)}` });
    nav("/documents/mine");
  }

  return (
    <>
      <Crumb subtitle="Request party or member documents. Upload the supporting file for each row." title="Make Party Document Request" path="Make Party Document Request" />
      <div className="card">
        <div className="form-grid">
          <Field label="ID No / Passport" span={2}><input className="input" defaultValue={u.id} /></Field>
          <Field label="Requestor Names" span={2}><input className="input" defaultValue={upperName(u)} /></Field>
          <Field label="Phone Number" span={2}><input className="input" defaultValue={u.phone} /></Field>
          <Field label="Email" span={2}><input className="input" defaultValue={u.email} /></Field>
        </div>
        <div className="toolbar">
          <button className="btn sm" onClick={() => addLine("Party")}>Add Party Document</button>
          <button className="btn sm" onClick={() => addLine("Member")}>Add Member Document</button>
          <span className="muted" style={{ fontSize: 13 }}>PDF, JPG, PNG or Word · max {MAX_MB} MB each</span>
        </div>

        <input ref={picker} type="file" accept={ACCEPT} style={{ display: "none" }} onChange={onFile} />

        {msg && (
          <div className={`banner ${msg.kind === "ok" ? "good" : ""}`} style={msg.kind === "err" ? { background: "#fdecec", border: "1px solid #f5c2c2", color: "var(--err)" } : undefined}>{msg.text}</div>
        )}

        <div className="scrollbox">
          <table>
            <thead>
              <tr>
                <th>Document</th>
                <th>Party / ID / Passport</th>
                <th>No Of Pages</th>
                <th>Cost Per Page</th>
                <th>Search Fee</th>
                <th>Total Amount</th>
                <th>Attachment</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {lines.length === 0 && <tr><td colSpan={8} className="muted" style={{ textAlign: "center", padding: 24 }}>Add a party or member document above, then upload the file for each row.</td></tr>}
              {lines.map((l, i) => (
                <tr key={i}>
                  <td><Combobox variant="cell" clearable={false} value={l.document} onChange={(v) => update(i, { document: v })} options={l.kind === "Party" ? PARTY_DOCS : MEMBER_DOCS} /></td>
                  <td>
                    {l.kind === "Party"
                      ? <Combobox variant="cell" clearable={false} value={l.ref} onChange={(v) => update(i, { ref: v })} options={PARTIES} />
                      : <input className="grid-in mono" value={l.ref} onChange={(e) => update(i, { ref: e.target.value })} />}
                  </td>
                  <td><input className="grid-in mono" style={{ minWidth: 70 }} type="number" min={1} value={l.pages} onChange={(e) => update(i, { pages: Math.max(1, +e.target.value) })} /></td>
                  <td className="mono">{l.costPerPage.toFixed(2)}</td>
                  <td className="mono">{l.searchFee.toFixed(2)}</td>
                  <td className="mono"><b>{(l.pages * l.costPerPage + l.searchFee).toFixed(2)}</b></td>
                  <td>
                    {l.file ? (
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <span title={l.file.name} style={{ maxWidth: 170, overflow: "hidden", textOverflow: "ellipsis", fontSize: 13 }}>📎 {l.file.name}</span>
                        <span className="muted" style={{ fontSize: 12 }}>{fmtSize(l.file.size)}</span>
                        <button className="link" style={{ fontSize: 12 }} onClick={() => choose(i)}>Replace</button>
                        <button className="iconbtn" title="Remove file" onClick={() => update(i, { file: undefined })}>×</button>
                      </div>
                    ) : (
                      <button className="btn ghost sm" style={{ padding: "7px 14px" }} onClick={() => choose(i)}>⬆ Upload</button>
                    )}
                  </td>
                  <td><button className="iconbtn" title="Delete row" onClick={() => setLines((arr) => arr.filter((_, j) => j !== i))}>×</button></td>
                </tr>
              ))}
              <tr>
                <td colSpan={5} style={{ textAlign: "right", fontWeight: 700 }}>Total</td>
                <td className="mono"><b>{total.toFixed(2)}</b></td>
                <td colSpan={2}></td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="toolbar" style={{ marginBottom: 0 }}>
          <button className="btn sm" disabled={lines.length === 0} onClick={() => save("Submitted")}>Save &amp; Submit</button>
          <button className="btn ghost sm" disabled={lines.length === 0} onClick={() => save("Draft")}>Save</button>
          <button className="btn sm" style={{ background: "var(--err)", borderColor: "var(--err)" }} onClick={() => nav("/documents/mine")}>Cancel</button>
        </div>
      </div>
      <button className="btn sm" style={{ width: "auto", marginTop: 16 }} onClick={() => nav("/documents/mine")}>Back</button>
    </>
  );
}

export function MyRequests() {
  const reqs = useDocRequests();
  return (
    <ListPage subtitle="Track the documents you have requested." title="My Document Requests" path="My Document Requests" actionLabel="New" actionTo="/documents/new">
      {(q) => {
        if (reqs.length === 0) {
          return <EmptyState title="No document requests" note="You have not made any party document requests yet. Click “New” to create one." />;
        }
        // Search across reference, status, date, document names, parties/IDs and attachment file names.
        const shown = reqs.filter((r) =>
          !q || [r.ref, r.status, r.date, ...r.lines.flatMap((l) => [l.document, l.target, l.fileName])].join(" ").toLowerCase().includes(q));
        if (shown.length === 0) {
          return <EmptyState title="No matches" note={`No document requests match “${q}”.`} />;
        }
        return (
          <>
            {q && <p className="muted" style={{ marginTop: 0, fontSize: 13 }}>{shown.length} of {reqs.length} request{reqs.length > 1 ? "s" : ""}</p>}
            <table>
              <thead><tr><th>Ref</th><th>Documents</th><th>Attachments</th><th>Total (KES)</th><th>Date</th><th>Status</th></tr></thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.ref}>
                    <td className="mono">{r.ref}</td>
                    <td>{r.lines.map((l) => l.document).join(", ")}</td>
                    <td style={{ fontSize: 13 }}>{r.lines.filter((l) => l.fileName).map((l) => <div key={l.fileName}>📎 {l.fileName}</div>)}{r.lines.every((l) => !l.fileName) && "—"}</td>
                    <td className="mono">{r.total.toFixed(2)}</td>
                    <td>{r.date}</td>
                    <td><span className={`tag ${r.status === "Submitted" ? "ok" : "pending"}`}>{r.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        );
      }}
    </ListPage>
  );
}
