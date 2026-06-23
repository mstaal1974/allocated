# Claude Code task — Allocated Compliance Engine: implement the Legal-Compliance Spec

## Context

You are evolving an existing prototype **in place**. The repo currently contains a
single-file HTML/JS prototype of "Allocated", a Queensland strata/commercial parking
compliance tool:

- `Allocated.dc.html` — the app (React-via-runtime, in-memory state, seeded demo data)
- `support.js` — a generated runtime library (DO NOT edit; it is built from `dc-runtime/`)
- `screenshots/` — reference UI

There is a companion specification document, **"Allocated — Compliance Engine
Legal-Compliance Specification" (`Allocated_Compliance_Spec.docx`)**. It is the source of
truth for this task. **Read it first, in full**, before writing any code. If it is present
in the repo, read it; if not, ask me for it and stop.

The system implements private-property towing workflows under the **Queensland Tow Truck
Act 2023** and **Tow Truck Regulation 2024**. The legal correctness of the workflow is the
whole point — read the spec's framing carefully, especially the core reframe in §1.

## Your single overarching goal

Bring the prototype into line with the spec: the revised **data model** (§3), the expanded
**workflow state machine** (§4), the **reasonable-steps capture** flow (§5), the **charges
guardrails** (§6), and the **in-product citation** rule (§7). Implement everything for real
in the prototype's own architecture — keep it a working, runnable evolution of the existing
app, not a rewrite onto a new stack.

---

## CRITICAL: how to handle legally-supplied content ("solicitor slots")

The spec marks certain content as requiring a Queensland-admitted solicitor (the amber
"solicitor slots"). **You must never invent, guess, paraphrase, or placeholder-fill this
content with plausible-looking legal text, figures, or citations.** That includes contract
wording, authority-to-bind rules, the Towing Consent form/identifier, the dollar cap
figures, and any statutory section numbers shown in the UI.

I will paste the solicitor-provided content into the block below. Treat each item as a
**named input**:

- **If the content for an item is present below** → implement it for real, exactly as given.
  Do not edit legal wording or figures. Store them as data/config, not hard-coded literals
  scattered through the UI.
- **If the content for an item is absent or marked `TODO`** → do NOT fabricate it. Instead:
  1. Build the surrounding structure (schema fields, config keys, UI slots) so it's ready.
  2. Insert a **hard guard** that makes the dependent action fail loudly — e.g. a
     `MISSING_LEGAL_INPUT` constant and a runtime check that disables/blocks dispatch and
     renders a visible "Blocked: awaiting legal input — <item name>" state. Never a silent
     default, never a placeholder dollar value, never a guessed section number.
  3. Add it to the "Outstanding legal inputs" summary you output at the end.

This means the app must be **incapable of dispatching a tow** while any dispatch-gating
legal input is missing. That is by design (spec §2 compound gate).

### >>> PASTE SOLICITOR-PROVIDED CONTENT HERE <<<

```
AUTHORITY TO BIND (who may sign the owner/occupier↔operator contract; required evidence):
  [ TODO — paste solicitor content, or leave TODO ]

CONTRACT TEMPLATE (the executable owner/occupier↔operator contract wording):
  [ TODO — paste, or leave TODO ]

TOWING CONSENT FORM (official TMR instrument identifier + source; NOT app-generated):
  [ TODO — paste, or leave TODO. Note: prototype's "Form F5209" is UNVERIFIED — remove unless confirmed here. ]

CHARGE CAPS (in-force figures + source provision + effective date):
  tow:            [ TODO ]
  on_site_release:[ TODO ]
  storage_per_day:[ TODO ]

IN-PRODUCT STATUTORY CITATIONS (confirmed provision for each surfaced reference):
  signage / fair notice: [ TODO — prototype currently cites "s.74", which is WRONG; do not surface any citation until confirmed here ]
  private property towing requirements: [ TODO ]
  on-site release: [ TODO ]
  charges caps: [ TODO ]
  QPS notification timing: [ TODO ]
  record-keeping / retention: [ TODO ]

DATA RETENTION (floor per record class; applicable Privacy regime):
  [ TODO ]

REASONABLE-STEPS SUFFICIENCY (is the 3-item checklist enough; load/secure boundary wording; prescribed motorist wording if any):
  [ TODO ]
```

---

## Implementation work (from the spec)

Work through these in order. After each numbered item, stop and show me a concise diff
summary before continuing — do not run the whole thing end-to-end silently.

### 1. Read & map
- Read the spec `.docx` fully. Read `Allocated.dc.html` and understand the current state
  shape, the workflow, and where seeded data lives.
- Produce a short **gap map**: for each spec section (§2–§7), what exists today vs. what's
  required. Confirm the map with me before editing.

### 2. Data model (spec §3)
- Introduce the **`TowingAuthorisation`** entity (§3.2) — one active record per property,
  holding the standing contract + Towing Consent references, signatory identity + authority
  evidence, validity window, and status enum. This is the key new entity; downstream
  records reference it.
- Update **`ComplianceLog`** (§3.3): add `towing_authorisation_id`; remove the per-event
  `towing_consent_pdf_url` (replace with a stored reference/copy of the standing consent);
  add `locate_owner_record_id`; replace `dispatch_status` with the expanded state (§4).
- Add **`LocateOwnerRecord`** (§5.1).
- Keep the in-memory/seed architecture of the prototype, but structure these as clear,
  separable models so a real backend can replace the store later.

### 3. Compound dispatch gate (spec §2)
- Replace the single "signage verified" gate with a compound gate that ANDs every
  property-level precondition: regulated-area verified, contract executed, consent
  completed, signage verified, operator accreditation valid — AND no missing legal input.
- The dispatch UI shows a per-condition checklist of what's unmet. Dispatch is impossible
  until all green.

### 4. State machine (spec §4)
- Implement the full state set, including the two terminal release branches
  (`owner_returned_free_release` with **no charge**, and `owner_returned_onsite_release`),
  `locating_owner`, `located_steps_complete`, `dispatched`, and `qps_notified`.
- Rename the old "approval" step to `pending_instruction` and reword the UI so it reads as
  an **operational instruction under an existing standing consent**, NOT a legal
  authorisation. Surface the standing authorisation id + consent reference at that step.

### 5. Reasonable-steps capture (spec §5)
- Add the driver-side `LocateOwnerRecord` capture flow: geo+timestamped checklist mirroring
  the three TMR-recognised steps, windscreen/dash photo, elapsed-to-load timer, and a
  **persistent "owner returned" control** that branches to free-release (during load) vs
  on-site-release (after load).
- This step is a hard precondition to `dispatched`: no `located_steps_complete` →
  no dispatch.
- If REASONABLE-STEPS SUFFICIENCY is still `TODO`, build the 3-item version but mark the
  branch-boundary copy as awaiting legal confirmation (guard, not guess).

### 6. Charges guardrails (spec §6)
- Move all cap figures into **versioned config** with an effective-date — never hard-coded
  literals in the UI. Seed from the pasted CHARGE CAPS; if `TODO`, guard (no dollar value
  renders; charge-dependent UI shows "awaiting confirmed caps").
- Enforce: on-site release fee can only attach in the `after_load` branch; call-out /
  locate / access / incidental line items can never appear; property owner can't be charged
  in addition to the vehicle owner.

### 7. QPS notification (spec §4 `qps_notified`)
- Add capture of proof-of-QPS-notification as a tracked, post-dispatch step, with its
  timing field. Model it even though the legal duty sits with the operator.

### 8. In-product citations (spec §7)
- **Remove the existing `s.74` signage citation** and any other unconfirmed statutory
  reference from the UI now.
- Only render a statutory citation where the pasted IN-PRODUCT STATUTORY CITATIONS block
  confirms it. Everything else: no citation surfaced.

### 9. Workflows / automation
- Add or update repo workflows to keep this honest:
  - A **CI check** (GitHub Actions if `.github/` exists, else a runnable `npm`/`bun` script)
    that **fails the build** if any `MISSING_LEGAL_INPUT` guard is still active in a
    dispatch-gating path — so the app can't be shipped "live" with unfilled legal slots.
  - A lightweight **lint/grep guard** that fails if a hard-coded dollar cap or a raw
    statutory section number appears in UI source outside the approved config.
  - If a test runner exists or is trivial to add, add **state-machine tests**: the two
    release branches charge correctly (free vs on-site), dispatch is blocked without a
    completed `LocateOwnerRecord`, and dispatch is blocked while any legal input is missing.
  - Keep `support.js` out of all of this — it's generated.
- If you add workflows, keep them minimal and document how to run them in the README.

---

## Guardrails for you, Claude Code

- **Do not edit `support.js`** (generated). If runtime behaviour needs changing, tell me;
  don't hand-edit the build output.
- **Do not invent legal content.** Re-read the "solicitor slots" section above. A guard that
  fails loudly is always correct; a plausible placeholder is always wrong.
- Keep the app **runnable at every checkpoint**. This is an evolution of a working
  prototype, not a migration.
- Prefer small, reviewable diffs. Stop after each numbered item with a summary.
- Match the existing code style and the prototype's architecture. Don't introduce a backend,
  database, or framework unless I ask — structure the models cleanly so one can be added
  later, but keep the current in-memory/seed approach for now.
- Update the README with: what changed, how to run it, how to run the new workflows, and the
  current list of outstanding legal inputs.

## Final output

End with:
1. A **diff summary** per spec section.
2. An **"Outstanding legal inputs"** list — every solicitor slot still on `TODO`, and
   exactly what's blocked because of it.
3. Confirmation that the app cannot dispatch while any dispatch-gating legal input is
   missing, and how that's enforced (runtime guard + CI check).

This is an engineering task built on a legal specification; it is not legal advice, and the
solicitor slots are the points where the legal sign-off actually happens.
