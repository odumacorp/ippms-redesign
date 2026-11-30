import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Crumb, Combobox, PARTIES, COUNTIES } from "./ui";
import { CONSTITUENCIES, wardsFor, pollingCentresFor } from "../data/kenya";
import { Icon } from "../icons";
import {
  BULK_FIELDS, bulkChanges, bulkSetParty, bulkUpdateMembers, restoreMembers, updateMember, useAudit, useMembers, type BulkPatch, type Member,
} from "../members";
import MemberDrawer, { type MemberPatch } from "./MemberEditor";
import { useAccess, useUser } from "../auth";
import { markRead, useNotifications, type NoteChange } from "../notifications";
import { notifySupervisors } from "../supervisors";

type SortKey = "name" | "id" | "party" | "status" | "county" | "updated";
type Status = "all" | "registered" | "unregistered";
type Pending = { kind: "fields"; patch: BulkPatch } | { kind: "unregister" } | null;

const PAGE_SIZES = [10, 25, 50];
const SORTS: Record<string, { key: SortKey; dir: "asc" | "desc" }> = {
  "Party (A → Z)": { key: "party", dir: "asc" },
  "Party (Z → A)": { key: "party", dir: "desc" },
  "Name (A → Z)": { key: "name", dir: "asc" },
  "Name (Z → A)": { key: "name", dir: "desc" },
  "County (A → Z)": { key: "county", dir: "asc" },
  "Recently updated": { key: "updated", dir: "desc" },
};
const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
const fmtTime = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

function csvCell(v: string) {
  const safe = /^[=+\-@\t\r]/.test(v) ? `'${v}` : v;     // stop spreadsheet formula injection
  return `"${safe.replace(/"/g, '""')}"`;
}
const FIELD_LABEL: Record<string, string> = { name: "Name", phone: "Phone", email: "Email", party: "Party", county: "County", constituency: "Constituency", ward: "Ward", pollingCentre: "Polling centre", gender: "Gender", dob: "Date of birth", religion: "Religion", ethnicity: "Ethnicity", pwd: "Person with disability" };
const show = (v: unknown) => (v === undefined || v === null || v === "" || v === false ? "—" : v === true ? "Yes" : String(v));
function exportCsv(list: Member[]) {
  notifySupervisors("Members exported", (who) => `${who} downloaded ${list.length} member${list.length === 1 ? "" : "s"} as CSV.`);
  const head = ["National ID", "Name", "Phone", "Email", "Party", "Status", "County", "Source", "Updated"];
  const rows = list.map((m) => [m.id, m.name, m.phone, m.email, m.party ?? "", m.party ? "Registered" : "Unregistered", m.county ?? "", m.source, m.updated]);
  const csv = [head, ...rows].map((r) => r.map(csvCell).join(",")).join("\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  a.download = `members-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function MembersPage() {
  const members = useMembers();
  const { can } = useAccess();
  const canEdit = can("members.edit"), canBulk = can("members.bulk"), canExport = can("members.export");
  const canSelect = canBulk || canExport || canEdit;     // ticking rows: to edit, export, or (with the bulk privilege) change them together
  const audit = useAudit();

  const [q, setQ] = useState("");
  const [status, setStatus] = useState<Status>("all");
  const [partyFilter, setPartyFilter] = useState("");
  const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "party", dir: "asc" });
  const [pageSize, setPageSize] = useState(25);
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState<BulkPatch>({});          // multi-edit: only the filled-in fields are changed
  const [editId, setEditId] = useState<string | null>(null);
  const [editQueue, setEditQueue] = useState<string[] | null>(null);   // "Edit selected": the editor steps through only these
  const [pending, setPending] = useState<Pending>(null);
  const [last, setLast] = useState<{ previous: Member[]; text: string } | null>(null);
  const headCheck = useRef<HTMLInputElement>(null);

  // ---- derived data ----
  // ---- reviewing what a data clerk / operator changed (opened from a notification) ----
  const me = useUser();
  const notes = useNotifications(me.id);
  const [sp, setSp] = useSearchParams();
  const rv = useMemo(() => {
    const id = sp.get("review"); const n = id ? notes.find((x) => x.id === id) : undefined;
    if (!n) return null;
    if (n.changes?.length) return n;
    // older notifications recorded only the member's ID in the text: still show just that member
    const ids = [...n.body.matchAll(/\((\d{5,12})\)/g)].map((m) => m[1]);
    const named = n.body.match(/changed (.+?) for /)?.[1]?.split(/,\s*/) ?? [];      // e.g. "name, pwd, constituency"
    const fields = named.filter((k) => FIELD_LABEL[k]).map((k) => ({ key: k, label: FIELD_LABEL[k] }));
    return ids.length ? { ...n, changes: ids.map((i) => ({ id: i, name: "", fields })) } : null;
  }, [sp, notes]);
  const changeOf = useMemo(() => new Map<string, NoteChange>((rv?.changes ?? []).map((c) => [c.id, c])), [rv]);
  useEffect(() => { if (rv && !rv.read) markRead(rv.id); }, [rv]);
  const hit = (m: Member, key: string) => changeOf.get(m.id)?.fields.find((f) => f.key === key);

  const stats = useMemo(() => {
    const registered = members.filter((m) => m.party).length;
    return { total: members.length, registered, unregistered: members.length - registered, parties: new Set(members.map((m) => m.party).filter(Boolean)).size };
  }, [members]);

  const partyCounts = useMemo(() => {
    const c = new Map<string, number>();
    members.forEach((m) => m.party && c.set(m.party, (c.get(m.party) ?? 0) + 1));
    return [...c.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [members]);

  // Party picker: every party on the register (plus any already in the list), each with its member count.
  const ALL_PARTIES = "All parties";
  const countOf = useMemo(() => new Map(partyCounts), [partyCounts]);
  const allParties = useMemo(() => [...new Set([...PARTIES, ...partyCounts.map(([p]) => p)])].sort((a, b) => (countOf.get(b) ?? 0) - (countOf.get(a) ?? 0) || a.localeCompare(b)), [partyCounts, countOf]);   // parties with members first
  const labelOf = (p: string) => `${p} — ${countOf.get(p) ?? 0}`;
  const labelToParty = useMemo(() => new Map(allParties.map((p) => [`${p} — ${countOf.get(p) ?? 0}`, p])), [allParties, countOf]);
  const pickerOptions = [ALL_PARTIES, ...allParties.map(labelOf)];
  const pickerValue = partyFilter ? labelOf(partyFilter) : ALL_PARTIES;

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = members.filter((m) => {
      if (rv) return changeOf.has(m.id);
      if (status === "registered" && !m.party) return false;
      if (status === "unregistered" && m.party) return false;
      if (partyFilter && m.party !== partyFilter) return false;
      if (!needle) return true;
      return [m.name, m.id, m.phone, m.email, m.party ?? "unregistered", m.county ?? "", m.source].join(" ").toLowerCase().includes(needle);
    });
    const dir = sort.dir === "asc" ? 1 : -1;
    const val = (m: Member): string => {
      switch (sort.key) {
        case "name": return m.name;
        case "id": return m.id;
        case "party": return m.party ?? "";
        case "status": return m.party ? "Registered" : "Unregistered";
        case "county": return m.county ?? "";
        case "updated": return m.updated;
      }
    };
    return [...list].sort((a, b) => {
      // people with nothing in the sorted column always go last, whichever direction is chosen
      const av = val(a), bv = val(b);
      if (!av && bv) return 1;
      if (av && !bv) return -1;
      return av.localeCompare(bv, undefined, { numeric: true }) * dir || a.name.localeCompare(b.name);
    });
  }, [members, q, status, partyFilter, sort, rv, changeOf]);

  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pages);
  const start = (safePage - 1) * pageSize;
  const rows = filtered.slice(start, start + pageSize);

  // Changing what is shown clears the selection, so a bulk change can never touch people you can't see.
  useEffect(() => { setSelected(new Set()); setPending(null); setBulk({}); setPage(1); }, [q, status, partyFilter, pageSize]);

  const allOnPage = rows.length > 0 && rows.every((m) => selected.has(m.id));
  const someOnPage = rows.some((m) => selected.has(m.id));
  useEffect(() => { if (headCheck.current) headCheck.current.indeterminate = someOnPage && !allOnPage; }, [someOnPage, allOnPage]);

  const selectedMembers = useMemo(() => members.filter((m) => selected.has(m.id)), [members, selected]);

  const sortLabel = Object.entries(SORTS).find(([, v]) => v.key === sort.key && v.dir === sort.dir)?.[0] ?? "";

  // ---- editing one member at a time ----
  const editMember = editId ? members.find((m) => m.id === editId) ?? null : null;
  // Previous / next walk the selected members, or otherwise the list as currently sorted and filtered.
  // The selected order is fixed when editing starts, so saving a change doesn't reshuffle it.
  const editOrder = editQueue ?? filtered.map((m) => m.id);
  const editIndex = editId ? editOrder.indexOf(editId) : -1;
  const prevId = editIndex > 0 ? editOrder[editIndex - 1] : null;
  const nextId = editIndex >= 0 && editIndex < editOrder.length - 1 ? editOrder[editIndex + 1] : null;
  const openOne = (id: string) => { setEditQueue(null); setEditId(id); };
  function editSelected() {
    const ids = filtered.filter((m) => selected.has(m.id)).map((m) => m.id);
    if (ids.length) { setEditQueue(ids); setEditId(ids[0]); }
  }

  function saveMember(id: string, patch: MemberPatch) {
    const previous = updateMember(id, patch);
    if (!previous) return;
    setLast({ previous: [previous], text: `Saved changes to ${patch.name ?? previous.name}.` });
    const prev = previous as unknown as Record<string, unknown>;
    const details = (Object.keys(patch) as string[]).filter((k) => FIELD_LABEL[k] && show(patch[k as keyof MemberPatch]) !== show(prev[k]))
      .map((k) => ({ label: FIELD_LABEL[k], from: show(prev[k]), to: show(patch[k as keyof MemberPatch]) }));
    const fields = (Object.keys(patch) as string[]).filter((k) => FIELD_LABEL[k] && show(patch[k as keyof MemberPatch]) !== show(prev[k]))
      .map((k) => ({ key: k, label: FIELD_LABEL[k], from: show(prev[k]), to: show(patch[k as keyof MemberPatch]) }));
    if (details.length) notifySupervisors("Member details changed", (who) => `${who} changed ${details.map((d) => d.label.toLowerCase()).join(", ")} for ${patch.name ?? previous.name} (${id}).`,
      { details, changes: [{ id, name: patch.name ?? previous.name, fields }], link: "/admin/members?review={id}", linkLabel: "View the changed member" });
  }

  function toggleSort(key: SortKey) {
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: key === "updated" ? "desc" : "asc" }));
  }
  // One row at a time, or Shift-click a second row to tick / untick everyone in between on this page.
  const lastRow = useRef<string | null>(null);
  function toggleRow(id: string, range: boolean) {
    const ids = rows.map((m) => m.id);
    const from = range && lastRow.current ? ids.indexOf(lastRow.current) : -1, to = ids.indexOf(id);
    const on = !selected.has(id);
    const hits = from >= 0 && to >= 0 ? ids.slice(Math.min(from, to), Math.max(from, to) + 1) : [id];
    setSelected((s) => { const n = new Set(s); hits.forEach((x) => (on ? n.add(x) : n.delete(x))); return n; });
    setPending(null);
    lastRow.current = id;
  }
  function togglePage() {
    setSelected((s) => { const n = new Set(s); rows.forEach((m) => (allOnPage ? n.delete(m.id) : n.add(m.id))); return n; });
  }
  const clearFilters = () => { setQ(""); setStatus("all"); setPartyFilter(""); };
  const filtersOn = !!q || status !== "all" || !!partyFilter;

  // ---- bulk modify ----
  function review(p: Pending) { setPending(p); }
  function apply() {
    if (!pending) return;
    const patch = pending.kind === "fields" ? pending.patch : null;
    // only the people who really change are recorded, reported and undone
    const previous = patch
      ? bulkUpdateMembers(selectedMembers.map((m) => m.id), patch)
      : bulkSetParty(selectedMembers.filter((m) => m.party).map((m) => m.id), null);
    const n = previous.length, people = `${n} member${n === 1 ? "" : "s"}`;
    const what = patch ? BULK_FIELDS.filter((k) => patch[k]).map((k) => `${FIELD_LABEL[k].toLowerCase()} to ${patch[k]}`).join(", ") : "";
    setLast({ previous, text: patch ? `${people} updated: ${what}.` : `${people} unregistered.` });
    const changes = previous.map((m) => ({
      id: m.id, name: m.name,
      fields: patch
        ? Object.entries(bulkChanges(m, patch)).map(([k, to]) => ({ key: k, label: FIELD_LABEL[k], from: show(m[k as keyof Member]), to: show(to) }))
        : [{ key: "party", label: "Party", from: show(m.party), to: "Unregistered" }],
    }));
    notifySupervisors("Bulk change to members", (who) => (patch ? `${who} set ${what} for ${people}.` : `${who} unregistered ${people}.`),
      { details: changes.flatMap((c) => c.fields.map((x) => ({ label: `${c.name} (${c.id}) · ${x.label}`, from: x.from, to: x.to }))).slice(0, 200),
        changes: changes.slice(0, 200), link: "/admin/members?review={id}", linkLabel: "View the changed members" });
    setSelected(new Set()); setPending(null); setBulk({});
  }
  function undo() { if (!last) return; restoreMembers(last.previous); notifySupervisors("Member change undone", (who) => `${who} undid their last change (${last.previous.length} member${last.previous.length === 1 ? "" : "s"} restored).`, { details: last.previous.slice(0, 200).map((m) => ({ label: `${m.name} (${m.id})`, to: m.party ?? "Unregistered" })) }); setLast(null); }

  const summary = (() => {
    if (!pending) return null;
    if (pending.kind === "unregister") {
      const reg = selectedMembers.filter((m) => m.party).length;
      return { n: reg, text: `Remove ${reg} registered member${reg === 1 ? "" : "s"} from their party. ${selectedMembers.length - reg} selected ${selectedMembers.length - reg === 1 ? "is" : "are"} already unregistered and won't change.` };
    }
    const diffs = selectedMembers.map((m) => ({ m, d: bulkChanges(m, pending.patch) }));
    const n = diffs.filter((x) => Object.keys(x.d).length).length;
    if (n === 0) return { n, text: "The selected members already have these values." };
    const parts = BULK_FIELDS.flatMap((k) => {
      const set = diffs.filter((x) => x.d[k]).length, cleared = diffs.filter((x) => k in x.d && !x.d[k]).length;
      return [
        ...(set ? [`${FIELD_LABEL[k]} → ${pending.patch[k]} for ${set}`] : []),
        ...(cleared ? [`${FIELD_LABEL[k]} cleared for ${cleared} whose location changes`] : []),
      ];
    });
    const registering = diffs.filter((x) => x.d.party && !x.m.party).length;
    const rest = selectedMembers.length - n;
    return { n, text: `${parts.join("; ")}.${registering ? ` ${registering} unregistered will be registered.` : ""}${rest ? ` ${rest} won't change.` : ""}` };
  })();
  const choose = (patch: BulkPatch) => { setBulk(patch); setPending(null); };
  const bulkOn = Object.values(bulk).some(Boolean);

  const SortTh = ({ k, children, w }: { k: SortKey; children: React.ReactNode; w?: number }) => (
    <th style={{ width: w }} aria-sort={sort.key === k ? (sort.dir === "asc" ? "ascending" : "descending") : "none"}>
      <button className={`sortbtn ${sort.key === k ? "on" : ""}`} onClick={() => toggleSort(k)}>
        {children}<span className="arrows">{sort.key === k ? (sort.dir === "asc" ? "▲" : "▼") : "↕"}</span>
      </button>
    </th>
  );

  return (
    <>
      <Crumb title="Members" path="Admin › Members" subtitle="Everyone in the system, registered with a party or not. Sort by party, open a member to edit their details, or change many at once." />

      {rv && (
        <div className="banner" role="status" style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ flex: 1, minWidth: 220 }}><b>{rv.title}</b> — {rv.by ?? "Someone"} · {new Date(rv.createdAt).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}.
            {" "}Only the {changeOf.size} member{changeOf.size === 1 ? "" : "s"} affected {changeOf.size === 1 ? "is" : "are"} shown. <mark className="chg-key">Highlighted</mark> data was changed.</span>
          <Link className="btn ghost sm" to="/notifications">← Back to notifications</Link>
        </div>
      )}

      {/* ---- summary ---- */}
      <div className="mstats">
        <div><b>{stats.total}</b><span>Total people</span></div>
        <div><b style={{ color: "var(--ok)" }}>{stats.registered}</b><span>Registered</span></div>
        <div><b style={{ color: "var(--warn)" }}>{stats.unregistered}</b><span>Unregistered</span></div>
        <div><b>{stats.parties}</b><span>Parties with members</span></div>
      </div>

      {last && (
        <div className="banner good" role="status" style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <span>✓ {last.text} Members will see the change on their own Registration Status.</span>
          <span style={{ flex: 1 }} />
          <button className="link" onClick={undo}>Undo</button>
          <button className="link" style={{ color: "var(--muted)" }} onClick={() => setLast(null)}>Dismiss</button>
        </div>
      )}

      <div className="card" style={{ padding: 0, overflow: "hidden" }}>
        {/* ---- search + filters ---- */}
        <div className="mfilters">
          <div className="search" style={{ maxWidth: "none", minWidth: 260, flex: 2 }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name, ID, party, county…" aria-label="Search members" />
            <button title="Clear" onClick={() => setQ("")}>×</button>
          </div>
          <div style={{ flex: "0 1 210px", minWidth: 180 }} title="Sort the list">
            <Combobox value={sortLabel} onChange={(v) => SORTS[v] && setSort(SORTS[v])} options={Object.keys(SORTS)} clearable={false} placeholder="Sort by…" />
          </div>
        </div>

        <div className="mfilters" style={{ paddingTop: 0, alignItems: "flex-end" }}>
          <div className="partypick">
            <label htmlFor="party-pick">Party</label>
            <Combobox id="party-pick" value={pickerValue} clearable={false} options={pickerOptions}
              onChange={(l) => setPartyFilter(l === ALL_PARTIES ? "" : labelToParty.get(l) ?? "")} placeholder="Choose a party — type to search" />
          </div>
          <div className="pill-tabs" role="tablist" aria-label="Registration status">
            {([["all", "All", stats.total], ["registered", "Registered", stats.registered], ["unregistered", "Unregistered", stats.unregistered]] as [Status, string, number][]).map(([k, label, n]) => (
              <button key={k} role="tab" aria-selected={status === k} className={status === k ? "on" : ""} onClick={() => setStatus(k)}>{label} <span>{n}</span></button>
            ))}
          </div>
          {filtersOn && <button className="link" style={{ fontSize: 13.5 }} onClick={clearFilters}>Clear filters</button>}
          <span style={{ flex: 1 }} />
          {canExport && <button className="btn ghost sm" onClick={() => exportCsv(selectedMembers.length ? selectedMembers : filtered)}>
            ⬇ Export {selectedMembers.length ? `${selectedMembers.length} selected` : `${filtered.length} shown`}
          </button>}
        </div>

        {partyFilter && (
          <div className="partybar" role="status">
            <span>
              <b>{countOf.get(partyFilter) ?? 0}</b> member{(countOf.get(partyFilter) ?? 0) === 1 ? "" : "s"} registered in <b>{partyFilter}</b>
              {filtered.length !== (countOf.get(partyFilter) ?? 0) && <span className="muted"> · showing {filtered.length} after search / filters</span>}
            </span>
            <button className="link" onClick={() => setPartyFilter("")}>Show all parties</button>
          </div>
        )}

        {/* ---- bulk bar ---- */}
        {canSelect && selected.size > 0 && (
          <div className="bulkbar">
            <div className="bb-top">
              <b>{selected.size} selected</b>
              {allOnPage && filtered.length > rows.length && selected.size < filtered.length && (
                <button className="link" onClick={() => setSelected(new Set(filtered.map((m) => m.id)))}>Select all {filtered.length} matching</button>
              )}
              {canEdit && <button className="btn sm" onClick={editSelected}>✎ Edit {selected.size} selected</button>}
              <span className="muted" style={{ fontSize: 13 }}>Shift-click to select a range</span>
              <span style={{ flex: 1 }} />
              <button className="link" style={{ color: "var(--muted)" }} onClick={() => { setSelected(new Set()); setPending(null); }}>Clear selection</button>
            </div>
            {canBulk && <>
            <p className="muted" style={{ fontSize: 13, margin: "0 0 8px" }}>Edit party registration for everyone selected. Blank fields don’t change. Choose a county to pick a constituency, then a ward.</p>
            <div className="bb-actions" style={{ flexWrap: "wrap", alignItems: "flex-end" }}>
              <div style={{ width: 240, maxWidth: "100%" }}>
                <label style={{ display: "block", fontSize: 12.5, marginBottom: 4 }}>Party</label>
                <Combobox value={bulk.party ?? ""} onChange={(v) => choose({ ...bulk, party: v })} options={PARTIES} placeholder="No change" />
              </div>
              <div style={{ width: 240, maxWidth: "100%" }}>
                <label style={{ display: "block", fontSize: 12.5, marginBottom: 4 }}>County</label>
                <Combobox value={bulk.county ?? ""} onChange={(v) => choose({ party: bulk.party, county: v })} options={COUNTIES} placeholder="No change" />
              </div>
              <div style={{ width: 240, maxWidth: "100%" }}>
                <label style={{ display: "block", fontSize: 12.5, marginBottom: 4 }}>Constituency</label>
                <Combobox value={bulk.constituency ?? ""} onChange={(v) => choose({ party: bulk.party, county: bulk.county, constituency: v })} options={bulk.county ? CONSTITUENCIES[bulk.county] ?? [] : []} disabled={!bulk.county} placeholder="No change" />
              </div>
              <div style={{ width: 240, maxWidth: "100%" }}>
                <label style={{ display: "block", fontSize: 12.5, marginBottom: 4 }}>Ward</label>
                <Combobox value={bulk.ward ?? ""} onChange={(v) => choose({ ...bulk, ward: v, pollingCentre: "" })} options={wardsFor(bulk.constituency ?? "")} disabled={!bulk.constituency} placeholder="No change" />
              </div>
              <div style={{ width: 240, maxWidth: "100%" }}>
                <label style={{ display: "block", fontSize: 12.5, marginBottom: 4 }}>Polling centre</label>
                <Combobox value={bulk.pollingCentre ?? ""} onChange={(v) => choose({ ...bulk, pollingCentre: v })} options={pollingCentresFor(bulk.ward ?? "")} disabled={!bulk.ward} placeholder="No change" />
              </div>
            </div>
            <div className="bb-actions" style={{ marginTop: 10 }}>
              <button className="btn sm" disabled={!bulkOn} onClick={() => review({ kind: "fields", patch: bulk })}>Review changes</button>
              {bulkOn && <button className="link" style={{ fontSize: 13 }} onClick={() => choose({})}>Reset fields</button>}
              <button className="btn ghost sm" style={{ color: "var(--err)", borderColor: "#f0c4c4" }} onClick={() => review({ kind: "unregister" })}>Unregister</button>
            </div>
            </>}

            {pending && summary && (
              <div className="confirm" role="alertdialog" aria-label="Confirm bulk change">
                <p>{summary.text}</p>
                <p className="muted" style={{ fontSize: 13 }}>This also changes what each member sees on their own Registration Status. You can undo it right after.</p>
                <div className="toolbar" style={{ margin: "10px 0 0" }}>
                  <button className={`btn sm ${pending.kind === "unregister" ? "danger" : ""}`} disabled={summary.n === 0} onClick={apply}>
                    {summary.n === 0 ? "Nothing to change" : `Apply to ${summary.n} member${summary.n === 1 ? "" : "s"}`}
                  </button>
                  <button className="btn ghost sm" onClick={() => setPending(null)}>Cancel</button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ---- table ---- */}
        <div className="mtable">
          <table>
            <thead>
              <tr>
                {canSelect && <th style={{ width: 44 }}><input ref={headCheck} type="checkbox" aria-label="Select all on this page" checked={allOnPage} onChange={togglePage} /></th>}
                <SortTh k="name">Name</SortTh>
                <SortTh k="id">National ID</SortTh>
                <SortTh k="party">Party</SortTh>
                <SortTh k="status">Status</SortTh>
                <SortTh k="county">County</SortTh>
                <th>Source</th>
                <SortTh k="updated">Updated</SortTh>
                {rv && <th>What changed</th>}
                {canEdit && <th style={{ width: 80 }}></th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((m) => (
                <tr key={m.id} className={`${selected.has(m.id) ? "sel" : ""} ${changeOf.get(m.id)?.isNew ? "newrow" : ""}`}>
                  {canSelect && <td><input type="checkbox" aria-label={`Select ${m.name}`} checked={selected.has(m.id)} onChange={(e) => toggleRow(m.id, (e.nativeEvent as MouseEvent).shiftKey)} /></td>}
                  <td className={hit(m, "name") ? "chg" : ""} title={hit(m, "name") ? `Was: ${hit(m, "name")!.from}` : undefined}>{canEdit ? <button className="rowlink" onClick={() => openOne(m.id)}>{m.name}</button> : <b>{m.name}</b>}{changeOf.get(m.id)?.isNew && <span className="tag ok" style={{ marginLeft: 8 }}>New</span>}<div className={`muted ${hit(m, "email") || hit(m, "phone") ? "chg-in" : ""}`} style={{ fontSize: 12.5 }}>{m.email || m.phone}</div></td>
                  <td className="mono">{m.id}</td>
                  <td className={hit(m, "party") ? "chg" : ""} title={hit(m, "party") ? `Was: ${hit(m, "party")!.from}` : undefined}>{m.party ?? <span className="muted">—</span>}</td>
                  <td className={hit(m, "party") ? "chg" : ""}><span className={`tag ${m.party ? "ok" : "pending"}`}>{m.party ? "Registered" : "Unregistered"}</span></td>
                  <td className={hit(m, "county") ? "chg" : ""} title={hit(m, "county") ? `Was: ${hit(m, "county")!.from}` : undefined}>{m.county ?? <span className="muted">—</span>}</td>
                  <td className="muted" style={{ fontSize: 13 }}>{m.source}</td>
                  <td className="muted" style={{ fontSize: 13, whiteSpace: "nowrap" }}>{fmtDate(m.updated)}</td>
                  {rv && (
                    <td style={{ minWidth: 240 }}>
                      {changeOf.get(m.id)!.fields.length === 0 && <span className="muted" style={{ fontSize: 13 }}>Before/after values weren’t recorded for this older notification.</span>}
                      {changeOf.get(m.id)!.fields.some((f) => f.to === undefined && f.from === undefined) && <div className="muted" style={{ fontSize: 12 }}>Old values weren’t recorded.</div>}
                      {changeOf.get(m.id)!.fields.map((f) => (
                        <div key={f.key} className="chg-line"><b>{f.label}</b>{f.from !== undefined && <><s>{f.from}</s> →</>} <mark>{f.to ?? "changed"}</mark></div>
                      ))}
                    </td>
                  )}
                  {canEdit && <td><button className="btn ghost sm" style={{ padding: "6px 14px" }} aria-label={`Edit ${m.name}`} onClick={() => openOne(m.id)}>Edit</button></td>}
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={7 + (rv ? 1 : 0) + (canSelect ? 1 : 0) + (canEdit ? 1 : 0)} style={{ textAlign: "center", padding: 40 }} className="muted">
                  {partyFilter && !q && status === "all" ? <>No members are registered in <b>{partyFilter}</b> yet.</> : <>No members match these filters.</>}{" "}
                  {filtersOn && <button className="link" onClick={clearFilters}>Clear filters</button>}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>

        {/* ---- pager ---- */}
        <div className="mpager">
          <span className="muted" style={{ fontSize: 13.5 }}>
            {filtered.length === 0 ? "0 results" : `Showing ${start + 1}–${Math.min(start + pageSize, filtered.length)} of ${filtered.length}`}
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

      {editMember && canEdit && (
        <MemberDrawer
          key={editMember.id}
          member={editMember}
          changes={changeOf.get(editMember.id)?.fields}
          position={editIndex >= 0 ? editIndex + 1 : 0}
          total={editOrder.length}
          hasPrev={!!prevId}
          hasNext={!!nextId}
          onPrev={() => prevId && setEditId(prevId)}
          onNext={() => nextId && setEditId(nextId)}
          onClose={() => { setEditId(null); setEditQueue(null); }}
          onSave={saveMember}
        />
      )}

      <details className="learn">
        <summary>Recent admin activity ({audit.length})</summary>
        <p style={{ paddingBottom: 6 }}><Link to="/admin/activity">View the full activity log →</Link></p>
        {audit.length === 0 ? <p>No bulk changes yet.</p> : (
          <ul className="activity" style={{ padding: "0 18px 12px" }}>
            {audit.slice(0, 8).map((a, i) => (
              <li key={i}>
                <span className="at"><b>{a.action}</b><span>{a.count} member{a.count === 1 ? "" : "s"} · {fmtTime(a.when)}</span></span>
              </li>
            ))}
          </ul>
        )}
      </details>
    </>
  );
}
