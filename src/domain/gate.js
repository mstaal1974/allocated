// =============================================================================
// Allocated — Compound dispatch gate (spec §2)
// -----------------------------------------------------------------------------
// Replaces the prototype's single "signage verified" toggle. Dispatch is the AND
// of EVERY property-level precondition, the per-event reasonable-steps record,
// AND the absence of any dispatch-gating legal input.
//
// With today's solicitor slots all on TODO, two property-level preconditions
// (contract executed, consent completed) are themselves blocked by missing legal
// input, AND the global "no missing legal input" condition is unmet — so the gate
// CANNOT be green. That is the correct, designed state.
// =============================================================================

import { dispatchGatingMissing } from '../legal/guards.js';
import { isMissing } from '../legal/config.js';

/**
 * Evaluate the compound gate for a specific compliance log.
 *
 * @param {object} args
 * @param {object} args.property            - the property record
 * @param {object} args.authorisation       - the active TowingAuthorisation
 * @param {object} args.log                 - the ComplianceLog being dispatched
 * @param {object|null} args.locateRecord   - the per-event LocateOwnerRecord
 * @param {object|null} args.signageStatus  - derived signage status (Addendum B §14.3)
 * @returns {{
 *   conditions: { key:string, label:string, met:boolean, detail:string }[],
 *   missingLegalInputs: { key:string, name:string }[],
 *   canDispatch: boolean,
 *   blockedReasons: string[],
 * }}
 */
export function evaluateDispatchGate({ property, authorisation, log, locateRecord, signageStatus }) {
  const conditions = [];

  // ---- Property-level preconditions ----------------------------------------
  conditions.push({
    key: 'regulated_area_verified',
    label: 'Regulated area verified',
    met: !!property?.regulated_area_verified,
    detail: 'The property is a verified regulated parking area.',
  });

  // Contract executed depends on Authority-to-bind + Contract template.
  const contractExecuted =
    !!authorisation &&
    authorisation.contract_executed === true &&
    !isMissing(authorisation.standing_contract_ref);
  conditions.push({
    key: 'contract_executed',
    label: 'Owner/occupier ↔ operator contract executed',
    met: contractExecuted,
    detail: 'Requires Authority-to-bind + Contract template.',
  });

  // Consent completed depends on the Towing Consent form.
  const consentCompleted =
    !!authorisation &&
    authorisation.consent_completed === true &&
    !isMissing(authorisation.towing_consent_ref);
  conditions.push({
    key: 'consent_completed',
    label: 'Towing Consent completed',
    met: consentCompleted,
    detail: 'Requires the official TMR Towing Consent form.',
  });

  // Derived, FACTUAL signage state (Addendum B §14.3): a current passing audit,
  // not overdue, no damaged/missing signs. Falls back to the legacy boolean when
  // no derived status is supplied (keeps older callers/tests working). This is
  // "present & verified", NOT a legal-adequacy assertion — adequacy is gated via
  // the signage_adequacy solicitor slot through no_missing_legal_input below.
  const signageMet = signageStatus ? signageStatus.ok : !!property?.signage_verified;
  conditions.push({
    key: 'signage_verified',
    label: 'Signage present & verified (current audit)',
    met: signageMet,
    detail: signageStatus && !signageStatus.ok
      ? signageStatus.reason
      : 'A current passing signage audit exists for this property.',
  });

  conditions.push({
    key: 'operator_accreditation_valid',
    label: 'Operator accreditation valid',
    met: !!authorisation?.operator_accreditation_valid,
    detail: 'The accredited tow operator’s TMR accreditation is current.',
  });

  // ---- Per-event precondition ----------------------------------------------
  // No completed LocateOwnerRecord (reasonable steps) -> no dispatch.
  conditions.push({
    key: 'locate_owner_record_complete',
    label: 'Completed reasonable-steps record for this event',
    met: !!locateRecord && locateRecord.completed === true,
    detail: 'A completed LocateOwnerRecord (geo + time-stamped) for this vehicle.',
  });

  // ---- No active dispatch-gating legal input -------------------------------
  const missingLegalInputs = dispatchGatingMissing().map(({ key, name }) => ({ key, name }));
  conditions.push({
    key: 'no_missing_legal_input',
    label: 'No outstanding legal input',
    met: missingLegalInputs.length === 0,
    detail: missingLegalInputs.length
      ? `Awaiting: ${missingLegalInputs.map((m) => m.name).join(', ')}.`
      : 'All dispatch-gating legal inputs confirmed.',
  });

  const blockedReasons = conditions.filter((c) => !c.met).map((c) => c.label);
  const canDispatch = blockedReasons.length === 0;

  return { conditions, missingLegalInputs, canDispatch, blockedReasons };
}
