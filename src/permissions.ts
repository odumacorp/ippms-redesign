// What staff can be allowed to do. The admin grants these to operators; an operator can pass on only the
// "clerk" ones, and only those the operator holds. Enforce the same rules on the server in production.
export const PERMISSIONS = {
  "members.view":      { label: "View the Members list",   help: "See everyone in the registry.", clerk: true },
  "members.edit":      { label: "Edit member details",     help: "Change a member's name, contacts, party and location.", clerk: true },
  "members.export":    { label: "Export member data",      help: "Download member lists as CSV.", clerk: true },
  "registration.bulk": { label: "Bulk Registration",       help: "Register many members at once from a CSV or Excel file.", clerk: true },
  "members.bulk":      { label: "Bulk-change members",     help: "Change the party of, or unregister, many members at once.", clerk: false },
  "activity.view":     { label: "View the Activity log",   help: "See activity by themselves and the data clerks they manage.", clerk: false },
  "clerks.manage":     { label: "Manage data clerks",      help: "Create, edit, suspend and remove data clerk accounts.", clerk: false },
} as const;

export type Permission = keyof typeof PERMISSIONS;
export const ALL_PERMISSIONS = Object.keys(PERMISSIONS) as Permission[];
export const CLERK_PERMISSIONS = ALL_PERMISSIONS.filter((p) => PERMISSIONS[p].clerk);
export const DEFAULT_OPERATOR: Permission[] = ["members.view", "members.edit", "members.export", "registration.bulk", "clerks.manage"];
export const DEFAULT_CLERK: Permission[] = ["members.view", "members.edit"];
export const MAX_OPERATORS = 5;
