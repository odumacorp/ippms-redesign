import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Crumb, EmptyState } from "./ui";
import { useUser } from "../auth";
import { markAllRead, markRead, useNotifications } from "../notifications";

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

export default function NotificationsPage() {
  const me = useUser();
  const all = useNotifications(me.id);
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [open, setOpen] = useState<string | null>(params.get("open"));
  const unread = all.filter((n) => !n.read).length;
  const shown = filter === "unread" ? all.filter((n) => !n.read) : all;

  // opening one marks it read, and a link from the bell opens it straight away
  useEffect(() => { if (open) markRead(open); }, [open]);
  useEffect(() => { const o = params.get("open"); if (o) { setOpen(o); setParams({}, { replace: true }); } }, [params, setParams]);

  return (
    <>
      <Crumb title="Notifications" path="Notifications" subtitle="What happened and who did it. Open an item to see exactly what changed." />

      <div className="selbar" style={{ position: "static" }}>
        <div className="pill-tabs" role="tablist">
          <button role="tab" aria-selected={filter === "all"} className={filter === "all" ? "on" : ""} onClick={() => setFilter("all")}>All ({all.length})</button>
          <button role="tab" aria-selected={filter === "unread"} className={filter === "unread" ? "on" : ""} onClick={() => setFilter("unread")}>Unread ({unread})</button>
        </div>
        <span style={{ flex: 1 }} />
        {unread > 0 && <button className="btn ghost sm" onClick={() => markAllRead(me.id)}>Mark all read</button>}
      </div>

      {shown.length === 0 && <div className="card"><EmptyState title={filter === "unread" ? "Nothing unread" : "No notifications yet"} note="Activity from the people you supervise, and decisions on your submissions, will show up here." /></div>}

      {shown.map((n) => {
        const isOpen = open === n.id;
        return (
          <div className={`card note-card ${n.read ? "" : "unread"} ${n.kind}`} key={n.id}>
            <button className="note-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : n.id)}>
              <span className="note-dot" aria-hidden="true" />
              <span className="note-main"><b>{n.title}</b><span>{n.body}</span></span>
              <small>{when(n.createdAt)}</small>
            </button>
            {isOpen && (
              <div className="note-detail">
                {n.by && <p className="muted" style={{ margin: "0 0 10px", fontSize: 13.5 }}>Done by <b>{n.by}</b> · {when(n.createdAt)}</p>}
                {n.details && n.details.length > 0 ? (
                  <div className="scrollbox">
                    <table>
                      <thead><tr><th>{n.details.some((d) => d.from !== undefined) ? "What" : "Member"}</th>{n.details.some((d) => d.from !== undefined) && <th>Before</th>}<th>{n.details.some((d) => d.from !== undefined) ? "After" : "Now"}</th></tr></thead>
                      <tbody>{n.details.map((d, i) => (
                        <tr key={i}><td><b>{d.label}</b></td>{n.details!.some((x) => x.from !== undefined) && <td className="muted">{d.from ?? "—"}</td>}<td>{d.to ?? "—"}</td></tr>
                      ))}</tbody>
                    </table>
                  </div>
                ) : <p className="muted" style={{ margin: 0, fontSize: 14 }}>No further details were recorded for this one.</p>}
                {(() => { const link = !n.changes && n.link === "/admin/members" && /\(\d{5,12}\)/.test(n.body) ? `/admin/members?review=${n.id}` : n.link; return link && <div className="toolbar" style={{ margin: "12px 0 0" }}><Link className="btn ghost sm" to={link}>{n.linkLabel ?? (link.includes("review=") ? "View the changed member" : "Open")}</Link></div>; })()}
              </div>
            )}
          </div>
        );
      })}
    </>
  );
}
