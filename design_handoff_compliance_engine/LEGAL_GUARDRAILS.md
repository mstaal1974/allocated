# LEGAL GUARDRAILS — read before writing any UI copy

This file restates the **non-negotiable** rules from `TASK.md`. They override the prototype and
the README on every point of legal substance.

---

## The one rule

> **Never invent, guess, paraphrase, or placeholder-fill legally-supplied content.**

That includes: contract wording, authority-to-bind rules, the Towing Consent form/identifier,
the dollar cap figures, data-retention periods, reasonable-steps boundary wording, and **any
statutory section number** shown in the UI.

For each such item ("solicitor slot"):
- **Content present** in `TASK.md` → implement it **exactly as given**. Store as data/config, not
  literals scattered through components.
- **Content absent or `TODO`** → **do not fabricate.** Instead:
  1. Build the surrounding structure (schema field, config key, UI slot) so it's ready.
  2. Insert a **hard guard** — a `MISSING_LEGAL_INPUT` sentinel + a runtime check that **disables
     or blocks** the dependent action and renders a visible
     **"Blocked: awaiting legal input — &lt;item&gt;"** state. Never a silent default, never a
     placeholder dollar value, never a guessed section number.
  3. Add it to the "Outstanding legal inputs" summary.

**Consequence (by design):** while any dispatch-gating legal input is missing, the app must be
**incapable of dispatching a tow.** A guard that fails loudly is always correct; a plausible
placeholder is always wrong.

---

## Content in the prototype that is FLAGGED — do NOT carry forward

The prototype predates the spec. Treat the following as **known-wrong / unverified** and strip or
guard them:

| In the prototype | Status per `TASK.md` | Action |
|---|---|---|
| Citation **"s.74 Tow Truck Regulation 2024"** (signage gate + signage modal) | **WRONG** | Remove now. Surface no signage citation until confirmed. |
| **"Form F5209"** / "QLD Form F5209" (approval header, capture copy, dispatch PDF path) | **UNVERIFIED** | Remove unless the Towing Consent identifier is confirmed in `TASK.md`. |
| Caps **$299.90 / $179.95 / $30.00** (dashboard operator cards) | **Solicitor slot, `TODO`** | Pull into versioned config; render no figure while `TODO` → "awaiting confirmed caps". |
| "Approval / authorise dispatch" framing | **Reframed** | This is an **operational instruction under a standing consent**, not a legal authorisation. Reword + surface the standing authorisation/consent reference. |
| `client_auth_token: "secure_token_abc123"` in the webhook | Demo literal | Replace with real secret handling. |

---

## Outstanding legal inputs (all currently `TODO` in `TASK.md`)

Every item below is unfilled. Each blocks the structure noted.

| Legal input | Blocks |
|---|---|
| **Authority to bind** (who may sign owner/occupier↔operator contract + required evidence) | `TowingAuthorisation` signatory validation; contract execution |
| **Contract template** (executable contract wording) | `TowingAuthorisation` "contract executed" precondition |
| **Towing Consent form** (official TMR instrument id + source) | Consent reference on every dispatch package; removes/justifies "F5209" |
| **Charge caps** (tow / on-site release / storage-per-day + provision + effective date) | All charge UI; on-site-release branch |
| **In-product statutory citations** (signage/fair-notice, private-property towing, on-site release, charge caps, QPS notification timing, record-keeping/retention) | Any surfaced citation; the `s.74` removal stays permanent until confirmed |
| **Data retention** (floor per record class + applicable Privacy regime) | Evidence purge timing; retention indicators |
| **Reasonable-steps sufficiency** (is the 3-item checklist enough; load/secure boundary wording; prescribed motorist wording) | `LocateOwnerRecord` branch-boundary copy (free vs on-site release) |

When you implement, **regenerate this list** from the live `MISSING_LEGAL_INPUT` guards so it stays
honest, and wire the CI check (`TASK.md` §9) to fail the build while any of these is active in a
dispatch-gating path.

---

## Compound dispatch gate (the structural enforcement of all the above)

Dispatch is the AND of **every** property-level precondition — and is blocked if **any** is unmet
*or* any dispatch-gating legal input is missing:

- [ ] Regulated area verified
- [ ] Owner/occupier ↔ operator contract executed *(needs Authority-to-bind + Contract template)*
- [ ] Towing Consent completed *(needs Towing Consent form)*
- [ ] Signage verified
- [ ] Operator accreditation valid
- [ ] Completed `LocateOwnerRecord` (reasonable steps) for this event
- [ ] **No active `MISSING_LEGAL_INPUT`**

The dispatch UI shows this checklist with the unmet conditions called out. Dispatch is impossible
until all are green — and with today's inputs, **it cannot be green.** That is the correct state.

---

*This is an engineering guardrail derived from a legal specification. It is not legal advice. The
solicitor slots are where legal sign-off actually happens.*
