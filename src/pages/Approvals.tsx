import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Crumb, EmptyState, Notice } from "./ui";
import { Icon } from "../icons";
import { useAccess, useUser } from "../auth";
import { canDecide, decideBatch, decideMany, useBatches, type Batch } from "../approvals";
import { displayName } from "../session";
import { maskEmail, maskPhone } from "../mock";

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const STATUS = { pending: ["warn", "Awaiting approval"], approved: ["ok", "Approved"], rejected: ["err", "Rejected"] } as const;

export default function ApprovalsPage() {
  const me = useUser();
  const access = useAccess();
  const all = useBatches();
  const approver = access.role === "admin" || (access.role === "operator" && access.can("clerks.manage"));
  const [filter, setFilter] = useState<"pending" | "all">(approver ? "pending" : "all");
  const [open, setOpen] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());                 // selected batches
  const [rowSel, setRowSel] = useState<Record<string, Set<string>>>({});       // selected members per batch (default: all)
  const [comments, setComments] = useState<Record<string, string>>({});     // per-batch comment from the approver
  const [msg, setMsg] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  // Approvers see the batches they are responsible for. A clerk sees only their own.
  const mine = useMemo(() => all.filter((b) => (approver ? canDecide(b, access.role, me.id, access.can("clerks.manage")) : b.submittedBy.id === me.id)), [all, approver, access, me.id]);
  const shown = filter === "pending" ? mine.filter((b) => b.status === "pending") : mine;
  const pending = mine.filter((b) => b.status === "pending").length;

  const pendingList = shown.filter((b) => b.status === "pending");
  const selected = pendingList.filter((b) => sel.has(b.id));
  const allSelected = pendingList.length > 0 && selected.length === pendingList.length;
  const toggleBatch = (id: string) => setSel((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const membersOf = (b: Batch) => rowSel[b.id] ?? new Set(b.rows.map((r) => r.nationalId));
  const toggleRow = (b: Batch, nid: string) => setRowSel((m) => { const n = new Set(membersOf(b)); n.has(nid) ? n.delete(nid) : n.add(nid); return { ...m, [b.id]: n }; });
  const setAllRows = (b: Batch, on: boolean) => setRowSel((m) => ({ ...m, [b.id]: on ? new Set(b.rows.map((r) => r.nationalId)) : new Set() }));

  function decideSelected(approve: boolean) {
    if (!approve && !reason.trim()) { setMsg({ kind: "error", text: "Add a comment explaining the rejection so the data clerks know what to fix." }); return; }
    const { done, members } = decideMany(selected.map((b) => b.id), approve, { id: me.id, name: displayName(me) }, reason);
    setSel(new Set()); setReason("");
    setMsg({ kind: "success", text: approve ? `Approved ${done} batch${done === 1 ? "" : "es"} — ${members} members registered. The data clerks were notified.` : `Rejected ${done} batch${done === 1 ? "" : "es"}. The data clerks were notified.` });
  }
  function approveSome(b: Batch) {
    const ids = [...membersOf(b)];
    const ok = decideBatch(b.id, true, { id: me.id, name: displayName(me) }, comments[b.id], ids);
    setMsg(ok ? { kind: "success", text: `Approved ${ids.length} of ${b.rows.length} members${ids.length < b.rows.length ? `; the other ${b.rows.length - ids.length} were not registered` : ""}. ${b.submittedBy.name} was notified.` }
              : { kind: "error", text: "Select at least one member, or someone else already decided this batch." });
  }

  function decide(b: Batch, approve: boolean) {
    const c = comments[b.id] ?? "";
    if (!approve && !c.trim()) { setMsg({ kind: "error", text: `Add a comment on “${b.name}” explaining the rejection so ${b.submittedBy.name} knows what to fix.` }); return; }
    const ok = decideBatch(b.id, approve, { id: me.id, name: displayName(me) }, c);
    setMsg(ok ? { kind: "success", text: approve ? `Approved. ${b.rows.length} members were registered and ${b.submittedBy.name} was notified.` : `Rejected. ${b.submittedBy.name} was notified.` }
              : { kind: "error", text: "Someone else already decided this batch." });
  }

  return (
    <>
      <Crumb title="Approvals" path="Admin › Approvals"
        subtitle={approver ? "Bulk registrations done by data clerks wait here. Nobody is registered until you approve." : "Bulk registrations you submitted, and whether they were approved."} />

      {msg && <Notice kind={msg.kind} onClose={() => setMsg(null)}>{msg.text}</Notice>}

      <div className="pill-tabs" role="tablist" style={{ marginBottom: 14 }}>
        <button role="tab" aria-selected={filter === "pending"} className={filter === "pending" ? "on" : ""} onClick={() => setFilter("pending")}>Awaiting approval ({pending})</button>
        <button role="tab" aria-selected={filter === "all"} className={filter === "all" ? "on" : ""} onClick={() => setFilter("all")}>All ({mine.length})</button>
      </div>

      {approver && pendingList.length > 0 && (
        <div className="selbar">
          <label className="selall"><input type="checkbox" checked={allSelected} onChange={() => setSel(allSelected ? new Set() : new Set(pendingList.map((b) => b.id)))} /> {selected.length ? `${selected.length} selected` : "Select all"}</label>
          {selected.length > 0 && (
            <>
              <input className="input" style={{ flex: 1, minWidth: 200, maxWidth: 360 }} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Comment for the data clerks (required to reject)" aria-label="Comment for the selected batches" />
              <button className="btn sm" onClick={() => decideSelected(true)}><Icon name="check" size={15} stroke={3} /> Approve {selected.length}</button>
              <button className="btn ghost sm" style={{ color: "var(--err)", borderColor: "#f0c4c4" }} onClick={() => decideSelected(false)}>Reject {selected.length}</button>
            </>
          )}
        </div>
      )}

      {shown.length === 0 && (
        <div className="card"><EmptyState title={filter === "pending" ? "Nothing waiting" : "No batches yet"}
          note={approver ? "When a data clerk finishes a bulk registration it will appear here and you’ll be notified." : "Finish a bulk registration from Bulk Registration and it will be sent for approval."} /></div>
      )}

      {shown.map((b) => {
        const [cls, label] = STATUS[b.status];
        const isOpen = open === b.id;
        const can = approver && b.status === "pending";
        return (
          <div className="card apv" key={b.id}>
            <div className="apv-head">
              {can && <input type="checkbox" className="apv-check" aria-label={`Select ${b.name}`} checked={sel.has(b.id)} onChange={() => toggleBatch(b.id)} />}
              <div style={{ minWidth: 0, flex: 1 }}>
                <h3 style={{ margin: 0 }}>{b.name}</h3>
                <div className="muted" style={{ fontSize: 13.5 }}>
                  {b.rows.length} member{b.rows.length === 1 ? "" : "s"} · by <b>{b.submittedBy.name}</b> · {when(b.submittedAt)} · {b.mode === "otp" ? "Unique OTP" : "In-person attestation"}
                </div>
              </div>
              <span className={`tag ${cls}`}>{label}</span>
            </div>

            {b.status !== "pending" && b.decidedBy && (
              <p className="muted" style={{ margin: "8px 0 0", fontSize: 13.5 }}>
                {b.status === "approved" ? "Approved" : "Rejected"} by <b>{b.decidedBy.name}</b> · {b.decidedAt && when(b.decidedAt)}{b.reason && <><br /><span className="apv-comment"><b>Comment:</b> {b.reason}</span></>}
              </p>
            )}

            <div className="toolbar" style={{ margin: "12px 0 0" }}>
              <button className="btn ghost sm" onClick={() => setOpen(isOpen ? null : b.id)}>{isOpen ? "Hide members" : "Review members"}</button>
              {can && isOpen && membersOf(b).size < b.rows.length && (
                <button className="btn sm" disabled={membersOf(b).size === 0} onClick={() => approveSome(b)}><Icon name="check" size={15} stroke={3} /> Approve {membersOf(b).size} selected</button>
              )}
              {can && (
                <>
                  <button className="btn sm" onClick={() => decide(b, true)}><Icon name="check" size={15} stroke={3} /> Approve all &amp; register</button>
                  <button className="btn ghost sm" style={{ color: "var(--err)", borderColor: "#f0c4c4" }} onClick={() => decide(b, false)}>Reject</button>
                </>
              )}
            </div>

            {can && (
              <div className="apv-reject">
                <label htmlFor={`c-${b.id}`}>Comment <span className="muted">(optional for approval, required to reject)</span></label>
                <textarea id={`c-${b.id}`} className="input" rows={2} value={comments[b.id] ?? ""} onChange={(e) => setComments((m) => ({ ...m, [b.id]: e.target.value }))}
                  placeholder="e.g. Checked against the signed attestation sheets" />
              </div>
            )}

            {isOpen && (
              <div className="scrollbox" style={{ marginTop: 12 }}>
                <table>
                  <thead><tr>{can && <th style={{ width: 40 }}><input type="checkbox" aria-label="Select all members" checked={membersOf(b).size === b.rows.length} onChange={(e) => setAllRows(b, e.target.checked)} /></th>}<th>#</th><th>National ID</th><th>Name</th><th>Contact</th><th>Party</th></tr></thead>
                  <tbody>
                    {b.rows.map((r, i) => (
                      <tr key={r.nationalId + i}>
                        {can && <td><input type="checkbox" aria-label={`Select ${r.fullName}`} checked={membersOf(b).has(r.nationalId)} onChange={() => toggleRow(b, r.nationalId)} /></td>}
                        <td>{i + 1}</td><td className="mono">{r.nationalId}</td><td>{r.fullName}</td>
                        <td className="muted" style={{ fontSize: 13 }}>{[r.phone && maskPhone(r.phone), r.email && maskEmail(r.email)].filter(Boolean).join(" · ") || "—"}</td>
                        <td>{r.party || "—"}{b.status === "approved" && b.approvedIds && <span className={`tag ${b.approvedIds.includes(r.nationalId) ? "ok" : "err"}`} style={{ marginLeft: 8 }}>{b.approvedIds.includes(r.nationalId) ? "approved" : "not approved"}</span>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}
      {!approver && <p className="muted" style={{ fontSize: 13.5 }}><Link to="/admin/bulk">Back to Bulk Registration</Link></p>}
    </>
  );
}
