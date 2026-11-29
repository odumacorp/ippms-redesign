import { useState } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";
import Auth from "./pages/Auth";
import Shell from "./pages/Shell";
import Home from "./pages/Home";
import Bulk from "./pages/Bulk";
import { RegistrationStatus, MembershipRegistration, MembershipResignation, MembershipClearance } from "./pages/Account";
import { MyApplications, MakeApplication } from "./pages/PartyReg";
import { NewRequest, MyRequests } from "./pages/Documents";
import { IndependentApplications } from "./pages/Independent";
import AccessDenied from "./pages/Denied";
import { RoleContext, ROLE_KEY, readRole, type Role } from "./auth";

export default function App() {
  const nav = useNavigate();
  const [role, setRole] = useState<Role | null>(() => readRole());

  function login(r: Role) { sessionStorage.setItem(ROLE_KEY, r); sessionStorage.removeItem("ippms_authed"); setRole(r); }
  function logout() { sessionStorage.removeItem(ROLE_KEY); sessionStorage.removeItem("ippms_authed"); setRole(null); }

  if (!role) {
    return (
      <Routes>
        <Route path="/login" element={<Auth onLogin={login} />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <RoleContext.Provider value={role}>
      <Shell onLogout={logout}>
        <Routes>
          <Route path="/" element={<Home />} />

          <Route path="/account/status" element={<RegistrationStatus />} />
          <Route path="/account/registration" element={<MembershipRegistration />} />
          <Route path="/account/resignation" element={<MembershipResignation />} />
          <Route path="/account/clearance" element={<MembershipClearance />} />

          <Route path="/party-reg/applications" element={<MyApplications />} />
          <Route path="/party-reg/make" element={<MakeApplication />} />

          <Route path="/documents/new" element={<NewRequest />} />
          <Route path="/documents/mine" element={<MyRequests />} />

          <Route path="/independent/applications" element={<IndependentApplications />} />

          {/* Admin-only. NOTE: this is a UI guard for the prototype — enforce the role on the server in production. */}
          <Route
            path="/admin/bulk"
            element={role === "admin"
              ? <Bulk />
              : <AccessDenied onSwitchToAdmin={() => { logout(); nav("/login?as=admin"); }} />}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Shell>
    </RoleContext.Provider>
  );
}
