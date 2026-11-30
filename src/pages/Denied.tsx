import { useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { logActivity } from "../activity";
import { useAccess } from "../auth";
import { Crumb } from "./ui";
import { Icon } from "../icons";

/** Shown when a signed-in member opens an admin-only page. */
export default function AccessDenied({ onSwitchToAdmin }: { onSwitchToAdmin: () => void }) {
  const nav = useNavigate();
  const { isStaff } = useAccess();
  const loc = useLocation();
  const logged = useRef(false);
  useEffect(() => {
    if (logged.current) return;          // dev StrictMode runs effects twice; log once
    logged.current = true;
    logActivity({ category: "Security", action: "Blocked: tried to open an admin-only page", detail: loc.pathname, outcome: "failure" });
  }, [loc.pathname]);
  return (
    <>
      <Crumb title="Access restricted" path="Admin" />
      <div className="card state-card" style={{ borderTop: "3px solid var(--err)" }}>
        <div className="ic" style={{ background: "var(--err-soft)", color: "var(--err)" }}><Icon name="shield" size={26} /></div>
        <h3>{isStaff ? "You don’t have access to this page" : "This page is for administrators only"}</h3>
        <p>{isStaff ? "Your account doesn’t include the privilege this page needs. Ask your administrator or operator to grant it." : "Your account doesn’t have permission to open this page. If you are a system administrator, sign in with your administrator account."}</p>
        <div className="toolbar" style={{ justifyContent: "center", marginBottom: 0 }}>
          <button className="btn sm" onClick={() => nav("/")}>Back to dashboard</button>
          {!isStaff && <button className="btn ghost sm" onClick={onSwitchToAdmin}>Sign in as administrator</button>}
        </div>
      </div>
    </>
  );
}
