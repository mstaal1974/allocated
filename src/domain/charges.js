// =============================================================================
// Allocated — Charges guardrails (spec §6)
// -----------------------------------------------------------------------------
// All cap figures come from versioned, effective-dated config — never literals
// in the UI. The engine ENFORCES the spec's hard rules:
//
//   * On-site release fee can ONLY attach in the `after_load` branch.
//   * Call-out / locate / access / incidental line items can NEVER appear.
//   * The property owner is never charged in addition to the vehicle owner.
//   * Free release (owner returned during load) carries NO charge.
//
// While the charge caps legal input is MISSING, no dollar value renders: the
// charge UI shows "awaiting confirmed caps" instead of a number.
// =============================================================================

import { CHARGE_CAPS_CONFIG, isMissing } from '../legal/config.js';
import { STATES } from './states.js';

/** The only line items that may ever exist. */
export const ALLOWED_LINE_ITEMS = Object.freeze(['tow', 'on_site_release', 'storage_per_day']);

/**
 * Line items that are categorically forbidden by the spec. Their presence in any
 * computed charge is a bug; tests assert they can never appear.
 */
export const FORBIDDEN_LINE_ITEMS = Object.freeze([
  'call_out',
  'locate',
  'access',
  'incidental',
]);

/** True once the solicitor has supplied a complete charge-caps config. */
export function capsConfigured() {
  return !isMissing(CHARGE_CAPS_CONFIG.value);
}

/**
 * Raw cap in cents for a given item, or the MISSING sentinel when caps are not
 * yet configured. Never returns a guessed/default figure.
 */
export function capCents(item) {
  if (!capsConfigured()) return CHARGE_CAPS_CONFIG.value; // MISSING_LEGAL_INPUT
  return CHARGE_CAPS_CONFIG.value.caps[item];
}

/** Format a cap for display, or the awaiting-confirmation string. */
export function formatCap(item) {
  if (!capsConfigured()) return 'awaiting confirmed caps';
  const cents = CHARGE_CAPS_CONFIG.value.caps[item];
  const currency = CHARGE_CAPS_CONFIG.value.currency || 'AUD';
  return `${currency === 'AUD' ? '$' : ''}${(cents / 100).toFixed(2)}`;
}

/** Provenance string for the caps (version + effective date + provision). */
export function capsProvenance() {
  if (!capsConfigured()) return null;
  const c = CHARGE_CAPS_CONFIG.value;
  return { version: c.version, effective_date: c.effective_date, source_provision: c.source_provision };
}

/**
 * Compute the charge summary for a compliance log + its locate record.
 *
 * The `branch` is derived strictly from the workflow state:
 *   - owner_returned_free_release   -> no charge (free)
 *   - owner_returned_onsite_release -> on-site release fee (only if after_load)
 *   - dispatched / qps_notified     -> tow (+ storage accrues off-platform)
 *   - anything earlier              -> no charge yet
 *
 * @returns {{
 *   chargeable: boolean,
 *   payer: 'vehicle_owner' | null,
 *   capsConfigured: boolean,
 *   lines: { item:string, label:string, capDisplay:string }[],
 *   note: string,
 * }}
 */
export function computeCharges(log, locateRecord) {
  const base = {
    chargeable: false,
    // The property owner is NEVER a payer. Only the vehicle owner can be charged,
    // and only off-platform at the operator's terminal.
    payer: null,
    capsConfigured: capsConfigured(),
    lines: [],
    note: '',
  };

  switch (log.status) {
    case STATES.OWNER_RETURNED_FREE_RELEASE:
      return { ...base, note: 'Owner returned during load — free release, no charge.' };

    case STATES.OWNER_RETURNED_ONSITE_RELEASE: {
      // Hard guard: the on-site release fee can ONLY attach after load.
      if (!locateRecord || locateRecord.load_state !== 'after_load') {
        throw new Error(
          'on_site_release fee may only attach in the after_load branch',
        );
      }
      return {
        ...base,
        chargeable: true,
        payer: 'vehicle_owner',
        lines: [
          { item: 'on_site_release', label: 'On-site release', capDisplay: formatCap('on_site_release') },
        ],
        note: 'Owner returned after load — on-site release fee applies (off-platform).',
      };
    }

    case STATES.DISPATCHED:
    case STATES.QPS_NOTIFIED:
      return {
        ...base,
        chargeable: true,
        payer: 'vehicle_owner',
        lines: [
          { item: 'tow', label: 'Private-property tow', capDisplay: formatCap('tow') },
          { item: 'storage_per_day', label: 'Storage / day', capDisplay: formatCap('storage_per_day') },
        ],
        note: 'Fees collected off-platform at the operator terminal. No fines, no on-platform payment.',
      };

    default:
      return { ...base, note: 'No charge at this stage.' };
  }
}

/**
 * Defensive assertion used by tests and by the store before persisting a charge
 * summary: a forbidden line item must never appear.
 */
export function assertNoForbiddenLines(summary) {
  for (const line of summary.lines) {
    if (FORBIDDEN_LINE_ITEMS.includes(line.item) || !ALLOWED_LINE_ITEMS.includes(line.item)) {
      throw new Error(`Forbidden charge line item: ${line.item}`);
    }
  }
  return summary;
}
