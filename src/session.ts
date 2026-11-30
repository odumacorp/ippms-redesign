// The signed-in person. PROTOTYPE: lives in sessionStorage; a real app gets this from the server session.
export interface User {
  id: string;           // national ID / passport number (the username)
  firstName: string;
  surname: string;
  phone: string;        // "+2547…" or ""
  email: string;        // or ""
  dob?: string;
  docType?: "National ID" | "Passport";
}

export const DEMO_USER: User = {
  id: "12345678", firstName: "JANE", surname: "DOE", phone: "+254700000000", email: "jane.doe@example.com", dob: "1990-01-15", docType: "National ID",
};
export const ADMIN_USER: User = {
  id: "admin", firstName: "System", surname: "Administrator", phone: "+254700000001", email: "sysadmin@ippms.example",
};

const KEY = "ippms_user";
export function readUser(): User {
  try { const raw = sessionStorage.getItem(KEY); if (raw) return JSON.parse(raw) as User; } catch { /* fall through */ }
  return DEMO_USER;
}
export const writeUser = (u: User) => sessionStorage.setItem(KEY, JSON.stringify(u));
export const clearUser = () => sessionStorage.removeItem(KEY);

const title = (s: string) => s.toLowerCase().replace(/(^|[\s'-])([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());
export const displayName = (u: User) => title(`${u.firstName} ${u.surname}`.trim());
export const upperName = (u: User) => `${u.firstName} ${u.surname}`.trim().toUpperCase();
export const firstNameOf = (u: User) => title(u.firstName.split(/\s+/)[0] ?? "");
export const initialsOf = (u: User) => ((u.firstName[0] ?? "") + (u.surname[0] ?? "")).toUpperCase() || "?";

export const membershipKey = (id: string) => `ippms_membership:${id}`;
