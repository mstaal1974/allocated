// =============================================================================
// Allocated — Workflow state machine (spec §4)
// -----------------------------------------------------------------------------
// The ComplianceLog.status field IS the workflow state. This expands the
// prototype's `logged | pending_approval | dispatched` into the full set,
// including the two terminal release branches.
//
//   logged
//     └─(grace elapses + verification photo)─▶ pending_instruction
//   pending_instruction        (operational instruction under a STANDING consent,
//                               NOT a fresh legal authorisation)
//     └─(officer begins reasonable steps)────▶ locating_owner
//   locating_owner
//     ├─(owner returns, before load)─────────▶ owner_returned_free_release  [TERMINAL · NO CHARGE]
//     └─(reasonable steps completed)─────────▶ located_steps_complete
//   located_steps_complete
//     ├─(owner returns, before load)─────────▶ owner_returned_free_release   [TERMINAL · NO CHARGE]
//     ├─(owner returns, after load)──────────▶ owner_returned_onsite_release [TERMINAL · on-site release fee]
//     └─(compound gate green → dispatch)─────▶ dispatched
//
// The free-vs-on-site branch is determined ONLY by the load/secure boundary
// (before_load -> free, after_load -> on-site), never by the workflow node.
//   dispatched
//     └─(proof of QPS notification captured)─▶ qps_notified                  [TERMINAL]
// =============================================================================

export const STATES = Object.freeze({
  LOGGED: 'logged',
  PENDING_INSTRUCTION: 'pending_instruction',
  LOCATING_OWNER: 'locating_owner',
  LOCATED_STEPS_COMPLETE: 'located_steps_complete',
  OWNER_RETURNED_FREE_RELEASE: 'owner_returned_free_release',
  OWNER_RETURNED_ONSITE_RELEASE: 'owner_returned_onsite_release',
  DISPATCHED: 'dispatched',
  QPS_NOTIFIED: 'qps_notified',
});

/** Human-readable labels for the UI. No statutory references here. */
export const STATE_LABELS = Object.freeze({
  [STATES.LOGGED]: 'Logged',
  [STATES.PENDING_INSTRUCTION]: 'Pending instruction',
  [STATES.LOCATING_OWNER]: 'Locating owner',
  [STATES.LOCATED_STEPS_COMPLETE]: 'Reasonable steps complete',
  [STATES.OWNER_RETURNED_FREE_RELEASE]: 'Owner returned — free release',
  [STATES.OWNER_RETURNED_ONSITE_RELEASE]: 'Owner returned — on-site release',
  [STATES.DISPATCHED]: 'Dispatched',
  [STATES.QPS_NOTIFIED]: 'QPS notified',
});

/** Allowed transitions: from -> [to...]. */
export const TRANSITIONS = Object.freeze({
  [STATES.LOGGED]: [STATES.PENDING_INSTRUCTION],
  [STATES.PENDING_INSTRUCTION]: [STATES.LOCATING_OWNER],
  [STATES.LOCATING_OWNER]: [
    STATES.OWNER_RETURNED_FREE_RELEASE,
    STATES.LOCATED_STEPS_COMPLETE,
  ],
  [STATES.LOCATED_STEPS_COMPLETE]: [
    STATES.OWNER_RETURNED_FREE_RELEASE,
    STATES.OWNER_RETURNED_ONSITE_RELEASE,
    STATES.DISPATCHED,
  ],
  [STATES.DISPATCHED]: [STATES.QPS_NOTIFIED],
  [STATES.OWNER_RETURNED_FREE_RELEASE]: [],
  [STATES.OWNER_RETURNED_ONSITE_RELEASE]: [],
  [STATES.QPS_NOTIFIED]: [],
});

/** Terminal states have no outgoing transitions. */
export const TERMINAL_STATES = Object.freeze([
  STATES.OWNER_RETURNED_FREE_RELEASE,
  STATES.OWNER_RETURNED_ONSITE_RELEASE,
  STATES.QPS_NOTIFIED,
]);

export function isTerminal(state) {
  return TERMINAL_STATES.includes(state);
}

export function nextStates(state) {
  return TRANSITIONS[state] || [];
}

export function canTransition(from, to) {
  return nextStates(from).includes(to);
}

/**
 * Validate and return the next state, or throw. Centralising this keeps illegal
 * jumps (e.g. logged -> dispatched) impossible.
 */
export function transition(from, to) {
  if (!canTransition(from, to)) {
    throw new Error(`Illegal state transition: ${from} -> ${to}`);
  }
  return to;
}

/** States in which a per-event LocateOwnerRecord must already exist. */
export function requiresLocateRecord(state) {
  return [
    STATES.LOCATING_OWNER,
    STATES.LOCATED_STEPS_COMPLETE,
    STATES.OWNER_RETURNED_FREE_RELEASE,
    STATES.OWNER_RETURNED_ONSITE_RELEASE,
    STATES.DISPATCHED,
    STATES.QPS_NOTIFIED,
  ].includes(state);
}
