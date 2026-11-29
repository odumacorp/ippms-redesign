import { KENYA_PARTIES } from "./data/kenya";
// In-memory mock "backend" so the prototype runs with no server.
// Demo credentials — shown on the sign-in screen.
export const DEMO = { username: "12345678", password: "Demo@1234" };
// Prototype-only admin account. Real role checks MUST be enforced server-side (see BUILD_PROMPT.md).
export const ADMIN_DEMO = { username: "admin", password: "Admin@1234" };

export type RowStatus = "valid" | "duplicate" | "error";
export type RegState = "pending" | "sent" | "registered" | "failed" | "expired";

let _seq = 0;
export const makeUid = () => `r${Date.now().toString(36)}${(_seq++).toString(36)}`;

export interface BulkRow {
  uid: string;
  nationalId: string;
  fullName: string;
  phone: string;
  email: string;
  party: string;
  status: RowStatus;
  note?: string;
  // per-member OTP (generated on dispatch). Never shared across members.
  otp?: string;
  entered?: string;
  // in-person attestation mode: the consent record is captured on site.
  attested?: boolean;
  signature?: string;
  reg: RegState;
}

export type RegMode = "otp" | "attest";

export function maskPhone(p: string) {
  const d = p.replace(/\D/g, "");
  if (d.length < 4) return p;
  return "+" + d.slice(0, 3) + "*******" + d.slice(-2);
}
export function maskEmail(e: string) {
  const [u, dom] = e.split("@");
  if (!dom) return e;
  const head = u.slice(0, 1);
  const tail = u.length > 1 ? u.slice(-1) : "";
  return `${head}*****${tail}@${dom}`;
}


/** Map free text (full name, any case, or the abbreviation in brackets like "ODM") to a party on the register. */
export function matchParty(raw: string): string | null {
  const t = raw.trim().toLowerCase();
  if (!t) return null;
  const exact = KENYA_PARTIES.find((p) => p.toLowerCase() === t);
  if (exact) return exact;
  const abbr = KENYA_PARTIES.find((p) => (p.match(/\(([^)]+)\)\s*$/)?.[1] ?? "").toLowerCase() === t);
  return abbr ?? null;
}
export function partyProblem(party: string): string | null {
  if (!party.trim()) return "Pick a party";
  return KENYA_PARTIES.includes(party) ? null : "Party is not on the register — pick one from the list";
}

export function parseCsv(text: string): BulkRow[] {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const seen = new Set<string>();
  const rows: BulkRow[] = [];
  for (const line of lines) {
    // skip header
    if (/national[_ ]?id/i.test(line) && /name/i.test(line)) continue;
    const parts = line.split(",").map((c) => c.trim());
    const [nationalId = "", fullName = "", phone = "", email = "", partyRaw = ""] = parts;
    const party = matchParty(partyRaw) ?? partyRaw;
    let status: RowStatus = "valid";
    let note: string | undefined;
    if (!nationalId || !fullName || (!phone && !email)) {
      status = "error";
      note = "Missing required field (id, name, and a phone or email)";
    } else if (partyProblem(party)) {
      status = "error";
      note = partyProblem(party)!;
    } else if (seen.has(nationalId)) {
      status = "duplicate";
      note = "Duplicate national ID in this batch";
    }
    seen.add(nationalId);
    rows.push({ uid: makeUid(), nationalId, fullName, phone, email, party, status, note, reg: "pending" });
  }
  return rows;
}

export function blankRow(): BulkRow {
  return { uid: makeUid(), nationalId: "", fullName: "", phone: "", email: "", party: "", status: "error", note: "Missing required field", reg: "pending" };
}

// Recompute per-row status (required fields + duplicate ids) after inline edits.
export function revalidate(rows: BulkRow[]): BulkRow[] {
  const seen = new Set<string>();
  return rows.map((r) => {
    let status: RowStatus = "valid";
    let note: string | undefined;
    if (!r.nationalId || !r.fullName || (!r.phone && !r.email)) {
      status = "error";
      note = "Missing required field (id, name, and a phone or email)";
    } else if (partyProblem(r.party)) {
      status = "error";
      note = partyProblem(r.party)!;
    } else if (seen.has(r.nationalId)) {
      status = "duplicate";
      note = "Duplicate national ID in this batch";
    }
    if (r.nationalId) seen.add(r.nationalId);
    // Preserve post-dispatch note (e.g. mismatch) when already sent/failed.
    const keepNote = r.reg === "failed" ? r.note : note;
    return { ...r, status, note: keepNote };
  });
}

// Each member gets their OWN 6-digit code. One OTP = one member's consent.
export function dispatchOtps(rows: BulkRow[]): BulkRow[] {
  return rows.map((r) =>
    r.status === "valid"
      ? { ...r, otp: String(Math.floor(100000 + Math.random() * 900000)), reg: "sent" }
      : r
  );
}

export function verifyRow(r: BulkRow): BulkRow {
  if (r.reg !== "sent") return r;
  if (!r.entered) return r;
  if (r.entered.trim() === r.otp) return { ...r, reg: "registered" };
  return { ...r, reg: "failed", note: "Code did not match this member's OTP" };
}

// In-person attestation: mark valid rows as awaiting the on-site consent record.
export function beginAttestation(rows: BulkRow[]): BulkRow[] {
  return rows.map((r) => (r.status === "valid" ? { ...r, reg: "sent" } : r));
}

// Register only members whose own attestation was recorded (consent box + signature).
export function verifyAttestation(r: BulkRow): BulkRow {
  if (r.reg !== "sent") return r;
  if (r.attested && r.signature && r.signature.trim().length >= 2) return { ...r, reg: "registered" };
  return { ...r, reg: "failed", note: "No in-person consent recorded (needs checkbox + signature)" };
}

export const SAMPLE_CSV = `national_id,full_name,phone,email,party
34550121,Amina Were,+254712000001,amina.were@example.com,Jubilee Party
34550122,Brian Otieno,+254712000002,brian.o@example.com,Jubilee Party
34550123,Cynthia Mwangi,+254712000003,,Jubilee Party
34550121,Amina Were,+254712000001,amina.were@example.com,Jubilee Party
34550124,,+254712000004,,Jubilee Party
34550125,Daniel Kiprop,+254712000005,daniel.k@example.com,Jubilee Party`;
