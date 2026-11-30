import { Fragment, useEffect, useMemo, useState } from "react";
import { Crumb, Combobox } from "./ui";
import { Icon } from "../icons";
import { CATEGORIES, useActivity, type ActivityEntry, type Category } from "../activity";
import { downloadCsv } from "../csv";
import { useAccess, useUser } from "../auth";
import { clerksOf, useStaff } from "../staff";

type Outcome = "all" | "success" | "failure";
type Range = "24h" | "7d" | "30d" | "all";

const RANGES: [Range, string, number][] = [["24h", "24 hours", 1], ["7d", "7 days", 7], ["30d", "30 days", 30], ["all", "All time", Infinity]];
const PAGE_SIZES = [25, 50, 100];
const ALL = "All activity";

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
const fmtTime = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit" });

const outcomeTag = (o: ActivityEntry["outcome"]) => (o === "success" ? "ok" : o === "failure" ? "err" : "pending");
const outcomeLabel = (o: ActivityEntry["outcome"]) => (o === "success" ? "Success" : o === "failure" ? "Failed" : "Info");

function RoleTag({ role }: { role: ActivityEntry["role"] }) {
  if (role === "admin") return <span className="tag" style={{ background: "var(--navy)", color: "#fff" }}>Admin</span>;
  if (role === "member") return <span className="tag pending">Member</span>;
  if (role === "operator") return <span className="tag" style={{ background: "#e8efff", color: "var(--navy)" }}>Operator</span>;
  if (role === "clerk") return <span className="tag" style={{ background: "#e8efff", color: "var(--navy)" }}>Data clerk</span>;
  if (role === "anonymous") return <span className="tag warn">Not signed in</span>;
  return <span className="tag pending">System</span>;
}

export default function ActivityPage() {
  const everything = useActivity();
  const access = useAccess();
  const me = useUser();
  const staff = useStaff();
  const isAdmin = access.role === "admin";
  // Operators see their own activity and their data clerks'; the administrator sees everything.
  const events = useMemo(() => {
    if (isAdmin) return everything;
    const ids = new Set<string>([me.id, ...clerksOf(staff, me.id).map((c) => c.id)]);
    return everything.filter((e) => ids.has(e.actorId));
  }, [everything, isAdmin, me.id, staff]);

  const [q, setQ] = useState("");
  const [category, setCategory] = useState<Category | "">("");
  const [outcome, setOutcome] = useState<Outcome>("all");
  const [range, setRange] = useState<Range>("all");
  const [newestFirst, setNewestFirst] = useState(true);
  const [pageSize, setPageSize] = useState(25);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<string | null>(null);

  const stats = useMemo(() => {
    const day = Date.now() - 864e5;
    return {
      total: events.length,
      last24: events.filter((e) => new Date(e.when).getTime() >= day).length,
      admin: events.filter((e) => e.role === "admin").length,
      failed: events.filter((e) => e.outcome === "failure").length,
    };
  }, [events]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const days = RANGES.find(([k]) => k === range)![2];
    const since = days === Infinity ? 0 : Date.now() - days * 864e5;
    const list = events.filter((e) => {
      if (category && e.category !== category) return false;
      if (outcome !== "all" && e.outcome !== outcome) return false;
      if (since && new Date(e.when).getTime() < since) return false;
      if (!needle) return true;
      return [e.actor, e.actorId, e.action, e.detail ?? "", e.category, e.role].join(" ").toLowerCase().includes(needle);
    });
    return [...list].sort((a, b) => (newestFirst ? b.when.localeCompare(a.when) : a.when.localeCompare(b.when)));
  }, [events, q, category, outcome, range, newestFirst]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pages);
  const start = (safePage - 1) * pageSize;
  const rows = filtered.slice(start, start + pageSize);
  const hasDemo = events.some((e) => e.demo);
  const filtersOn = !!q || !!category || outcome !== "all" || range !== "all";

  useEffect(() => { setPage(1); setOpen(null); }, [q, category, outcome, range, pageSize, newestFirst]);

  const clearFilters = () => { setQ(""); setCategory(""); setOutcome("all"); setRange("all"); };

  function exportRows() {
    downloadCsv(`activity-log-${new Date().toISOString().slice(0, 10)}.csv`, [
      ["When (ISO)", "Actor", "Actor ID", "Role", "Category", "Action", "Detail", "Outcome", "Event ID"],
      ...filtered.map((e) => [e.when, e.actor, e.actorId, e.role, e.category, e.action, e.detail ?? "", e.outcome, e.id]),
    ]);
  }

  return (
    <>
      <Crumb title="Activity log" path="Admin › Activity log" subtitle="Who did what, and when — sign-ins, account and membership changes, admin actions, bulk uploads and blocked attempts." />

      <div className="mstats">
        <div><b>{stats.total}</b><span>Events recorded</span></div>
        <div><b>{stats.last24}</b><span>Last 24 hours</span></div>
        <div><b>{stats.admin}</b><span>Admin actions</span></div>
        <div><b style={{ color: stats.failed ? "var(--err)" : undefined }}>{stats.failed}</b><span>Failed or blocked</span></div>
      </div>

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        {/* ---- search + category ---- */}
        <div className="mfilters">
          <div className="search" style={{ maxWidth: "none", minWidth: 240, flex: 2 }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by person, ID, action or detail…" aria-label="Search activity" />
            <button title="Clear" aria-label="Clear search" onClick={() => setQ("")}>×</button>
          </div>
          <div style={{ flex: "1 1 220px", minWidth: 200 }}>
            <Combobox value={category || ALL} clearable={false} options={[ALL, ...CATEGORIES]} placeholder="Category"
              onChange={(v) => setCategory(v === ALL ? "" : (v as Category))} />
          </div>
        </div>

        {/* ---- outcome + date range + export ---- */}
        <div className="mfilters" style={{ paddingTop: 0 }}>
          <div className="pill-tabs" role="tablist" aria-label="Outcome">
            {([["all", "All"], ["success", "Success"], ["failure", "Failed / blocked"]] as [Outcome, string][]).map(([k, label]) => (
              <button key={k} role="tab" aria-selected={outcome === k} className={outcome === k ? "on" : ""} onClick={() => setOutcome(k)}>{label}</button>
            ))}
          </div>
          <div className="pill-tabs" role="tablist" aria-label="Date range">
            {RANGES.map(([k, label]) => (
              <button key={k} role="tab" aria-selected={range === k} className={range === k ? "on" : ""} onClick={() => setRange(k)}>{label}</button>
            ))}
          </div>
          {filtersOn && <button className="link" style={{ fontSize: 13.5 }} onClick={clearFilters}>Clear filters</button>}
          <span style={{ flex: 1 }} />
          <button className="btn ghost sm" onClick={exportRows} disabled={filtered.length === 0}>⬇ Export {filtered.length} event{filtered.length === 1 ? "" : "s"}</button>
        </div>

        {/* ---- table ---- */}
        <div className="mtable">
          <table>
            <thead>
              <tr>
                <th style={{ width: 170 }}>
                  <button className="sortbtn on" onClick={() => setNewestFirst((v) => !v)} aria-label="Reverse the time order">
                    When<span className="arrows">{newestFirst ? "▼" : "▲"}</span>
                  </button>
                </th>
                <th>Who</th>
                <th>Category</th>
                <th>What happened</th>
                <th style={{ width: 100 }}>Outcome</th>
                <th style={{ width: 40 }}></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((e) => {
                const isOpen = open === e.id;
                return (
                  <Fragment key={e.id}>
                    <tr className={isOpen ? "sel" : ""}>
                      <td style={{ whiteSpace: "nowrap" }}>{fmtDate(e.when)}<div className="muted" style={{ fontSize: 12.5 }}>{fmtTime(e.when)}</div></td>
                      <td>
                        <b>{e.actor}</b>
                        <div style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 3, flexWrap: "wrap" }}>
                          {e.actorId && <span className="mono muted" style={{ fontSize: 12.5 }}>{e.actorId}</span>}
                          <RoleTag role={e.role} />
                        </div>
                      </td>
                      <td><span className="tag pending">{e.category}</span></td>
                      <td style={{ minWidth: 260 }}>{e.action}{e.detail && <div className="muted" style={{ fontSize: 13 }}>{e.detail}</div>}</td>
                      <td><span className={`tag ${outcomeTag(e.outcome)}`}>{outcomeLabel(e.outcome)}</span></td>
                      <td>
                        <button className="iconsq" style={{ width: 30, height: 30 }} aria-expanded={isOpen} aria-label={isOpen ? "Hide details" : "Show details"} onClick={() => setOpen(isOpen ? null : e.id)}>
                          <Icon name="chevron" size={14} className={isOpen ? "rot90" : ""} />
                        </button>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="detailrow">
                        <td colSpan={6}>
                          <dl className="kv">
                            <dt>Event ID</dt><dd className="mono">{e.id}</dd>
                            <dt>Exact time</dt><dd className="mono">{e.when}</dd>
                            <dt>Person</dt><dd>{e.actor}{e.actorId ? ` (${e.actorId})` : ""}</dd>
                            <dt>Role</dt><dd>{e.role}</dd>
                            <dt>Category</dt><dd>{e.category}</dd>
                            <dt>Action</dt><dd>{e.action}</dd>
                            {e.detail && <><dt>Detail</dt><dd>{e.detail}</dd></>}
                            {e.count !== undefined && <><dt>People affected</dt><dd>{e.count}</dd></>}
                            <dt>Outcome</dt><dd>{outcomeLabel(e.outcome)}</dd>
                            {e.demo && <><dt>Note</dt><dd className="muted">Sample history added for demonstration.</dd></>}
                          </dl>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {rows.length === 0 && (
                <tr><td colSpan={6} style={{ textAlign: "center", padding: 40 }} className="muted">
                  No activity matches these filters. {filtersOn && <button className="link" onClick={clearFilters}>Clear filters</button>}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>

        {/* ---- pager ---- */}
        <div className="mpager">
          <span className="muted" style={{ fontSize: 13.5 }}>
            {filtered.length === 0 ? "0 events" : `Showing ${start + 1}–${Math.min(start + pageSize, filtered.length)} of ${filtered.length}`}
          </span>
          <span style={{ flex: 1 }} />
          <span className="muted" style={{ fontSize: 13 }}>Rows</span>
          <div className="pill-tabs small">
            {PAGE_SIZES.map((n) => <button key={n} className={pageSize === n ? "on" : ""} onClick={() => setPageSize(n)}>{n}</button>)}
          </div>
          <button className="btn ghost sm" disabled={safePage <= 1} onClick={() => setPage(safePage - 1)} aria-label="Previous page"><Icon name="chevron" size={14} className="flip" /></button>
          <span style={{ fontSize: 13.5 }}>Page {safePage} / {pages}</span>
          <button className="btn ghost sm" disabled={safePage >= pages} onClick={() => setPage(safePage + 1)} aria-label="Next page"><Icon name="chevron" size={14} /></button>
        </div>
      </div>

      <p className="muted" style={{ fontSize: 12.5, margin: "4px 2px 0" }}>
        {!isAdmin && "You are seeing activity by you and your data clerks. "}{isAdmin && hasDemo && "Includes sample history for demonstration. "}New activity is recorded as it happens. This log can only be read and exported — entries can’t be edited or deleted here.
        {" "}Prototype note: the log is stored in this browser; in the real system it is kept on the server.
      </p>
    </>
  );
}
