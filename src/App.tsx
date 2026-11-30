import { useEffect, useMemo, useState, type ReactElement } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router-dom";
import Auth from "./pages/Auth";
import Register from "./pages/Register";
import Shell from "./pages/Shell";
import Home from "./pages/Home";
import Bulk from "./pages/Bulk";
import { RegistrationStatus, MembershipRegistration, MembershipResignation, MembershipClearance } from "./pages/Account";
import { MyApplications, MakeApplication } from "./pages/PartyReg";
import { NewRequest, MyRequests } from "./pages/Documents";
import { IndependentApplications } from "./pages/Independent";
import AccessDenied from "./pages/Denied";
import BrandingPage from "./pages/Branding";
import MembersPage from "./pages/Members";
import ActivityPage from "./pages/Activity";
import StaffManager from "./pages/StaffManager";
import ApprovalsPage from "./pages/Approvals";
import NotificationsPage from "./pages/Notifications";
import { useBranding } from "./branding";
import { AccessContext, RoleContext, UserContext, ROLE_KEY, readRole, type Access, type Role } from "./auth";
import { clearUser, readUser, writeUser, type User } from "./session";
import { logActivity } from "./activity";
import { ALL_PERMISSIONS, type Permission } from "./permissions";
import { effectivePermissions, useStaff } from "./staff";

export default function App() {
  const nav = useNavigate();
  const [role, setRole] = useState<Role | null>(() => readRole());
  const [user, setUser] = useState<User>(() => readUser());
  const brand = useBranding();
  const staff = useStaff();
  useEffect(() => { document.title = brand.appName; }, [brand.appName]);

  function login(r: Role, u: User) { writeUser(u); setUser(u); sessionStorage.setItem(ROLE_KEY, r); sessionStorage.removeItem("ippms_authed"); setRole(r); }
  function logout() { logActivity({ category: "Sign-in", action: "Signed out" }); sessionStorage.removeItem(ROLE_KEY); sessionStorage.removeItem("ippms_authed"); clearUser(); setRole(null); }

  // ---- what this person may do, re-evaluated whenever staff accounts change ----
  const isStaffRole = role === "operator" || role === "clerk";
  const rec = isStaffRole ? staff.find((s) => s.id === user.id) : undefined;
  const permissions: Permission[] = role === "admin" ? ALL_PERMISSIONS : rec ? effectivePermissions(rec, staff) : [];
  const access = useMemo<Access>(() => ({
    role: role ?? "member", isStaff: isStaffRole, permissions, can: (p) => permissions.includes(p),
  }), [role, isStaffRole, permissions.join(",")]);   // eslint-disable-line react-hooks/exhaustive-deps

  // A suspended or removed operator / clerk is signed out straight away, with a message on the sign-in page.
  useEffect(() => {
    if (!isStaffRole) return;
    if (!rec || rec.status !== "active") {
      sessionStorage.setItem("ippms_flash", rec ? "Your account has been suspended. Contact your administrator." : "Your account no longer exists.");
      logout();
    }
  }, [isStaffRole, rec?.status, !!rec]);   // eslint-disable-line react-hooks/exhaustive-deps

  if (!role) {
    return (
      <Routes>
        <Route path="/login" element={<Auth onLogin={login} />} />
        <Route path="/register" element={<Register />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  // NOTE: these checks only hide things in the prototype. Enforce every one of them on the server in production.
  const denied = <AccessDenied onSwitchToAdmin={() => { logout(); nav("/login?as=admin"); }} />;
  const need = (ok: boolean, el: ReactElement) => (ok ? el : denied);
  const can = access.can;
  const memberArea = role === "member" || role === "admin";   // self-service pages (operators and clerks have no member account)

  return (
    <RoleContext.Provider value={role}>
      <UserContext.Provider value={user}>
        <AccessContext.Provider value={access}>
          <Shell onLogout={logout}>
            <Routes>
              <Route path="/" element={<Home />} />

              {memberArea && (
                <>
                  <Route path="/account/status" element={<RegistrationStatus />} />
                  <Route path="/account/registration" element={<MembershipRegistration />} />
                  <Route path="/account/resignation" element={<MembershipResignation />} />
                  <Route path="/account/clearance" element={<MembershipClearance />} />

                  <Route path="/party-reg/applications" element={<MyApplications />} />
                  <Route path="/party-reg/make" element={<MakeApplication />} />

                  <Route path="/documents/new" element={<NewRequest />} />
                  <Route path="/documents/mine" element={<MyRequests />} />

                  <Route path="/independent/applications" element={<IndependentApplications />} />
                </>
              )}

              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/admin/members" element={need(can("members.view"), <MembersPage />)} />
              <Route path="/admin/bulk" element={need(can("registration.bulk"), <Bulk />)} />
              <Route path="/admin/approvals" element={need(role === "admin" || can("clerks.manage") || (role === "clerk" && can("registration.bulk")), <ApprovalsPage />)} />
              <Route path="/admin/activity" element={need(can("activity.view"), <ActivityPage />)} />
              <Route path="/admin/clerks" element={need(role === "admin" || can("clerks.manage"), <StaffManager kind="clerk" />)} />
              <Route path="/admin/operators" element={need(role === "admin", <StaffManager kind="operator" />)} />
              <Route path="/admin/branding" element={need(role === "admin", <BrandingPage />)} />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Shell>
        </AccessContext.Provider>
      </UserContext.Provider>
    </RoleContext.Provider>
  );
}
