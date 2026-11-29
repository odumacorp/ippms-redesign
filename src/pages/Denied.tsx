import { useNavigate } from "react-router-dom";
import { Crumb } from "./ui";
import { Icon } from "../icons";

/** Shown when a signed-in member opens an admin-only page. */
export default function AccessDenied({ onSwitchToAdmin }: { onSwitchToAdmin: () => void }) {
  const nav = useNavigate();
  return (
    <>
      <Crumb title="Access restricted" path="Admin" />
      <div className="card state-card" style={{ borderTop: "3px solid var(--err)" }}>
        <div className="ic" style={{ background: "var(--err-soft)", color: "var(--err)" }}><Icon name="shield" size={26} /></div>
        <h3>This page is for administrators only</h3>
        <p>Your account doesn't have permission to open Bulk Registration. If you are a system administrator, sign in with your administrator account.</p>
        <div className="toolbar" style={{ justifyContent: "center", marginBottom: 0 }}>
          <button className="btn sm" onClick={() => nav("/")}>Back to dashboard</button>
          <button className="btn ghost sm" onClick={onSwitchToAdmin}>Sign in as administrator</button>
        </div>
      </div>
    </>
  );
}
