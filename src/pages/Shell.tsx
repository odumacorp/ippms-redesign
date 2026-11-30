import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { Icon } from "../icons";
import { useMembership } from "../membership";
import { useAccess, useRole, useUser } from "../auth";
import { displayName, initialsOf } from "../session";
import { useBranding } from "../branding";
import { BrandMark } from "../Brand";
import { markAllRead, markRead, useNotifications } from "../notifications";
import { useBatches } from "../approvals";

type Item = { to: string; label: string };
type Group = { label: string; icon: string; base: string; items: Item[] };

const GROUPS: Group[] = [
  { label: "My Account", icon: "user", base: "/account", items: [
    { to: "/account/status", label: "Registration Status" },
    { to: "/account/registration", label: "Membership Registration" },
    { to: "/account/resignation", label: "Membership Resignation" },
    { to: "/account/clearance", label: "Membership Clearance" },
  ] },
  { label: "New Party Reg", icon: "edit", base: "/party-reg", items: [
    { to: "/party-reg/applications", label: "My Applications" },
    { to: "/party-reg/make", label: "Make Applications" },
  ] },
  { label: "Party Documents", icon: "file", base: "/documents", items: [
    { to: "/documents/new", label: "New Request" },
    { to: "/documents/mine", label: "My Requests" },
  ] },
  { label: "Independent", icon: "users", base: "/independent", items: [
    { to: "/independent/applications", label: "Applications" },
  ] },
];

function NavGroup({ group, collapsed, onNavigate }: { group: Group; collapsed: boolean; onNavigate: () => void }) {
  const loc = useLocation();
  const nav = useNavigate();
  const hasActive = loc.pathname.startsWith(group.base);
  const [open, setOpen] = useState(hasActive);
  useEffect(() => { if (hasActive) setOpen(true); }, [hasActive]);

  return (
    <div className="grp">
      <button
        className={`grp-btn ${hasActive ? "has-active" : ""}`}
        title={collapsed ? group.label : undefined}
        aria-expanded={open}
        onClick={() => { if (collapsed) { nav(group.items[0].to); onNavigate(); } else setOpen((o) => !o); }}
      >
        <Icon name={group.icon} />
        <span className="lbl">{group.label}</span>
        <span className={`chev ${open ? "open" : ""}`}><Icon name="chevron" size={14} /></span>
      </button>
      {open && !collapsed && (
        <div className="subnav">
          {group.items.map((i) => <NavLink key={i.to} to={i.to} onClick={onNavigate}>{i.label}</NavLink>)}
        </div>
      )}
    </div>
  );
}

export default function Shell({ children, onLogout }: { children: React.ReactNode; onLogout: () => void }) {
  const nav = useNavigate();
  const loc = useLocation();
  const m = useMembership();
  const isAdmin = useRole() === "admin";
  const access = useAccess();
  const { can, role } = access;
  const isStaff = access.isStaff;               // operator or data clerk
  const showTools = isAdmin || isStaff;
  const u = useUser();
  const brand = useBranding();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("ippms_nav_collapsed") === "1");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const bellRef = useRef<HTMLDivElement>(null);
  const [bellOpen, setBellOpen] = useState(false);
  const notes = useNotifications(u.id);
  const unread = notes.filter((n) => !n.read).length;
  const batches = useBatches();
  const approver = isAdmin || (access.role === "operator" && access.can("clerks.manage"));
  const pendingApprovals = approver
    ? batches.filter((b) => b.status === "pending" && (isAdmin || b.managerId === u.id)).length
    : batches.filter((b) => b.status === "pending" && b.submittedBy.id === u.id).length;

  useEffect(() => { localStorage.setItem("ippms_nav_collapsed", collapsed ? "1" : "0"); }, [collapsed]);
  useEffect(() => { setMobileOpen(false); setMenuOpen(false); window.scrollTo(0, 0); }, [loc.pathname]);
  useEffect(() => {
    function onDoc(e: MouseEvent) { if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false); if (bellRef.current && !bellRef.current.contains(e.target as Node)) setBellOpen(false); }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const close = () => setMobileOpen(false);

  return (
    <div className={`shell ${collapsed ? "is-collapsed" : ""} ${mobileOpen ? "mobile-open" : ""}`}>
      <a href="#main" className="skip">Skip to content</a>
      <div className="scrim" onClick={close} />

      <aside className="sidebar" aria-label="Main navigation">
        <div className="logo">
          <BrandMark logo={brand.logo} text={brand.appName} />
          <strong className="lbl">{brand.appName}</strong>
        </div>

        <nav className="nav">
          <div className="cap lbl">Menu</div>
          <NavLink to="/" end onClick={close} title={collapsed ? "Dashboard" : undefined} className="navlink">
            <Icon name="dashboard" /><span className="lbl">Dashboard</span>
          </NavLink>
          {(role === "member" || isAdmin) && GROUPS.map((g) => <NavGroup key={g.base} group={g} collapsed={collapsed} onNavigate={close} />)}

          {showTools && (
            <>
              <div className="cap lbl" style={{ marginTop: 14 }}>{isAdmin ? "Admin" : "Staff tools"}</div>
              {can("members.view") && (
                <NavLink to="/admin/members" onClick={close} title={collapsed ? "Members" : undefined} className="navlink">
                  <Icon name="users" /><span className="lbl">Members</span>
                </NavLink>
              )}
              {can("registration.bulk") && (
                <NavLink to="/admin/bulk" onClick={close} title={collapsed ? "Bulk Registration" : undefined} className="navlink">
                  <Icon name="upload" /><span className="lbl">Bulk Registration</span>
                </NavLink>
              )}
              {can("activity.view") && (
                <NavLink to="/admin/activity" onClick={close} title={collapsed ? "Activity log" : undefined} className="navlink">
                  <Icon name="clock" /><span className="lbl">Activity log</span>
                </NavLink>
              )}
              {(isAdmin || can("clerks.manage") || (role === "clerk" && can("registration.bulk"))) && (
                <NavLink to="/admin/approvals" onClick={close} title={collapsed ? "Approvals" : undefined} className="navlink">
                  <Icon name="check" /><span className="lbl">Approvals</span>
                  {pendingApprovals > 0 && <span className="navbadge">{pendingApprovals}</span>}
                </NavLink>
              )}
              {(isAdmin || can("clerks.manage")) && (
                <NavLink to="/admin/clerks" onClick={close} title={collapsed ? "Data clerks" : undefined} className="navlink">
                  <Icon name="user" /><span className="lbl">Data clerks</span>
                </NavLink>
              )}
              {isAdmin && (
                <NavLink to="/admin/operators" onClick={close} title={collapsed ? "Operators" : undefined} className="navlink">
                  <Icon name="badge" /><span className="lbl">Operators</span>
                </NavLink>
              )}
              {isAdmin && (
                <NavLink to="/admin/branding" onClick={close} title={collapsed ? "Branding" : undefined} className="navlink">
                  <Icon name="image" /><span className="lbl">Branding</span>
                </NavLink>
              )}
            </>
          )}
        </nav>

        <div className="side-foot lbl">{brand.appName} 0.1.0 · prototype</div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="top-left">
            <button className="icon-toggle" aria-label="Toggle navigation"
              onClick={() => (window.innerWidth < 900 ? setMobileOpen((o) => !o) : setCollapsed((c) => !c))}>
              <Icon name="menu" size={20} />
            </button>
            <div className="seal">
              <BrandMark logo={brand.logo} text={brand.orgName} />
              <div className="seal-text"><b>{brand.orgName}</b>{brand.tagline && <span>{brand.tagline}</span>}</div>
            </div>
          </div>

          <div className="top-right">
            {isStaff ? (
              <span className="chip admin" title={`Signed in with an ${role === "operator" ? "operator" : "data clerk"} account`}>
                <Icon name="shield" size={14} stroke={2.4} /> {role === "operator" ? "Operator" : "Data clerk"}
              </span>
            ) : isAdmin ? (
              <span className="chip admin" title="Signed in with an administrator account">
                <Icon name="shield" size={14} stroke={2.4} /> Administrator
              </span>
            ) : (
              <span className={`chip ${m ? "ok" : "warn"}`} title={m ? m.party : "You are not registered with a party"}>
                <Icon name={m ? "check" : "alert"} size={14} stroke={2.4} />
                {m ? "Member" : "Not a member"}
              </span>
            )}

            <div className="bell" ref={bellRef}>
              <button className="iconsq" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} aria-haspopup="true" aria-expanded={bellOpen} onClick={() => setBellOpen((o) => !o)}>
                <Icon name="bell" size={18} />
                {unread > 0 && <span className="bell-dot">{unread > 9 ? "9+" : unread}</span>}
              </button>
              {bellOpen && (
                <div className="bell-pop" role="dialog" aria-label="Notifications">
                  <div className="bell-head"><b>Notifications</b>{unread > 0 && <button className="link" onClick={() => markAllRead(u.id)}>Mark all read</button>}</div>
                  {notes.length === 0 && <p className="muted" style={{ padding: "22px 16px", margin: 0, textAlign: "center", fontSize: 14 }}>You’re all caught up.</p>}
                  <div className="bell-list">
                    {notes.slice(0, 20).map((n) => (
                      <button key={n.id} className={`bell-item ${n.read ? "" : "unread"} ${n.kind}`} onClick={() => { markRead(n.id); setBellOpen(false); nav(`/notifications?open=${n.id}`); }}>
                        <b>{n.title}</b><span>{n.body}</span>
                        <small>{new Date(n.createdAt).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })}</small>
                      </button>
                    ))}
                  </div>
                  <button className="bell-foot" onClick={() => { setBellOpen(false); nav("/notifications"); }}>View all notifications</button>
                </div>
              )}
            </div>

            <div className="user-menu" ref={menuRef}>
              <button className="user-btn" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}>
                <span className="avatar">{initialsOf(u)}</span>
                <span className="uname">{displayName(u)}</span>
                <Icon name="down" size={16} />
              </button>
              {menuOpen && (
                <div className="menu-pop" role="menu">
                  <div className="menu-head"><b>{displayName(u)}</b><span>{isAdmin ? "Administrator account" : isStaff ? (role === "operator" ? "Operator account" : "Data clerk account") : `ID ${u.id}`}</span></div>
                  {showTools ? (
                    <>
                      {can("members.view") && <button role="menuitem" onClick={() => nav("/admin/members")}><Icon name="users" size={16} /> Members</button>}
                      {can("registration.bulk") && <button role="menuitem" onClick={() => nav("/admin/bulk")}><Icon name="upload" size={16} /> Bulk registration</button>}
                      {can("activity.view") && <button role="menuitem" onClick={() => nav("/admin/activity")}><Icon name="clock" size={16} /> Activity log</button>}
                      {(isAdmin || can("clerks.manage")) && <button role="menuitem" onClick={() => nav("/admin/clerks")}><Icon name="user" size={16} /> Data clerks</button>}
                      {isAdmin && <button role="menuitem" onClick={() => nav("/admin/operators")}><Icon name="badge" size={16} /> Operators</button>}
                      {isAdmin && <button role="menuitem" onClick={() => nav("/admin/branding")}><Icon name="image" size={16} /> Branding</button>}
                    </>
                  ) : (
                    <>
                      <button role="menuitem" onClick={() => nav("/account/status")}><Icon name="user" size={16} /> Registration status</button>
                      <button role="menuitem" onClick={() => nav("/account/registration")}><Icon name="edit" size={16} /> Membership details</button>
                    </>
                  )}
                  <div className="menu-sep" />
                  <button role="menuitem" className="danger" onClick={() => { onLogout(); nav("/login"); }}><Icon name="logout" size={16} /> Sign out</button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main id="main" className="content">{children}</main>

        <footer className="footer">
          <span>© {new Date().getFullYear()} {brand.appName} 0.1.0 (redesign prototype)</span>
          <span>Redesign prototype — not an official site</span>
        </footer>
      </div>
    </div>
  );
}
