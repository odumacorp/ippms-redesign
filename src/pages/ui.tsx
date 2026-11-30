import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Icon } from "../icons";

export function Crumb({ title, path, subtitle }: { title: string; path: string; subtitle?: string }) {
  const parts = path.split("›").map((x) => x.trim()).filter(Boolean);
  return (
    <header className="pagehead">
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link to="/">Home</Link>
        {parts.map((p, i) => (
          <span key={i} style={{ display: "contents" }}>
            <span className="sep">/</span>
            {i === parts.length - 1 ? <span className="cur" aria-current="page">{p}</span> : <span>{p}</span>}
          </span>
        ))}
      </nav>
      <h1>{title}</h1>
      {subtitle && <p className="subtitle">{subtitle}</p>}
    </header>
  );
}

export function Field({ label, req, children, span, changed }: { label: string; req?: boolean; children: React.ReactNode; span?: 2 | "full"; changed?: { from?: string } | null }) {
  return (
    <div className={`${span === "full" ? "full" : span === 2 ? "col-2" : ""} ${changed ? "fld-changed" : ""}`}>
      <label style={{ display: "block", fontSize: 14, marginBottom: 7 }}>{label} {req && <span className="req">*</span>}{changed && <span className="chg-badge"><i />Changed</span>}</label>
      {children}
      {changed && changed.from !== undefined && <div className="chg-was"><span>Before</span><s>{changed.from}</s></div>}
    </div>
  );
}

export function EmptyState({ title, note }: { title: string; note: string }) {
  return (
    <div className="empty">
      <div className="ic">!</div>
      <h4>{title}</h4>
      <p>{note}</p>
    </div>
  );
}

/** List page: a "New/Make" action, a search box, and either content or an empty state. */
export function ListPage(props: {
  title: string; path: string; actionLabel: string; actionTo?: string; onAction?: () => void;
  children?: React.ReactNode | ((q: string) => React.ReactNode); pages?: number; subtitle?: string;
}) {
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const pages = props.pages ?? 0;
  return (
    <>
      <Crumb title={props.title} path={props.path} subtitle={props.subtitle} />
      <div className="listbar">
        {props.actionTo
          ? <Link to={props.actionTo} className="btn sm" style={{ textDecoration: "none" }}>{props.actionLabel}</Link>
          : <button className="btn sm" onClick={props.onAction}>{props.actionLabel}</button>}
        <div className="search">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" />
          <button title="Search" aria-label="Search" onClick={(e) => (e.currentTarget.parentElement?.querySelector("input") as HTMLInputElement | null)?.focus()}>⌕</button>
          <button title="Clear" onClick={() => setQ("")}>×</button>
        </div>
      </div>
      <div className="card">
        {(typeof props.children === "function" ? props.children(q.trim().toLowerCase()) : props.children) ?? <EmptyState title="No records yet" note="You have not created any records. Use the button above to start." />}
        {pages > 0 && (
          <div className="pager">
            <button onClick={() => setPage(1)}>«</button>
            {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
              <button key={n} className={n === page ? "on" : ""} onClick={() => setPage(n)}>{n}</button>
            ))}
            <button onClick={() => setPage(pages)}>»</button>
          </div>
        )}
      </div>
    </>
  );
}

export { COUNTIES, KENYA_PARTIES as PARTIES } from "../data/kenya";

/** The one dropdown used everywhere: click to open, type to filter, arrows + Enter, × to clear. */
export function Combobox({ value, onChange, options, placeholder = "Select…", disabled, variant = "input", clearable = true, width, id }: {
  value: string; onChange: (v: string) => void; options: string[]; placeholder?: string;
  disabled?: boolean; variant?: "input" | "cell"; clearable?: boolean; width?: number | string; id?: string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const [pos, setPos] = useState<{ left: number; width: number; top?: number; bottom?: number; maxH: number } | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const matches = options.filter((o) => o.toLowerCase().includes(q.trim().toLowerCase()));

  /** Fixed-position menu: sized to the space available and flipped above the field when there is little room below. */
  function place() {
    const r = wrap.current?.getBoundingClientRect();
    if (!r) return;
    const vh = window.innerHeight;
    const below = vh - r.bottom - 12;
    const above = r.top - 12;
    const flip = below < 240 && above > below;
    const maxH = Math.max(120, Math.min(320, flip ? above : below));
    const vw = window.innerWidth;
    const width = Math.min(Math.max(r.width, 180), vw - 16);
    setPos({
      left: Math.max(8, Math.min(r.left, vw - width - 8)), width, maxH,
      ...(flip ? { bottom: vh - r.top + 4 } : { top: r.bottom + 4 }),
    });
  }
  function openMenu() { place(); setOpen(true); setQ(""); setHi(Math.max(0, options.indexOf(value))); }
  function pick(v: string) { onChange(v); setQ(""); setOpen(false); }

  // Follow the field if the page (or a scrolling table) moves; never react to scrolling inside the list itself.
  useEffect(() => {
    if (!open) return;
    const onScroll = (e: Event) => { if (menu.current && e.target instanceof Node && menu.current.contains(e.target)) return; place(); };
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", place);
    return () => { window.removeEventListener("scroll", onScroll, true); window.removeEventListener("resize", place); };
  }, [open]);

  // Keep the highlighted option visible when moving with the arrow keys (and when the menu first opens).
  useEffect(() => {
    if (!open) return;
    (menu.current?.children[hi] as HTMLElement | undefined)?.scrollIntoView({ block: "nearest" });
  }, [hi, open, pos]);

  const showClear = clearable && !!value && !disabled && !open;

  return (
    <div ref={wrap} style={{ position: "relative", width }}>
      <input
        id={id}
        className={variant === "cell" ? "grid-in" : "input"}
        style={{ paddingRight: 34, cursor: disabled ? "not-allowed" : "pointer", ...(variant === "cell" ? { minWidth: 150 } : null) }}
        disabled={disabled}
        placeholder={disabled ? "------" : placeholder}
        value={open ? q : value}
        role="combobox" aria-expanded={open} aria-autocomplete="list"
        onFocus={openMenu}
        onClick={() => { if (!open && !disabled) openMenu(); }}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(0); }}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, matches.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
          else if (e.key === "Home") { e.preventDefault(); setHi(0); }
          else if (e.key === "End") { e.preventDefault(); setHi(Math.max(0, matches.length - 1)); }
          else if (e.key === "Enter") { e.preventDefault(); if (matches[hi]) pick(matches[hi]); }
          else if (e.key === "Escape") setOpen(false);
        }}
      />
      <span style={{ position: "absolute", right: showClear ? 28 : 12, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", color: "var(--muted)", fontSize: 10 }}>▼</span>
      {showClear && (
        <button type="button" title="Clear" onMouseDown={(e) => { e.preventDefault(); onChange(""); }}
          style={{ position: "absolute", right: 6, top: "50%", transform: "translateY(-50%)", border: 0, background: "none", cursor: "pointer", color: "var(--muted)", fontSize: 16, padding: "0 4px" }}>×</button>
      )}
      {open && !disabled && pos && (
        <div
          ref={menu}
          role="listbox"
          // Keep focus in the input while dragging the scrollbar / clicking in the list, so the menu doesn't close.
          onMouseDown={(e) => e.preventDefault()}
          style={{
            position: "fixed", zIndex: 1000, left: pos.left, width: pos.width, top: pos.top, bottom: pos.bottom,
            maxHeight: pos.maxH, overflowY: "auto", overscrollBehavior: "contain",
            background: "#fff", border: "1px solid var(--line)", borderRadius: 9, boxShadow: "0 12px 32px rgba(20,29,63,.16)",
          }}
        >
          {matches.length === 0 && <div className="muted" style={{ padding: "10px 14px", fontSize: 14 }}>No matches</div>}
          {matches.map((o, i) => (
            <div key={o} role="option" aria-selected={o === value} onMouseDown={(e) => { e.preventDefault(); pick(o); }} onMouseEnter={() => setHi(i)}
              style={{ padding: "9px 14px", fontSize: 14, cursor: "pointer", whiteSpace: "normal", background: i === hi ? "#eef3ff" : "#fff", fontWeight: o === value ? 700 : 400, color: o === value ? "var(--navy)" : "var(--ink)", display: "flex", justifyContent: "space-between", gap: 8 }}>
              <span>{o}</span>{o === value && <span>✓</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Prominent, dismissible message for form-level problems (sign-in failed, account exists, bad code…). */
export function Notice({ kind = "error", title, children, onClose, action }: {
  kind?: "error" | "success" | "info" | "warning"; title?: string; children: React.ReactNode; onClose?: () => void; action?: React.ReactNode;
}) {
  const icon = kind === "success" ? "check" : kind === "info" ? "info" : "alert";
  return (
    <div className={`notice ${kind}`} role={kind === "error" || kind === "warning" ? "alert" : "status"}>
      <span className="nic"><Icon name={icon} size={18} stroke={2.2} /></span>
      <div className="nb">
        {title && <h4>{title}</h4>}
        <p>{children}</p>
        {action && <div className="nact">{action}</div>}
      </div>
      {onClose && <button type="button" className="nx" aria-label="Dismiss message" onClick={onClose}><Icon name="close" size={16} /></button>}
    </div>
  );
}
