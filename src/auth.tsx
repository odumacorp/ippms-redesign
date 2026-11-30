import { createContext, useContext } from "react";
import { DEMO_USER, type User } from "./session";
import type { Permission } from "./permissions";

export type Role = "member" | "admin" | "operator" | "clerk";
export const ROLE_KEY = "ippms_role";

/** Reads the saved session role. A pre-roles session (ippms_authed) counts as a normal member. */
export function readRole(): Role | null {
  const r = sessionStorage.getItem(ROLE_KEY);
  if (r === "member" || r === "admin" || r === "operator" || r === "clerk") return r;
  return sessionStorage.getItem("ippms_authed") === "1" ? "member" : null;
}

export const RoleContext = createContext<Role>("member");
export const useRole = () => useContext(RoleContext);

export const UserContext = createContext<User>(DEMO_USER);
export const useUser = () => useContext(UserContext);

/** What the signed-in person may do right now (re-evaluated whenever staff accounts change). */
export interface Access { role: Role; isStaff: boolean; permissions: Permission[]; can: (p: Permission) => boolean }
export const AccessContext = createContext<Access>({ role: "member", isStaff: false, permissions: [], can: () => false });
export const useAccess = () => useContext(AccessContext);
