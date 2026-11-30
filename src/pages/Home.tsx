import { Link } from "react-router-dom";
import { Icon } from "../icons";
import { Crumb } from "./ui";
import { useMembership } from "../membership";
import { useDocRequests } from "../docRequests";
import { useAccess, useRole, useUser } from "../auth";
import { PERMISSIONS, type Permission } from "../permissions";
import { firstNameOf } from "../session";
import { useMembers } from "../members";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

const ACTIONS = [
  { to: "/account/registration", icon: "edit", title: "Register as a member", desc: "Join a political party of your choice.", accent: true },
  { to: "/account/status", icon: "badge", title: "Check my status", desc: "See which party you belong to, if any." },
  { to: "/account/clearance", icon: "shield", title: "Membership clearance", desc: "Request clearance to change party or run independently." },
  { to: "/party-reg/make", icon: "search", title: "Party name search", desc: "Check that a proposed party name is available." },
  { to: "/documents/new", icon: "file", title: "Request documents", desc: "Get party or member documents, with fees shown upfront." },
  { to: "/independent/applications", icon: "users", title: "Independent candidate", desc: "Apply to contest an election without a party." },
];

// Staff tools. Each needs a privilege; the last two are for the system administrator only.
const TOOLS: { to: string; icon: string; title: string; desc: string; accent?: boolean; perm?: Permission; adminOnly?: boolean }[] = [
  { to: "/admin/members", icon: "users", title: "Members", desc: "Everyone in the system. Search, sort by party, and edit details.", accent: true, perm: "members.view" },
  { to: "/admin/bulk", icon: "upload", title: "Bulk registration", desc: "Register many members at once — each one still verifies individually.", perm: "registration.bulk" },
  { to: "/admin/activity", icon: "clock", title: "Activity log", desc: "Who did what, and when — sign-ins, changes and blocked attempts.", perm: "activity.view" },
  { to: "/admin/clerks", icon: "user", title: "Data clerks", desc: "Create and manage data clerk accounts and what each may do.", perm: "clerks.manage" },
  { to: "/admin/operators", icon: "badge", title: "Operators", desc: "Add up to 5 operators and choose what each may do.", adminOnly: true },
  { to: "/admin/branding", icon: "image", title: "Branding", desc: "Change the app name and logo shown across the site.", adminOnly: true },
];

export default function Home() {
  const members = useMembers();
  const m = useMembership();
  const reqs = useDocRequests();
  const isAdmin = useRole() === "admin";
  const access = useAccess();
  const isStaff = access.isStaff;                     // operator or data clerk
  const tools = TOOLS.filter((t) => (t.adminOnly ? isAdmin : isAdmin || access.can(t.perm!)));
  const u = useUser();

  return (
    <>
      <Crumb title="Dashboard" path="Dashboard" />

      <section className="hero">
        <div className="hello">
          <div className="eyebrow">{greeting()}</div>
          <h2>Welcome, {isAdmin ? "Administrator" : firstNameOf(u)}</h2>
          <p>
            {isStaff
              ? (tools.length ? `Your tools are below. What you can do here is set by your administrator${access.role === "clerk" ? " and operator" : ""}.` : "No privileges have been assigned to your account yet. Ask your administrator.")
              : isAdmin
              ? "Review everyone in the registry, manage operators and data clerks, and keep the site's branding up to date."
              : m
                ? `You are a registered member of ${m.party}. Manage your membership, request documents, or check your status below.`
                : "You are not registered with a political party yet. Register in a couple of minutes, or explore the services below."}
          </p>
          {(!isStaff || tools.length > 0) && (
            <Link to={isStaff ? tools[0].to : isAdmin ? "/admin/members" : m ? "/account/status" : "/account/registration"} className="btn gold sm">
              {isStaff ? `Open ${tools[0].title}` : isAdmin ? "Open members list" : m ? "View my membership" : "Register now"} <Icon name="arrow" size={16} />
            </Link>
          )}
        </div>

        <div className="status-card">
          <div className="k">{isStaff ? "Your access" : isAdmin ? "Registry overview" : "Membership status"}</div>
          {isStaff ? (
            <>
              <div className="big">{access.role === "operator" ? "Operator" : "Data clerk"}</div>
              {access.permissions.length === 0
                ? <p className="muted" style={{ fontSize: 14 }}>No privileges yet.</p>
                : <ul className="activity" style={{ margin: 0 }}>{access.permissions.map((p) => <li key={p} style={{ padding: "7px 0" }}><span className="at"><b style={{ fontSize: 14 }}>{PERMISSIONS[p].label}</b></span></li>)}</ul>}
            </>
          ) : isAdmin ? (
            <>
              <div className="big">{members.length} people</div>
              <dl>
                <dt>Registered</dt><dd>{members.filter((x) => x.party).length}</dd>
                <dt>Unregistered</dt><dd>{members.filter((x) => !x.party).length}</dd>
                <dt>Parties</dt><dd>{new Set(members.map((x) => x.party).filter(Boolean)).size}</dd>
              </dl>
            </>
          ) : m ? (
            <>
              <div className="big">{m.party}</div>
              <span className="tag ok" style={{ alignSelf: "flex-start" }}>● Active member</span>
              <dl>
                <dt>Reference</dt><dd className="mono">{m.ref}</dd>
                <dt>Approved</dt><dd>{m.approvedOn}</dd>
                <dt>County</dt><dd>{m.county}</dd>
              </dl>
            </>
          ) : (
            <>
              <div className="big">Not a member</div>
              <span className="tag warn" style={{ alignSelf: "flex-start" }}>No party on record</span>
              <p className="muted" style={{ fontSize: 14 }}>When you join a party it will show here, with your reference number and location.</p>
            </>
          )}
        </div>
      </section>

      <div className="section-head"><h3>Quick actions</h3></div>
      <div className="tiles">
        {(isStaff ? tools : isAdmin ? [...tools, ...ACTIONS.slice(1)] : ACTIONS).map((a) => (
          <Link key={a.to} to={a.to} className={`tile ${a.accent && (isAdmin || !m) ? "accent" : ""}`}>
            <div className="ti"><Icon name={a.icon} size={22} /></div>
            <h4>{a.title} <Icon name="arrow" size={16} /></h4>
            <p>{a.desc}</p>
          </Link>
        ))}
      </div>

      {!isStaff && (
      <>
      <div className="hero" style={{ marginTop: 28, marginBottom: 0, gridTemplateColumns: isAdmin ? undefined : "1fr" }}>
        <div className="card" style={{ margin: 0 }}>
          <div className="section-head" style={{ margin: "0 0 6px" }}>
            <h3>Recent activity</h3>
            {reqs.length > 0 && <Link to="/documents/mine" style={{ fontSize: 14 }}>View all</Link>}
          </div>
          {reqs.length === 0 && !m ? (
            <p className="muted">Nothing yet. Your registrations and document requests will appear here.</p>
          ) : (
            <ul className="activity">
              {m && (
                <li>
                  <span className="ai"><Icon name="check" /></span>
                  <span className="at"><b>Membership approved — {m.party}</b><span>{m.approvedOn} · {m.ref}</span></span>
                  <span className="tag ok">Approved</span>
                </li>
              )}
              {reqs.slice(0, 4).map((r) => (
                <li key={r.ref}>
                  <span className="ai"><Icon name="doc" /></span>
                  <span className="at"><b>Document request {r.ref}</b><span>{r.date} · {r.lines.length} document{r.lines.length > 1 ? "s" : ""} · KES {r.total.toFixed(2)}</span></span>
                  <span className={`tag ${r.status === "Submitted" ? "ok" : "pending"}`}>{r.status}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {isAdmin && (
        <div className="card" style={{ margin: 0, background: "var(--info-soft)", borderColor: "#cfdcff" }}>
          <div className="section-head" style={{ margin: "0 0 6px" }}><h3>Bulk member registration</h3></div>
          <p>Onboard many members at once. Every member still receives their own one-time code, a coordinator collects them, and you verify the whole batch in one pass.</p>
          <Link to="/admin/bulk" className="btn sm" style={{ marginTop: 16 }}>Open bulk registration <Icon name="arrow" size={16} /></Link>
        </div>
        )}
      </div>

      <div className="section-head"><h3>Know your rights</h3></div>
      <details className="learn">
        <summary>Political party membership status</summary>
        <p>Get to know the party you belong to. This enables you to enjoy the freedom to join, hold office, and participate in political party activities as set out in the Constitution and the Political Parties Act.</p>
      </details>
      <details className="learn">
        <summary>Political party membership registration</summary>
        <p>At will, you can join a political party of choice. Parties are required to recruit registered voters as members, and membership should reflect regional and ethnic diversity, gender balance and the representation of special interest groups.</p>
      </details>
      <details className="learn">
        <summary>Political party membership resignation</summary>
        <p>You can resign from a political party by giving written notice to the party's Secretary General and notifying the Registrar within seven days. On receiving the notification, the Registrar removes your name from that party's membership register.</p>
      </details>
      </>
      )}
    </>
  );
}
