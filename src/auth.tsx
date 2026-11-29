import { createContext, useContext } from "react";

export type Role = "member" | "admin";
export const ROLE_KEY = "ippms_role";

/** Reads the saved session role. A pre-roles session (ippms_authed) counts as a normal member. */
export function readRole(): Role | null {
  const r = sessionStorage.getItem(ROLE_KEY);
  if (r === "member" || r === "admin") return r;
  return sessionStorage.getItem("ippms_authed") === "1" ? "member" : null;
}

export const RoleContext = createContext<Role>("member");
export const useRole = () => useContext(RoleContext);
