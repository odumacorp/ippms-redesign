// DEMO ONLY. Three operators and three data clerks for testing, with their credentials shown on the sign-in screen.
// Delete this file and its uses before real use.
import { hashPw } from "./hash";
import { DEFAULT_CLERK, DEFAULT_OPERATOR, MAX_OPERATORS, type Permission } from "./permissions";
import type { StaffAccount, StaffRole } from "./staff";

export const DEMO_STAFF_PASSWORD: Record<StaffRole, string> = { operator: "Operator@1234", clerk: "Clerk@1234" };

// Each clerk is managed by the operator with the same number.
export const DEMO_STAFF = [1, 2, 3].flatMap((n) => [
  { id: `demo.operator${n}`, role: "operator" as StaffRole, name: `Demo Operator ${n}`, createdBy: "admin", phone: `+25470000001${n}` },
  { id: `demo.clerk${n}`, role: "clerk" as StaffRole, name: `Demo Clerk ${n}`, createdBy: `demo.operator${n}`, phone: `+25470000002${n}` },
]);

const KEY = "ippms_staff";
const SEEDED = "ippms_demo_staff_seeded";
const BULK_GRANTED = "ippms_demo_staff_bulk";

// Demo operators can also bulk-change members (ordinary new operators don't get this by default).
const DEMO_OPERATOR: Permission[] = [...DEFAULT_OPERATOR, "members.bulk"];

/** Gives that privilege to demo operators created before they had it. Runs once, so the admin can still take it away. */
function grantDemoBulk() {
  if (localStorage.getItem(BULK_GRANTED)) return;
  try {
    const list: StaffAccount[] = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    const next = list.map((a) => (a.role === "operator" && DEMO_STAFF.some((d) => d.id === a.id) && !a.permissions.includes("members.bulk")
      ? { ...a, permissions: [...a.permissions, "members.bulk" as Permission] } : a));
    localStorage.setItem(KEY, JSON.stringify(next));
    localStorage.setItem(BULK_GRANTED, "1");
  } catch { /* unreadable list: leave it alone */ }
}

/** Adds the demo accounts once, so one that is later removed or suspended stays that way. Respects the operator limit. */
export async function seedDemoStaff() {
  if (localStorage.getItem(SEEDED)) return grantDemoBulk();
  const added = await Promise.all(DEMO_STAFF.map(async (d): Promise<StaffAccount> => ({
    ...d, email: `${d.id}@example.com`, permissions: [...(d.role === "operator" ? DEMO_OPERATOR : DEFAULT_CLERK)],
    createdAt: new Date().toISOString(), status: "active", mustChange: false,
    hash: await hashPw(`staff:${d.id}:${DEMO_STAFF_PASSWORD[d.role]}`),     // same format as staff.ts
  })));
  let list: StaffAccount[] = [];
  try { list = JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { /* start empty */ }
  for (const a of added) {
    if (list.some((x) => x.id === a.id)) continue;
    if (a.role === "operator" && list.filter((x) => x.role === "operator").length >= MAX_OPERATORS) continue;
    if (a.role === "clerk" && !list.some((x) => x.id === a.createdBy)) a.createdBy = "admin";
    list.push(a);
  }
  localStorage.setItem(KEY, JSON.stringify(list));
  localStorage.setItem(SEEDED, "1");
  localStorage.setItem(BULK_GRANTED, "1");
}
