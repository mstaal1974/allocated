# Allocated — Strata & Commercial Parking Compliance Engine (QLD)

A multi-tenant B2B tool for commercial property managers to identify, log, and
process unauthorised vehicles for enforcement (towing) under the **Queensland Tow
Truck Act 2023** and **Tow Truck Regulation 2024**.

This repository is a **spec-driven evolution of the original HTML prototype**. It
keeps the prototype's in-memory / seeded architecture (no backend, no database)
but implements the legal-compliance specification: the revised **data model**, the
expanded **workflow state machine**, the **reasonable-steps capture** flow, the
**charges guardrails**, the **compound dispatch gate**, and the **in-product
citation** rule.

> This is an engineering artefact built on a legal specification. **It is not
> legal advice.** The "solicitor slots" in
> [`design_handoff_compliance_engine/TASK.md`](./design_handoff_compliance_engine/TASK.md)
> are where real legal sign-off happens. See
> [`LEGAL_GUARDRAILS.md`](./design_handoff_compliance_engine/LEGAL_GUARDRAILS.md).

Three hard product guardrails define the whole system:

- **No fines.** The system never calculates, issues, or processes monetary
  penalties to motorists.
- **No on-platform payments.** Tow / release / storage fees are handled
  off-platform at the accredited operator's terminals.
- **Human-in-the-loop.** No tow is ever dispatched automatically; every dispatch
  requires an authenticated human action under a valid standing authorisation —
  and is **impossible** while any dispatch-gating legal input is missing.

---

## The one rule (why this build looks "blocked")

**Legally-supplied content is never invented, guessed, paraphrased, or
placeholder-filled.** Every dollar cap, statutory section number, form identifier,
contract wording, retention period, and authority rule lives in
[`src/legal/config.js`](./src/legal/config.js) as either a real, solicitor-provided
value **or** the `MISSING_LEGAL_INPUT` sentinel.

All such inputs currently ship as `MISSING_LEGAL_INPUT` (TODO). As a direct,
**designed** consequence:

- The compound dispatch gate **cannot turn green** → no tow can be dispatched.
- No dollar figure renders anywhere → charge UI shows *"awaiting confirmed caps"*.
- No statutory citation is surfaced (the prototype's `s.74` and `Form F5209` are
  gone and stay gone until confirmed).
- The **release gate** (`npm run check:legal`) **fails the build** — by design —
  so the app can never be shipped "live" with an unfilled dispatch-gating slot.

A guard that fails loudly is always correct; a plausible placeholder is always
wrong.

---

## Run it

No build step, no CDN, no `npm install` required. React + htm are vendored under
[`vendor/`](./vendor); the app's logic is plain ES modules.

```bash
npm start          # serves the folder over HTTP on :5173 (uses npx serve)
# then open http://localhost:5173/
```

(Any static server works — e.g. `python3 -m http.server 5173`. Opening
`index.html` over `file://` will not load the ES modules.)

### Verify the engine

```bash
npm test           # Node's built-in test runner — state machine, charges, gate, guards
npm run lint:legal # fails if a hard-coded $ cap / section number appears in UI source
npm run check:legal# RELEASE GATE — fails while any dispatch-gating legal input is TODO
npm run verify     # lint:legal + test (the "must be green" set)
npm run release-gate # verify + check:legal (the "can we ship live?" set — currently red by design)
```

`npm test`, `npm run lint:legal` → **green** (they prove the engine and guards are
correct). `npm run check:legal` → **red by design** until a solicitor fills the
slots.

---

## What changed (diff summary per spec section)

| Spec | Change | Where |
|---|---|---|
| **§2 Compound gate** | Replaced the single "signage verified" toggle with a per-condition checklist that ANDs regulated-area, contract-executed, consent-completed, signage-verified, operator-accreditation, completed reasonable-steps record, **and** no missing legal input. Dispatch is impossible until all green. | `src/domain/gate.js`, `GateChecklist` in `src/ui/app.js` |
| **§3 Data model** | Introduced `TowingAuthorisation` (one per property; standing contract + consent refs, signatory + authority evidence, validity window, status). Reworked `ComplianceLog`: added `towing_authorisation_id`, `locate_owner_record_id`, a stored `consent_reference` (replacing the per-event `towing_consent_pdf_url`), and the expanded `status`. Added `LocateOwnerRecord` and `QpsNotification`. | `src/domain/models.js` |
| **§4 State machine** | Full state set incl. `pending_instruction`, `locating_owner`, `located_steps_complete`, both terminal release branches (`owner_returned_free_release` / `owner_returned_onsite_release`), `dispatched`, `qps_notified`. Illegal transitions throw. | `src/domain/states.js` |
| **§5 Reasonable steps** | Driver-side `LocateOwnerRecord` capture: geo + time-stamped 3-step checklist, windscreen/dash photo, elapsed-to-load timer + load/secure boundary, and a persistent "owner returned" control that branches free-release (before load) vs on-site-release (after load). Hard precondition to `dispatched`. | `src/store.js`, `LocatePanel` in `src/ui/app.js` |
| **§6 Charges** | All caps moved into versioned, effective-dated config. On-site-release fee can attach **only** in the `after_load` branch (enforced; throws otherwise); call-out/locate/access/incidental line items can never appear; only the vehicle owner is ever a payer; free release carries no charge. No figure renders while caps are TODO. | `src/domain/charges.js` |
| **§4 QPS** | `QpsNotification` modelled as a tracked, post-dispatch step (`dispatched → qps_notified`) with timing/method/reference, even though the legal duty sits with the operator. | `src/domain/models.js`, `DispatchResult` in `src/ui/app.js` |
| **§7/§8 Citations** | Removed the `s.74` signage citation and `Form F5209` everywhere. A statutory citation renders **only** where confirmed in config; all are TODO, so none render. The webhook's demo `client_auth_token` literal is replaced with a secret-store placeholder. | `src/legal/config.js`, `Citation` in `src/ui/app.js` |
| **§9 Automation** | `check-legal-inputs.mjs` (release gate) fails while a dispatch-gating slot is TODO; `lint-legal-literals.mjs` fails on hard-coded caps/section numbers in UI source; `node --test` covers the state machine, charge branches, gate blocking, and guards. Wired into GitHub Actions. | `scripts/`, `tests/`, `.github/workflows/ci.yml` |
| **§14 Signage & equipment bundle** *(Addendum B)* | Added the `Asset` register (signs / ANPR cameras / boom gates / bollards / lights) and `SignageAudit` records. Replaced the boolean `signage_verified` with a **derived, factual** state: green only with a current passing audit that is not overdue and has no damaged/missing signs — otherwise the signage gate goes amber and blocks dispatch (reusing the compound-gate hard-block). Audit cadence is per-property config, not hard-coded. The audit records a factual finding (`all_present_legible`), never legal adequacy; legal adequacy is a new dispatch-gating solicitor slot surfaced through the existing no-missing-legal-input condition. | `src/domain/models.js`, `src/domain/signage.js`, `src/domain/gate.js`, `SignagePanel` in `src/ui/app.js` |

### Architecture

```
index.html              entry — vendored React/htm via import map, mounts the app
vendor/                  React + ReactDOM (UMD) + htm (ESM) + thin ESM bridges
src/
  legal/config.js        ← SINGLE SOURCE OF TRUTH for all legal content + sentinel
  legal/guards.js        outstanding-inputs, citation(), blockedState()
  domain/states.js       workflow state machine (§4)
  domain/models.js       entity factories (§3 + §14 Asset / SignageAudit)
  domain/gate.js         compound dispatch gate (§2)
  domain/charges.js      charges guardrails (§6)
  domain/signage.js      derived signage status (§14.3)
  data/seed.js           seeded demo lot (Milton Business Park)
  store.js               framework-agnostic in-memory store + all workflow actions
  ui/app.js              React UI (the four surfaces + overlays)
scripts/                 release gate + legal-literal lint
tests/                   node:test suites
design_handoff_compliance_engine/   original spec, guardrails, and HTML prototype
```

The pure-logic modules under `src/legal`, `src/domain`, `src/store.js`, and
`src/data` import **no UI framework** — the Node test suite drives the exact same
modules the browser does. One source of truth, swappable for a real backend later.

---

## Outstanding legal inputs

Regenerated from the live `MISSING_LEGAL_INPUT` guards. Run
`npm run check:legal` for the current machine-readable list.

| Legal input | Dispatch-gating? | Blocks |
|---|---|---|
| **Authority to bind** | ✅ yes | `TowingAuthorisation` signatory validation; contract execution |
| **Contract template** | ✅ yes | `TowingAuthorisation` "contract executed" precondition |
| **Towing Consent form** | ✅ yes | Consent reference on every dispatch package; removes/justifies "F5209" |
| **Signage adequacy** *(Addendum B)* | ✅ yes | Legally-sufficient sign templates; the signage basis for any removal (the software records only that signage exists/was verified — never that it is legally adequate) |
| **Charge caps** | no | All charge UI; the on-site-release branch fee |
| **Signage bundle marketing claims** *(Addendum B)* | no | Any surfaced marketing claim for the signage bundle (must not guarantee lawful towing) |
| **In-product statutory citations** | no | Any surfaced citation; the `s.74` removal stays permanent until confirmed |
| **Data retention** | no | Evidence purge timing; retention indicators |
| **Reasonable-steps sufficiency** | no | `LocateOwnerRecord` branch-boundary copy (free vs on-site release) |

**To unblock:** a Queensland-admitted solicitor replaces the relevant
`MISSING_LEGAL_INPUT` in `src/legal/config.js` with confirmed content (e.g. the
`CHARGE_CAPS_CONFIG.value` object, or a `CITATIONS.<key>.value`). Nothing else in
the UI needs editing — every component reads from config through the guards.

### How dispatch-blocking is enforced

1. **Runtime** — `evaluateDispatchGate()` includes a `no_missing_legal_input`
   condition fed by `dispatchGatingMissing()`; `store.dispatch()` refuses unless
   the gate is fully green. The two contract/consent preconditions are themselves
   blocked because their authorisation references are `MISSING_LEGAL_INPUT`.
2. **CI** — `npm run check:legal` exits non-zero while any dispatch-gating input
   is TODO, and the `release-gate` job in CI fails the build accordingly.

With today's inputs the gate cannot be green and the release gate fails. **That is
the correct state.**
