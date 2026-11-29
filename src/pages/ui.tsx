import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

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

export function Field({ label, req, children, span }: { label: string; req?: boolean; children: React.ReactNode; span?: 2 | "full" }) {
  return (
    <div className={span === "full" ? "full" : span === 2 ? "col-2" : ""}>
      <label style={{ display: "block", fontSize: 14, marginBottom: 7 }}>{label} {req && <span className="req">*</span>}</label>
      {children}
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
          <button title="Search">⌕</button>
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
export function Combobox({ value, onChange, options, placeholder = "Select…", disabled, variant = "input", clearable = true, width }: {
  value: string; onChange: (v: string) => void; options: string[]; placeholder?: string;
  disabled?: boolean; variant?: "input" | "cell"; clearable?: boolean; width?: number | string;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const [rect, setRect] = useState<{ left: number; top: number; width: number } | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const matches = options.filter((o) => o.toLowerCase().includes(q.trim().toLowerCase()));

  function openMenu() {
    const r = wrap.current?.getBoundingClientRect();
    if (r) setRect({ left: r.left, top: r.bottom + 4, width: Math.max(r.width, 180) });
    setOpen(true); setQ(""); setHi(Math.max(0, options.indexOf(value)));
  }
  function pick(v: string) { onChange(v); setQ(""); setOpen(false); }

  // The menu is position:fixed so it is never clipped by scrollable tables; close it if anything scrolls.
  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => { window.removeEventListener("scroll", close, true); window.removeEventListener("resize", close); };
  }, [open]);

  const showClear = clearable && !!value && !disabled && !open;

  return (
    <div ref={wrap} style={{ position: "relative", width }}>
      <input
        className={variant === "cell" ? "grid-in" : "input"}
        style={{ paddingRight: 34, cursor: disabled ? "not-allowed" : "pointer", ...(variant === "cell" ? { minWidth: 150 } : null) }}
        disabled={disabled}
        placeholder={disabled ? "------" : placeholder}
        value={open ? q : value}
        onFocus={openMenu}
        onClick={() => { if (!open && !disabled) openMenu(); }}
        onChange={(e) => { setQ(e.target.value); setOpen(true); setHi(0); }}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") { e.preventDefault(); setHi((h) => Math.min(h + 1, matches.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
          else if (e.key === "Enter") { e.preventDefault(); if (matches[hi]) pick(matches[hi]); }
          else if (e.key === "Escape") setOpen(false);
        }}
      />
      <span style={{ position: "absolute", right: showClear ? 28 : 12, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", color: "var(--muted)", fontSize: 10 }}>▼</span>
      {showClear && (
        <button type="button" title="Clear" onMouseDown={(e) => { e.preventDefault(); onChange(""); }}
          style={{ position: "absolute", right: 6, top: "50%", transform: "translateY(-50%)", border: 0, background: "none", cursor: "pointer", color: "var(--muted)", fontSize: 16, padding: "0 4px" }}>×</button>
      )}
      {open && !disabled && rect && (
        <div style={{ position: "fixed", zIndex: 1000, left: rect.left, top: rect.top, width: rect.width, maxHeight: 260, overflowY: "auto", background: "#fff", border: "1px solid var(--line)", borderRadius: 9, boxShadow: "0 12px 32px rgba(20,29,63,.16)" }}>
          {matches.length === 0 && <div className="muted" style={{ padding: "10px 14px", fontSize: 14 }}>No matches</div>}
          {matches.map((o, i) => (
            <div key={o} onMouseDown={(e) => { e.preventDefault(); pick(o); }} onMouseEnter={() => setHi(i)}
              style={{ padding: "9px 14px", fontSize: 14, cursor: "pointer", whiteSpace: "normal", background: i === hi ? "#eef3ff" : "#fff", fontWeight: o === value ? 700 : 400, color: o === value ? "var(--navy)" : "var(--ink)", display: "flex", justifyContent: "space-between", gap: 8 }}>
              <span>{o}</span>{o === value && <span>✓</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
