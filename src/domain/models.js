// =============================================================================
// Allocated — Domain models (spec §3)
// -----------------------------------------------------------------------------
// Plain factory functions. No framework, no persistence — but structured as
// clean, separable entities so a real (e.g. Postgres) backend can replace the
// in-memory store later without reshaping the domain.
//
// Entities:
//   * TowingAuthorisation (§3.2) — one active record per property.
//   * ComplianceLog       (§3.3) — reworked from the prototype's "violation".
//   * LocateOwnerRecord   (§5.1) — reasonable-steps capture.
//   * QpsNotification     (§4 qps_notified)
// =============================================================================

import { MISSING_LEGAL_INPUT, isMissing } from '../legal/config.js';
import { STATES } from './states.js';

let _seq = 0;
const uid = (prefix) => `${prefix}_${Date.now().toString(36)}_${(_seq++).toString(36)}`;

// -----------------------------------------------------------------------------
// TowingAuthorisation (§3.2)
// -----------------------------------------------------------------------------
export const AUTHORISATION_STATUS = Object.freeze({
  BLOCKED_MISSING_LEGAL_INPUT: 'blocked_missing_legal_input',
  ACTIVE: 'active',
  SUSPENDED: 'suspended',
  EXPIRED: 'expired',
});

/**
 * @param {object} init
 * @param {string} init.property_id
 * @param {{name:string, role:string}} [init.signatory_identity]
 */
export function createTowingAuthorisation(init) {
  return {
    id: init.id || uid('auth'),
    property_id: init.property_id,

    // References to the standing contract + Towing Consent. These are
    // MISSING_LEGAL_INPUT until the solicitor supplies the contract template and
    // the official Towing Consent form. The gate reads these.
    standing_contract_ref: init.standing_contract_ref ?? MISSING_LEGAL_INPUT,
    towing_consent_ref: init.towing_consent_ref ?? MISSING_LEGAL_INPUT,

    // Signatory identity + the evidence that proves their authority to bind.
    signatory_identity: init.signatory_identity || null,
    authority_evidence: init.authority_evidence ?? MISSING_LEGAL_INPUT,

    // Derived booleans the gate consumes. They cannot be true while their
    // underlying legal inputs are missing (enforced by authorisationStatus()).
    contract_executed: init.contract_executed ?? false,
    consent_completed: init.consent_completed ?? false,
    operator_accreditation_valid: init.operator_accreditation_valid ?? false,

    valid_from: init.valid_from ?? null,
    valid_to: init.valid_to ?? null,

    status: init.status || AUTHORISATION_STATUS.BLOCKED_MISSING_LEGAL_INPUT,
  };
}

/**
 * Derive the authorisation's effective status. An authorisation can never be
 * ACTIVE while any of its required legal references is missing.
 */
export function authorisationStatus(auth, now = Date.now()) {
  if (
    isMissing(auth.standing_contract_ref) ||
    isMissing(auth.towing_consent_ref) ||
    isMissing(auth.authority_evidence) ||
    !auth.contract_executed ||
    !auth.consent_completed
  ) {
    return AUTHORISATION_STATUS.BLOCKED_MISSING_LEGAL_INPUT;
  }
  if (auth.valid_to && auth.valid_to < now) return AUTHORISATION_STATUS.EXPIRED;
  if (auth.status === AUTHORISATION_STATUS.SUSPENDED) return AUTHORISATION_STATUS.SUSPENDED;
  return AUTHORISATION_STATUS.ACTIVE;
}

// -----------------------------------------------------------------------------
// ComplianceLog (§3.3)
// -----------------------------------------------------------------------------
export function createComplianceLog(init) {
  return {
    id: init.id || uid('log'),
    plate: init.plate,
    bay: init.bay,
    make: init.make || '',
    color: init.color || '',
    tenant: init.tenant || 'Unassigned',
    ocr: init.ocr ?? null,

    detectedAt: init.detectedAt ?? Date.now(),
    verifiedAt: init.verifiedAt ?? null,
    graceEndsAt: init.graceEndsAt ?? null,
    graceMin: init.graceMin ?? 15,

    // NEW (§3.3): reference to the standing authorisation under which any tow
    // instruction is issued.
    towing_authorisation_id: init.towing_authorisation_id ?? null,

    // NEW (§3.3): a stored reference/copy of the STANDING consent. Replaces the
    // prototype's per-event `towing_consent_pdf_url`. MISSING until the Towing
    // Consent form is confirmed.
    consent_reference: init.consent_reference ?? MISSING_LEGAL_INPUT,

    // NEW (§5): the per-event reasonable-steps record.
    locate_owner_record_id: init.locate_owner_record_id ?? null,

    // The workflow state machine (§4). Replaces `dispatch_status`.
    status: init.status || STATES.LOGGED,

    dispatchedAt: init.dispatchedAt ?? null,
    qps_notification_id: init.qps_notification_id ?? null,
  };
}

// -----------------------------------------------------------------------------
// LocateOwnerRecord (§5.1)
// -----------------------------------------------------------------------------
/** The three TMR-recognised reasonable steps (structure; copy is generic). */
export const REASONABLE_STEP_KEYS = Object.freeze(['attempt_contact', 'wait_observe', 'document_scene']);

export const REASONABLE_STEP_LABELS = Object.freeze({
  attempt_contact: 'Attempt to contact / locate the driver',
  wait_observe: 'Wait and observe for a reasonable period',
  document_scene: 'Document the vehicle and scene',
});

export function createLocateOwnerRecord(init) {
  return {
    id: init.id || uid('locate'),
    compliance_log_id: init.compliance_log_id,

    started_at: init.started_at ?? Date.now(),
    geo: init.geo || null, // { lat, lng }

    // Geo + time-stamped checklist mirroring the three TMR steps.
    steps: REASONABLE_STEP_KEYS.map((key) => ({
      key,
      label: REASONABLE_STEP_LABELS[key],
      done: false,
      at: null,
      geo: null,
    })),

    windscreen_photo: init.windscreen_photo ?? null, // windscreen/dash photo

    // Elapsed-to-load timer + the load/secure boundary.
    load_started_at: init.load_started_at ?? null,
    load_completed_at: init.load_completed_at ?? null,
    load_state: init.load_state || 'before_load', // 'before_load' | 'after_load'

    // The persistent "owner returned" outcome.
    owner_returned: init.owner_returned || null, // { at, branch }

    completed: init.completed ?? false, // -> located_steps_complete
  };
}

/** Mark a reasonable step done, geo + time-stamped. */
export function markStepDone(record, key, geo = null, now = Date.now()) {
  const steps = record.steps.map((s) =>
    s.key === key ? { ...s, done: true, at: now, geo } : s,
  );
  const completed = steps.every((s) => s.done);
  return { ...record, steps, completed };
}

// -----------------------------------------------------------------------------
// Asset (Addendum B §14.2) — a physical item installed at a property.
// -----------------------------------------------------------------------------
export const ASSET_TYPE = Object.freeze({
  SIGN: 'sign', ANPR_CAMERA: 'anpr_camera', BOOM_GATE: 'boom_gate',
  BOLLARD: 'bollard', WARNING_LIGHT: 'warning_light', OTHER: 'other',
});

export const ASSET_STATUS = Object.freeze({
  ACTIVE: 'active', DAMAGED: 'damaged', MISSING: 'missing', RETIRED: 'retired',
});

export function createAsset(init) {
  return {
    id: init.id || uid('asset'),
    property_id: init.property_id,
    asset_type: init.asset_type,
    // Which sign template / equipment model. For signs, the legally-approved
    // wording is a solicitor artifact (signage_adequacy) — spec_ref only points
    // at it; the software never stores or asserts the legal wording itself.
    spec_ref: init.spec_ref ?? null,
    location_desc: init.location_desc || '',
    geo_lat: init.geo_lat ?? null,
    geo_lng: init.geo_lng ?? null,
    installed_at: init.installed_at ?? null,
    install_photo_url: init.install_photo_url ?? null,
    status: init.status || ASSET_STATUS.ACTIVE,
  };
}

// -----------------------------------------------------------------------------
// SignageAudit (Addendum B §14.2) — a point-in-time verification of signage.
//
// Records what an auditor OBSERVED (present, legible, placed). It is a FACTUAL
// finding, never a legal-adequacy assertion — keep `all_present_legible` factual
// and never auto-derive a legal conclusion from it.
// -----------------------------------------------------------------------------
export const AUDIT_RESULT = Object.freeze({
  PASS: 'pass', FAIL: 'fail', REMEDIATION_REQUIRED: 'remediation_required',
});

export function createSignageAudit(init) {
  return {
    id: init.id || uid('audit'),
    property_id: init.property_id,
    audited_by_user_id: init.audited_by_user_id ?? null,
    audited_at: init.audited_at ?? Date.now(),
    assets_checked: init.assets_checked || [], // [{ asset_id, condition }]
    all_present_legible: init.all_present_legible ?? false, // factual finding only
    photo_urls: init.photo_urls || [],
    next_due_at: init.next_due_at ?? null, // drives the re-verification schedule
    result: init.result || AUDIT_RESULT.REMEDIATION_REQUIRED,
  };
}

// -----------------------------------------------------------------------------
// QpsNotification (§4 qps_notified)
// -----------------------------------------------------------------------------
// The legal duty to notify QPS sits with the OPERATOR; we model the proof as a
// tracked, post-dispatch step with its timing field.
export function createQpsNotification(init) {
  return {
    id: init.id || uid('qps'),
    compliance_log_id: init.compliance_log_id,
    notified_at: init.notified_at ?? Date.now(),
    method: init.method || null, // e.g. 'policelink' | 'station'
    reference: init.reference || null, // operator-supplied reference
    proof: init.proof || null, // attachment reference
  };
}
