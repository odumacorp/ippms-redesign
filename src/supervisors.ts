import { notify, type AppNotification, type NoteDetail, type NoteChange } from "./notifications";
import { findStaff } from "./staff";
import { displayName, readUser } from "./session";

/** Tell the people above the signed-in staff member what they did: a data clerk's supervisors are their operator and the
 *  administrator; an operator's supervisor is the administrator. The administrator's own actions notify nobody. */
export function notifySupervisors(title: string, body: (who: string) => string, opts: { link?: string; linkLabel?: string; kind?: AppNotification["kind"]; details?: NoteDetail[]; changes?: NoteChange[] } = {}) {
  const role = sessionStorage.getItem("ippms_role");
  if (role !== "clerk" && role !== "operator") return;
  const me = readUser();
  const boss = role === "clerk" ? findStaff(me.id)?.createdBy ?? "admin" : "admin";
  const targets = [...new Set([boss, "admin"])].filter((t) => t !== me.id);
  const who = `${displayName(me)} (${role === "clerk" ? "data clerk" : "operator"})`;
  notify(targets, { title, body: body(who), link: opts.link ?? "/admin/members", linkLabel: opts.linkLabel ?? "Open Members", kind: opts.kind ?? "info", details: opts.details, changes: opts.changes, by: who });
}
