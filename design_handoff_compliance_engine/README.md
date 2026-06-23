# Handoff: Allocated — Strata & Commercial Parking Compliance Engine (QLD)

## ⚠️ Read this first

This package has **two layers**, and they disagree on purpose:

1. **The design reference** (`prototype/Allocated.dc.html`) — a working, high-fidelity HTML
   prototype of the product UI. Use it for *look, layout, copy, interaction, and flow*.
2. **The engineering directive** (`TASK.md`) — the spec-driven implementation task. It
   **supersedes** the prototype on every point of legal substance. Where they conflict, `TASK.md`
   wins.

The prototype was built **before** the legal-compliance specification existed. It therefore
contains content the spec now flags as **wrong or unverified** — see
[`LEGAL_GUARDRAILS.md`](./LEGAL_GUARDRAILS.md). **Do not copy that content forward.** The
prototype shows you *the shape of the screens*, not *the legal truth*.

> This is an engineering task built on a legal specification. It is **not legal advice**. The
> "solicitor slots" in `TASK.md` are where real legal sign-off happens.

---

## Overview

Allocated is a multi-tenant B2B tool for commercial property managers and tenants to identify,
log, and process unauthorised vehicles for enforcement (towing) under the **Queensland Tow Truck
Act 2023** and **Tow Truck Regulation 2024**.

Three hard product guardrails define the whole system:
- **No fines.** The system never calculates, issues, or processes monetary penalties to motorists.
- **No on-platform payments.** Tow/release/storage fees are handled off-platform at the
  accredited operator's terminals.
- **Human-in-the-loop.** No tow is ever dispatched automatically; every dispatch requires an
  authenticated human action under a valid standing authorisation.

## About the design files

The files in `prototype/` are a **design reference created in HTML** — a prototype showing
intended look and behaviour, **not production code to copy directly**. The task is to **recreate
these screens in the target codebase** (`TASK.md` names Next.js + FastAPI + PostgreSQL +
Tailwind as the intended stack) using its established patterns — while implementing the
**revised data model, state machine, and guardrails from the spec**, not the prototype's older
logic.

- `Allocated.dc.html` — the entire app. It is a single-file prototype using an in-runtime React
  layer (`support.js`) with **in-memory seeded state** (no backend, no persistence).
- `support.js` — **generated runtime. Do not edit and do not port.** It exists only so the
  prototype runs in a browser. Your real app does not need it.

To run the prototype locally: serve the `prototype/` folder over HTTP (e.g.
`npx serve prototype`) and open `Allocated.dc.html`. Opening via `file://` will not load the
runtime.

## Fidelity

**High-fidelity (hifi).** Final colours, typography, spacing, and interactions are intentional —
recreate the UI faithfully using the codebase's component library. The **legal copy and figures
are NOT final** and must come from the spec's solicitor slots, never from the prototype.

---

## Design tokens

### Colour
| Token | Hex | Usage |
|---|---|---|
| Ink / near-black | `#16181D` | Primary text, top bar, dark cards, primary CTA on light |
| Ink 2 | `#0E0F13` / `#0C0D10` | Device bezels, deepest surfaces |
| Brand / primary | `#5B4BDB` | Primary actions, active nav, accent, links |
| Brand tint | `#EEEBFB` | Brand pill backgrounds |
| Surface | `#FFFFFF` | Cards |
| App background | `#F4F5F7` | Page background |
| Subtle background | `#FAFAFB` | Table headers, inset rows |
| Border | `#E6E8EC` | Card borders |
| Border 2 | `#EEF0F2` / `#F2F3F5` | Inner dividers |
| Text muted | `#8A9099` | Secondary text |
| Text faint | `#9AA0A8` / `#A2A7AE` | Tertiary text, placeholders |
| Success | `#1E9E6A` (dot) · `#1E7A4D` (text) · `#EAF6EF` (bg) | Active / whitelisted / clear |
| Warning | `#D98A1F` (dot) · `#9A6212` (text) · `#FBF1DD`/`#FBF4E5` (bg) | Grace / expiring / pending |
| Danger | `#D84A3A` (dot) · `#B23A2B`/`#C0492F` (text) · `#FBE9E5` (bg) | Violation / expired / grace-ended |

> **Note:** The success/warning/danger colours are *status semantics* and stay. Any **dollar
> figures, statutory section numbers, and form identifiers** shown in these states are **legal
> content** and must be driven by confirmed config — see `LEGAL_GUARDRAILS.md`.

### Typography
- **UI sans:** `Hanken Grotesk` (weights 400/500/600/700/800), loaded from Google Fonts.
- **Data / mono:** `JetBrains Mono` (400/500/600/700) — used for **plate numbers, timestamps,
  coordinates, IDs, dollar figures, and code/JSON**.
- Scale in use: 28px/800 metric numbers · 21px/800 page titles · 17px/800 brand & card titles ·
  14–15px/800 section titles · 13px body · 11–12px labels · 10.5px micro-labels (uppercase,
  letter-spacing ~0.05em).

### Radius & shadow
- Radius: 6–8px (chips, inputs, small buttons) · 10–14px (cards, buttons) · 18px (modals) ·
  36–46px (device bezels) · 20px (status pills, full-round).
- Card border: `1px solid #E6E8EC`. Modal shadow: `0 40px 90px -20px rgba(0,0,0,.45)`.

### Motion
- `alc-rise`: fade+8px translateY in, 0.3–0.35s ease — applied on screen/modal mount.
- `alc-scan`: vertical scanline loop in the camera viewfinder, 1.8s ease-in-out alternate.
- `alc-spin`: 0.8s linear — OCR loading spinner.
- Conic-gradient rings for grace countdowns (degrees = remaining/total).

---

## Screens / views

The prototype is one app shell with a **surface switcher** (top tabs) across four roles/devices,
plus two overlays. Each is a candidate route/screen in the real app.

### App shell
- **Top bar** (`#16181D`, 60px): brand mark + wordmark "Allocated"; property selector
  ("Milton Business Park"); a compliance-mode chip; user identity ("Michael Staal · Property
  Manager") + avatar.
- **Surface tabs** (sticky, white): Dashboard (Manager · Desktop) · Field Capture (Officer ·
  Mobile) · Approvals (Occupier · Sign-off) · Kiosk (Visitor · Tablet). Active tab: ink label +
  2.5px brand underline.

### 1. Manager Dashboard (desktop)
- **Purpose:** property-manager command view.
- **Layout:** centered max-width 1200px; header row with an **Overview / Live Ops** segmented
  toggle; a 4-up metric card grid; a gate banner; then a 2-column body.
- **Metric cards:** Active Properties · Allocated Bays · Violations in Progress (turns danger when
  >0) · Completed Tows · 30d.
- **Overview variant:** left = **Vehicle Whitelist** data grid
  (`Plate · Holder · Tenancy · Expiry · Status`, columns `118px 84px 1fr 120px 104px`, scrollable,
  colour-coded status pills with a leading dot). Right = **Violations in Progress** list (plate,
  countdown, make/bay, action button) + a dark **Tow Operator** card.
- **Live Ops variant:** a 2-up **enforcement board** of violation cards, each with a
  conic-gradient countdown ring; side column with **Whitelist health** counts + operator card.
- **Gate banner:** the spec replaces the prototype's single banner with the **compound dispatch
  gate** (see `TASK.md` §2). In the prototype it is a single amber "signage required" → green
  "verified" toggle. **Rebuild as a per-condition checklist.**

### 2. Field Capture (mobile)
- **Purpose:** on-the-ground officer logs a vehicle.
- **Frame:** 372×760 phone bezel on a neutral stage; a right-hand "workflow" explainer column
  (5 numbered steps) + geofence note.
- **States (state machine on `cap.stage`):**
  - `viewfinder` — camera view, plate guide with animated scanline, geofence chip, shutter
    button, two demo links ("scan a registered vehicle", "low-confidence read").
  - `scanning` — spinner, "Reading plate… OCR · AU alpha-numeric model".
  - `confirm` — **low-confidence (<85%) branch.** Captured-frame placeholder, "correct the
    characters" copy, an **editable mono plate input**, a confidence meter bar, Rescan / Confirm.
    No log is created from an unverified read.
  - `clear` — whitelisted match: green check, plate, confidence, "no further action".
  - `grace` — unregistered: large conic countdown ring, plate + bay + confidence, statutory-wait
    explainer, "Fast-forward grace (demo)" while running → "Capture verification photo" once
    ended.
  - `submitted` — package compiled, "Pending approval · no tow dispatched", Scan next / Open in
    Approvals.
- **Spec delta:** add the **reasonable-steps `LocateOwnerRecord` capture** (TASK.md §5) — geo+time
  checklist, windscreen/dash photo, elapsed-to-load timer, and a **persistent "owner returned"
  control** branching free-release (during load) vs on-site-release (after load).

### 3. Approvals (desktop)
- **Purpose:** Authorised Occupier reviews and signs off.
- **Layout:** 288px queue column + package detail. Queue rows show plate, bay, Pending/Dispatched
  badge, brand left-accent when selected.
- **Package detail:** header (plate + make + status pill); **two evidence photos** (initial +
  post-grace verification, each with a timestamp chip); a **data table** (Property, Address,
  Requesting tenancy, Vehicle, Bay, normalised plate, OCR confidence) beside a **mini map** with
  boundary radius + pin + "inside boundary" readout; then the **signature canvas** (real
  pointer/touch drawing, Clear button) and a primary **authorise** button.
- **Dispatched state:** green confirmation + the outbound **webhook JSON** rendered in a dark code
  panel.
- **Spec delta (important):** rename this from "approval/authorisation" to **`pending_instruction`
  — an operational instruction under an existing standing consent**, and surface the standing
  `TowingAuthorisation` id + consent reference here (TASK.md §4). The signature authorises an
  *instruction*, not the *legal authority*.

### 4. Kiosk (tablet)
- **Purpose:** visitor self-registration at a front desk / via QR.
- **Layout:** 880px tablet bezel; left brand panel (gradient `#5B4BDB→#3A2EB0`, QR motif); right
  form.
- **Form:** plate (large mono input), mobile number, reason chips (Appointment / Loading·Delivery
  / Contractor / Visitor), submit. On submit → writes a 2-hour whitelist entry.
- **Receipt:** green check, plate, "Whitelisted", "Valid until <time>", register-another.

### Overlay A — TMR Signage Asset Library (modal)
- Opened from the dashboard gate. Two **photo upload slots** (bay-entry, perimeter) with empty
  (dashed, tap-to-attach) and filled (hatch thumbnail + check + Replace) states; a **compliance
  declaration checklist** (3 items); footer with Cancel / "Verify & enable dispatch" (enabled only
  when both photos + all checks present).
- **Spec delta:** the checklist items currently include an unverified `s.74` reference — **remove
  until confirmed** (TASK.md §8). This modal becomes one input into the compound gate, not the
  whole gate.

### Overlay B — Low-confidence confirm
See Field Capture `confirm` state above.

---

## Interactions & behaviour

- **Surface switching:** tabs swap the active screen; state persists across switches (single store).
- **Capture state machine:** `viewfinder → scanning → (confirm →) clear | grace → submitted`.
  Scanning is a simulated 1.8s delay; confidence <0.85 routes to `confirm`. A created violation is
  pushed to the shared store and appears in the dashboard + approvals queue live.
- **Grace countdown:** per-violation `graceEndsAt`; a 1s ticker re-renders; "fast-forward" sets
  `graceEndsAt` to now for demo.
- **Signature:** pointer/touch drawing on `<canvas>`; first stroke flips a `sigDrawn` flag that
  (with the gate) enables authorise; Clear wipes it.
- **Dispatch:** on authorise, the violation flips to `dispatched`, a `TOW_DISPATCH_REQUEST` JSON
  payload is generated and shown. **In the spec build this must be impossible while any
  dispatch-gating legal input is missing** (TASK.md §2 + §6).
- **Kiosk submit:** appends a whitelist row with `expiresAt = now + 2h`, shows a receipt.

### Outbound dispatch webhook (shape only — values are config/legal-gated)
```json
{
  "event_type": "TOW_DISPATCH_REQUEST",
  "timestamp": "<ISO8601>",
  "client_auth_token": "<secure token>",
  "property_details": { "name": "...", "address": "...", "latitude": 0, "longitude": 0 },
  "vehicle_details": { "plate": "<normalised>", "make_model": "...", "bay_location": "..." },
  "compliance_vault": {
    "compliance_pdf_url": "<stored consent reference>",
    "initial_log_time": "<ISO8601>",
    "authorized_by": "<signatory>"
  }
}
```

## State management

Single in-memory store (prototype keeps it in a component-state object). Key slices:
- `screen`, `dashVariant` — navigation.
- `whitelist[]` — `{ plate, holder(staff|visitor), tenant, expiresAt|null }`. Status derived vs.
  `now` (active / expiring <10m / expired / permanent).
- `violations[]` — `{ id, plate, bay, make, color, tenant, ocr, status, detectedAt, verifiedAt?,
  graceEndsAt, graceMin, dispatchedAt? }`. **The `status` field is the workflow state machine** —
  the spec expands it well beyond the prototype's `logged | pending_approval | dispatched`
  (TASK.md §4).
- `cap` — capture-flow sub-state (`stage`, scanned plate, confidence, edit buffer, current
  violation id).
- `signage` / `signageVerified` — **to be replaced by the compound gate** (TASK.md §2).
- `kiosk` — form + receipt sub-state.

> For the real build, model `TowingAuthorisation`, `ComplianceLog`, and `LocateOwnerRecord` as
> separate entities (TASK.md §3) so a Postgres backend can drop in later — but keep them cleanly
> separable, not fused into one UI blob.

## Assets

- **Fonts:** Hanken Grotesk + JetBrains Mono (Google Fonts) — swap to the codebase's equivalents
  if it has a type system.
- **Icons:** small inline stroke SVGs (shield, camera, check, alert, signature, upload, chevrons,
  QR motif). No icon library dependency — map to the codebase's icon set.
- **Images:** none. Evidence photos and the map are **CSS placeholders** — wire to real
  camera/upload + map provider in production.
- No third-party brand assets are used.

## Files in this bundle

| Path | What it is |
|---|---|
| `README.md` | This document — design reference + handoff. Self-sufficient. |
| `LEGAL_GUARDRAILS.md` | The non-negotiables: no-fabrication rule, content flagged wrong/unverified, outstanding legal inputs. **Read before writing UI copy.** |
| `TASK.md` | The engineering directive (spec §2–§9, solicitor slots, CI requirements). Source of truth for behaviour. |
| `prototype/Allocated.dc.html` | The HTML design reference (look/flow). |
| `prototype/support.js` | Generated runtime — needed only to run the prototype. **Do not port or edit.** |

## Implementation order (from TASK.md)

1. Read the spec `.docx` (named in `TASK.md` — **request it if absent**) and produce a gap map.
2. Data model (§3) — `TowingAuthorisation`, reworked `ComplianceLog`, `LocateOwnerRecord`.
3. Compound dispatch gate (§2).
4. Full state machine (§4) incl. both release branches + `qps_notified`.
5. Reasonable-steps capture (§5).
6. Charges guardrails (§6) — versioned, effective-dated, branch-gated config.
7. QPS notification (§7 / §4).
8. In-product citations (§8) — **remove `s.74` and `Form F5209` now**; surface none unconfirmed.
9. CI/lint/test guards (§9) so the build fails while any `MISSING_LEGAL_INPUT` is active in a
   dispatch path or a raw cap/section number is hard-coded in the UI.

Stop and show a diff summary after each step (per `TASK.md`).
