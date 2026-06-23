// =============================================================================
// Allocated — Derived signage status (Addendum B §14.3)
// -----------------------------------------------------------------------------
// Replaces the prototype's boolean `signage_verified` with a derived, FACTUAL
// state that stays honest over time:
//
//   green ('pass')  only while the property has a current SignageAudit with
//                   result = pass AND next_due_at in the future AND no sign
//                   Asset is damaged/missing.
//   amber/blocked   otherwise — and dispatch is blocked for that property until
//                   re-verified (same hard-block pattern as the master spec).
//
// This is a factual signal ("present, legible, verified by an authorised
// person"), NOT a legal-adequacy assertion. Legal adequacy is gated separately
// via the `signage_adequacy` solicitor slot, surfaced through the compound
// gate's existing no-missing-legal-input condition.
// =============================================================================

import { ASSET_TYPE, ASSET_STATUS, AUDIT_RESULT } from './models.js';

export const SIGNAGE_STATE = Object.freeze({
  PASS: 'pass',
  NONE: 'none',            // never audited (or last audit not a pass)
  OVERDUE: 'overdue',      // audit re-verification past due
  REMEDIATION: 'remediation', // a sign asset is damaged/missing
});

/**
 * @param {object} args
 * @param {object} args.property
 * @param {object[]} args.assets       - Asset records (any property)
 * @param {object[]} args.audits       - SignageAudit records (any property)
 * @param {number} args.now
 * @returns {{ state:string, ok:boolean, reason:string, currentAudit:object|null, nextDueAt:number|null }}
 */
export function deriveSignageStatus({ property, assets = [], audits = [], now = Date.now() }) {
  const propAssets = assets.filter((a) => a.property_id === property.id);
  const signAssets = propAssets.filter((a) => a.asset_type === ASSET_TYPE.SIGN);
  const damagedOrMissing = signAssets.some(
    (a) => a.status === ASSET_STATUS.DAMAGED || a.status === ASSET_STATUS.MISSING,
  );

  const propAudits = audits
    .filter((a) => a.property_id === property.id)
    .sort((a, b) => b.audited_at - a.audited_at);
  const latest = propAudits[0] || null;

  const out = (state, reason) => ({
    state,
    ok: state === SIGNAGE_STATE.PASS,
    reason,
    currentAudit: latest,
    nextDueAt: latest ? latest.next_due_at : null,
  });

  if (!latest || latest.result !== AUDIT_RESULT.PASS) {
    return out(SIGNAGE_STATE.NONE, 'No current passing signage audit.');
  }
  if (latest.next_due_at && latest.next_due_at <= now) {
    return out(SIGNAGE_STATE.OVERDUE, 'Signage re-verification is overdue.');
  }
  if (damagedOrMissing) {
    return out(SIGNAGE_STATE.REMEDIATION, 'A sign is damaged or missing — re-verification required.');
  }
  return out(SIGNAGE_STATE.PASS, 'Current signage audit passed and is in date.');
}
