import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { Icon } from "../icons";
import { useMembership } from "../membership";
import { useRole } from "../auth";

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
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("ippms_nav_collapsed") === "1");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => { localStorage.setItem("ippms_nav_collapsed", collapsed ? "1" : "0"); }, [collapsed]);
  useEffect(() => { setMobileOpen(false); setMenuOpen(false); window.scrollTo(0, 0); }, [loc.pathname]);
  useEffect(() => {
    function onDoc(e: MouseEvent) { if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false); }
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
          <div className="mark">IP</div>
          <strong className="lbl">IPPMS</strong>
        </div>

        <nav className="nav">
          <div className="cap lbl">Menu</div>
          <NavLink to="/" end onClick={close} title={collapsed ? "Dashboard" : undefined} className="navlink">
            <Icon name="dashboard" /><span className="lbl">Dashboard</span>
          </NavLink>
          {GROUPS.map((g) => <NavGroup key={g.base} group={g} collapsed={collapsed} onNavigate={close} />)}

          {isAdmin && (
            <>
              <div className="cap lbl" style={{ marginTop: 14 }}>Admin</div>
              <NavLink to="/admin/bulk" onClick={close} title={collapsed ? "Bulk Registration" : undefined} className="navlink">
                <Icon name="upload" /><span className="lbl">Bulk Registration</span>
              </NavLink>
            </>
          )}
        </nav>

        <div className="side-foot lbl">IPPMS 0.1.0 · prototype</div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="top-left">
            <button className="icon-toggle" aria-label="Toggle navigation"
              onClick={() => (window.innerWidth < 900 ? setMobileOpen((o) => !o) : setCollapsed((c) => !c))}>
              <Icon name="menu" size={20} />
            </button>
            <div className="seal">
              <div className="seal-mark">OR</div>
              <div className="seal-text"><b>Office of the Registrar</b><span>ORG · placeholder branding</span></div>
            </div>
          </div>

          <div className="top-right">
            {isAdmin ? (
              <span className="chip admin" title="Signed in with an administrator account">
                <Icon name="shield" size={14} stroke={2.4} /> Administrator
              </span>
            ) : (
              <span className={`chip ${m ? "ok" : "warn"}`} title={m ? m.party : "You are not registered with a party"}>
                <Icon name={m ? "check" : "alert"} size={14} stroke={2.4} />
                {m ? "Member" : "Not a member"}
              </span>
            )}

            <div className="user-menu" ref={menuRef}>
              <button className="user-btn" aria-haspopup="menu" aria-expanded={menuOpen} onClick={() => setMenuOpen((o) => !o)}>
                <span className="avatar">{isAdmin ? "SA" : "AO"}</span>
                <span className="uname">{isAdmin ? "System Administrator" : "Austin Oduma"}</span>
                <Icon name="down" size={16} />
              </button>
              {menuOpen && (
                <div className="menu-pop" role="menu">
                  <div className="menu-head"><b>{isAdmin ? "System Administrator" : "Austin Oduma"}</b><span>{isAdmin ? "Administrator account" : "ID 34229052"}</span></div>
                  {isAdmin ? (
                    <button role="menuitem" onClick={() => nav("/admin/bulk")}><Icon name="upload" size={16} /> Bulk registration</button>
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
          <span>© {new Date().getFullYear()} IPPMS 0.1.0 (redesign prototype)</span>
          <span>Placeholder branding — not an official site</span>
        </footer>
      </div>
    </div>
  );
}
