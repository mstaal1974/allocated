// =============================================================================
// Allocated — Legal configuration (the "solicitor slots")
// -----------------------------------------------------------------------------
// This file is the SINGLE SOURCE OF TRUTH for every piece of legally-supplied
// content in the product. Nothing in the UI may hard-code a dollar cap, a
// statutory section number, a form identifier, contract wording, or a retention
// period. It all lives here, and it is all either:
//
//   * a real, solicitor-provided value  -> implemented exactly as given, OR
//   * the MISSING_LEGAL_INPUT sentinel   -> a hard guard that fails loudly.
//
// A guard that fails loudly is always correct; a plausible placeholder is always
// wrong. See LEGAL_GUARDRAILS.md and TASK.md.
//
// To "go live" on any gated capability, a Queensland-admitted solicitor replaces
// the relevant MISSING_LEGAL_INPUT below with confirmed content. Until then the
// dependent action is blocked at runtime and the release gate (scripts/
// check-legal-inputs.mjs) fails the build.
// =============================================================================

/**
 * The sentinel for an unfilled legal input. Never render this; never default
 * around it; branch on it with `isMissing()`.
 */
export const MISSING_LEGAL_INPUT = '__MISSING_LEGAL_INPUT__';

/** True when a value is the missing-legal-input sentinel. */
export function isMissing(value) {
  return value === MISSING_LEGAL_INPUT;
}

// -----------------------------------------------------------------------------
// Solicitor slots.
//
// `dispatchGating: true` means: while this input is MISSING, no tow may be
// dispatched anywhere in the app, and the release gate fails the build.
// `dispatchGating: false` inputs still block their own dependent UI, but do not
// by themselves prevent a (hypothetical) dispatch.
// -----------------------------------------------------------------------------
export const LEGAL_INPUTS = {
  authority_to_bind: {
    key: 'authority_to_bind',
    name: 'Authority to bind',
    description:
      'Who may sign the owner/occupier↔operator contract, and the evidence ' +
      'required to prove that authority.',
    dispatchGating: true,
    blocks: 'TowingAuthorisation signatory validation; contract execution.',
    // Real shape when filled: { eligibleRoles: [...], requiredEvidence: [...] }
    value: MISSING_LEGAL_INPUT,
  },

  contract_template: {
    key: 'contract_template',
    name: 'Contract template',
    description: 'The executable owner/occupier↔operator contract wording.',
    dispatchGating: true,
    blocks: 'TowingAuthorisation "contract executed" precondition.',
    // Real shape when filled: { identifier, version, body }
    value: MISSING_LEGAL_INPUT,
  },

  towing_consent_form: {
    key: 'towing_consent_form',
    name: 'Towing Consent form',
    description:
      'The official TMR instrument identifier + source. NOT app-generated. ' +
      'The prototype\'s "Form F5209" is UNVERIFIED and must not be surfaced ' +
      'until confirmed here.',
    dispatchGating: true,
    blocks:
      'Consent reference on every dispatch package; justifies/removes "F5209".',
    // Real shape when filled: { identifier, source, url }
    value: MISSING_LEGAL_INPUT,
  },

  charge_caps: {
    key: 'charge_caps',
    name: 'Charge caps',
    description:
      'In-force cap figures (tow / on-site release / storage-per-day), the ' +
      'source provision, and the effective date.',
    dispatchGating: false, // gates charge UI + on-site-release branch, not the tow itself
    blocks: 'All charge UI; the on-site-release branch fee.',
    // Real shape when filled: see CHARGE_CAPS_CONFIG below.
    value: MISSING_LEGAL_INPUT,
  },

  data_retention: {
    key: 'data_retention',
    name: 'Data retention',
    description:
      'Retention floor per record class and the applicable Privacy regime.',
    dispatchGating: false,
    blocks: 'Evidence purge timing; retention indicators.',
    value: MISSING_LEGAL_INPUT,
  },

  reasonable_steps_sufficiency: {
    key: 'reasonable_steps_sufficiency',
    name: 'Reasonable-steps sufficiency',
    description:
      'Whether the 3-item checklist is sufficient; the load/secure boundary ' +
      'wording (free-release vs on-site-release); any prescribed motorist wording.',
    dispatchGating: false,
    blocks: 'LocateOwnerRecord branch-boundary copy (free vs on-site release).',
    value: MISSING_LEGAL_INPUT,
  },

  // --- Addendum B §14 (signage & equipment bundle) -------------------------
  signage_adequacy: {
    key: 'signage_adequacy',
    name: 'Signage adequacy',
    description:
      'The load-bearing legal question: what makes signage legally sufficient ' +
      'to establish the basis for removal (required content/wording, minimum ' +
      'size/visibility, placement, whether different parking bases need ' +
      'different signage), AND the solicitor-approved sign template(s) the ' +
      'bundle installs (stored as Asset.spec_ref), AND the legally-required ' +
      're-verification cadence (if any).',
    dispatchGating: true,
    blocks:
      'Legally-sufficient sign templates; the signage basis for any removal. ' +
      'The software records only that signage exists and was verified — never ' +
      'that it is legally adequate.',
    // Real shape when filled, e.g.:
    // { templates: [{ id, version, wording, min_size_mm, placement }],
    //   required_cadence_days: <n|null>, bases: {...} }
    value: MISSING_LEGAL_INPUT,
  },

  signage_marketing_claims: {
    key: 'signage_marketing_claims',
    name: 'Signage bundle marketing claims',
    description:
      'Permissible marketing claims for the signage/equipment bundle — ' +
      'specifically that it must NOT guarantee lawful towing, only reduce risk.',
    dispatchGating: false,
    blocks: 'Any surfaced marketing claim for the signage bundle.',
    value: MISSING_LEGAL_INPUT,
  },
};

// -----------------------------------------------------------------------------
// Charge caps — versioned, effective-dated config.
//
// Figures are NEVER literals in the UI. When `charge_caps` above is filled, the
// solicitor supplies the object below in place of MISSING_LEGAL_INPUT. The
// `tow`, `on_site_release`, and `storage_per_day` amounts are in AUD cents to
// avoid float drift; the UI formats them.
// -----------------------------------------------------------------------------
export const CHARGE_CAPS_CONFIG = {
  // When filled, e.g.:
  // {
  //   version: '2024.1',
  //   effective_date: '2024-09-01',
  //   source_provision: '<confirmed provision>',
  //   currency: 'AUD',
  //   caps: { tow: 29990, on_site_release: 17995, storage_per_day: 3000 },
  // }
  value: LEGAL_INPUTS.charge_caps.value,
};

// -----------------------------------------------------------------------------
// In-product statutory citations.
//
// A citation is surfaced ONLY where a confirmed provision exists here. Every key
// below is MISSING until a solicitor confirms it. The prototype's "s.74
// Tow Truck Regulation 2024" signage citation is intentionally absent and stays
// absent until `signage_fair_notice` is confirmed.
//
// Real shape when filled: { provision: 's.NN Act/Reg Year', source: '<url/ref>' }
// -----------------------------------------------------------------------------
export const CITATIONS = {
  signage_fair_notice: {
    context: 'Signage / fair notice (prototype cited "s.74" — WRONG; removed).',
    value: MISSING_LEGAL_INPUT,
  },
  private_property_towing: {
    context: 'Private-property towing requirements.',
    value: MISSING_LEGAL_INPUT,
  },
  on_site_release: {
    context: 'On-site release.',
    value: MISSING_LEGAL_INPUT,
  },
  charge_caps: {
    context: 'Charge caps.',
    value: MISSING_LEGAL_INPUT,
  },
  qps_notification_timing: {
    context: 'QPS notification timing.',
    value: MISSING_LEGAL_INPUT,
  },
  record_keeping_retention: {
    context: 'Record-keeping / retention.',
    value: MISSING_LEGAL_INPUT,
  },
};

// -----------------------------------------------------------------------------
// The dispatch webhook secret.
//
// The prototype hard-coded `client_auth_token: "secure_token_abc123"`. That is a
// demo literal and must never ship. The token is provisioned from a secret store
// at dispatch time; in this in-memory prototype it is never materialised (and
// dispatch cannot occur while legal inputs are missing). The preview payload
// renders this placeholder instead of any secret.
// -----------------------------------------------------------------------------
export const DISPATCH_TOKEN_PLACEHOLDER = '<provisioned from secret store at dispatch>';
