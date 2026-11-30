# IPPMS Redesign — Build Prompt

Paste the prompt below into your AI coding tool (Claude Code, Cursor, etc.) to scaffold the
project. It describes a redesign of an internal party-membership management portal, keeping the
existing feature set and layout, and adding a **bulk member registration** flow with supervised
OTP verification.

> **Branding note:** Ship with placeholder branding (`<ORG_NAME>` / a generic shield logo). Swap in
> your organisation's real name and assets only in your own private deployment — don't commit a copy
> of another entity's official seal to a public repo.

---

## PROMPT

Build a web app called **IPPMS** — a member-management portal for an organisation that registers
members into groups ("parties"). Match the look and layout described below. Treat this as an internal
admin + member system.

### Stack
- **Frontend:** React + TypeScript + Vite, React Router, Tailwind CSS.
- **Backend:** Node + Express + TypeScript (or Django if preferred — keep it swappable). Postgres
  via Prisma; SQLite acceptable for local dev.
- **Auth:** session or JWT, password hashing (argon2/bcrypt), MFA via OTP (SMS + email), optional
  external SSO button ("Continue with eCitizen" — stub the OAuth handshake).
- Bot protection on the login form (Cloudflare Turnstile or hCaptcha; make the provider a config).

### Design language
- Centered auth cards on a white page; a thin **navy** progress/stepper bar at the top of the card.
- Primary color deep navy (`#1e2a5a`-ish), white surfaces, subtle borders, rounded inputs.
- Authenticated layout: fixed **left navy sidebar** + top bar with logo and a user menu; content
  area with stacked info cards; footer showing `© <YEAR> IPPMS <version>` and a "Developed by" line.
- Logo placeholder: a simple shield/seal SVG labelled `<ORG_NAME>`.

### Screens / features (keep parity with the current system)

**1. Sign In**
- Fields: Username (required), Password (required, show/hide toggle).
- Bot-protection widget, primary "Sign In" button.
- "Forgot your password?" link, an "OR" divider, "Continue with eCitizen" button, and
  "Don't have an account? Create account".

**2. MFA — Choose Verification Method**
- After valid credentials, step to "Choose Verification Method".
- Radio cards: **SMS** (masked phone) and **Email** (masked address). "Send OTP" + "Back".
- Next step: enter the 6-digit OTP, with resend + expiry countdown. Verify server-side.

**3. Authenticated Home**
- Sidebar items: **Dashboard, My Account, New Party Reg, Party Documents, Independent**
  (and an **Admin** section — see bulk registration).
- Home content cards: "Membership Status", "Membership Registration", "Membership Resignation",
  each a heading + descriptive paragraph.

**4. Account / Membership**
- My Account profile, membership status lookup, join a party (registration), resign from a party.

### Roles and access control
- Two roles: **member** (default) and **admin**. Admins sign in through a separate **"Sign in as administrator"**
  path on the login page, with their own credentials and mandatory MFA.
- **Bulk Registration (and any other admin tools) must be admin-only.** Hide the menu item for members and
  show an "Access restricted" page if a member opens the URL directly.
- **Enforce the role on the server** (every admin API route checks the authenticated user's role from the session/JWT).
  A client-side guard is only a UX convenience and is not security.
- Never ship default/demo credentials; log every admin sign-in and admin action to the audit trail.

### Operators and data clerks (staff hierarchy)
- Three staff levels below the public: **system administrator** → up to **5 operators** → **unlimited data clerks**.
- The administrator creates operators (hard limit of 5, enforced on the server) and decides each operator's **privileges**
  (view members, edit members, export, bulk registration, bulk-change, view activity, manage data clerks).
- Operators create and manage data clerks (suspend, reset password, edit privileges, remove) and can grant a clerk only
  the clerk-level privileges they hold themselves — a clerk can never hold more than the operator who manages them.
  Removing an operator moves their clerks to another operator or suspends them.
- Staff sign in through a **"Sign in as"** chooser (Member / Operator / Data clerk / Administrator). Accounts are issued
  with a one-time temporary password shown once; the person must choose their own at first sign-in. MFA is required.
- A suspended or removed account loses access immediately. Operators see only their own and their clerks' activity.
- Check every privilege on the server for every request; never rely on hidden menu items.

### Activity log (admin)
- Admin-only **Activity log** showing who did what and when, for: sign-ins (success and failure), sign-outs, account
  creation, password resets, membership registration and resignation, admin edits and bulk changes, bulk uploads,
  branding changes, applications and document requests, and blocked attempts to reach admin pages.
- Each entry: time, actor (name, ID, role), category, action, detail, outcome, event ID. Filter by category, outcome
  and date range, free-text search, sort by time, page through results, export to CSV.
- **Append-only and server-side:** entries can be read and exported but never edited or deleted, including by admins.
  Record IP address and device for each event, never record passwords or one-time codes, and apply a retention policy.

### Admin: Members list and bulk modify
- Admin-only **Members** page listing every person — registered with a party or not — with: name, national ID,
  party, status, county, source (self sign-up / member registration / bulk upload / admin), last updated.
- Search (name, ID, party, county), filter by status and by party, click-to-sort on every column (people with no
  party always sort last), quick party chips with counts, pagination, and CSV export (guard against spreadsheet
  formula injection).
- **Bulk modify:** select rows (selection clears whenever filters change, so hidden rows are never touched), then
  change party or unregister. Show a confirmation that counts exactly who changes, apply it as one transaction,
  offer **Undo**, and write an immutable audit entry (who, what, how many, when). Authorise server-side.

### NEW FEATURE — Bulk Member Registration (admin)

Goal: an admin onboards many members at once instead of one-by-one, **without losing per-member
verification**. Design it so every member still has a genuine OTP behind their registration.

Flow:
1. **Create a bulk batch.** Admin opens *Admin → Bulk Registration*, names the batch, and uploads a
   CSV (or pastes rows): `national_id, full_name, phone, email, party`. Validate and show a preview
   table with per-row status (valid / duplicate / error).
2. **Dispatch OTPs to the group.** On "Send OTPs", the system generates a **distinct OTP per member**
   and sends each to that member's own phone/email. It also produces a **coordinator approval sheet**
   for the batch — a single view/printout listing each member with a field for their code — so one
   group coordinator can collect every member's code in one sitting ("sent to the bulk group for
   approval at once").
3. **Batch verify + register.** Admin returns to the batch and enters the collected codes against
   each row (one input per member, or paste a `national_id,otp` list). The server verifies each OTP
   independently; rows with a correct, unexpired code are registered, the rest are flagged. Show a
   result summary (registered / failed / expired) and let the admin re-send OTPs for failed rows.
4. **Audit.** Record who dispatched, who verified, timestamps, and per-row outcome. Rate-limit OTP
   dispatch and verification. OTPs are single-use, short-lived (e.g. 10 min), stored hashed.

Design constraints to honour:
- One OTP = one member's consent. Never register a row whose own code wasn't entered and verified.
- Mask contact details in all shared/printed views; show full details only to the acting admin.
- Keep an immutable audit log of every dispatch and verification.

### Project setup
- Sensible folder structure, `.env.example`, README with run instructions, seed script with a demo
  admin + a few members, and basic tests for the OTP + bulk-verify logic.
- Initialise git with a clean first commit.
