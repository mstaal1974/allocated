// Compound dispatch gate tests (TASK §2, §9).
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createStore } from '../src/store.js';
import { evaluateDispatchGate } from '../src/domain/gate.js';
import { hasActiveDispatchGatingMissing, dispatchGatingMissing } from '../src/legal/guards.js';
import { createComplianceLog, createLocateOwnerRecord, createTowingAuthorisation } from '../src/domain/models.js';
import { STATES } from '../src/domain/states.js';

test('dispatch is blocked while any dispatch-gating legal input is missing', () => {
  // Even with EVERY property-level condition forced true and a completed locate
  // record, the missing legal inputs alone must block dispatch.
  const property = { regulated_area_verified: true, signage_verified: true };
  const auth = createTowingAuthorisation({
    property_id: 'p', operator_accreditation_valid: true,
    // Note: we cannot honestly set contract_executed/consent_completed true while
    // their refs are MISSING — authorisationStatus() would still block — but even
    // if a caller tried, the global legal-input condition still fails.
  });
  const log = createComplianceLog({ plate: 'ZZZ 999', bay: 'B', status: STATES.LOCATED_STEPS_COMPLETE });
  const locate = createLocateOwnerRecord({ compliance_log_id: log.id, completed: true });

  const gate = evaluateDispatchGate({ property, authorisation: auth, log, locateRecord: locate });
  assert.equal(gate.canDispatch, false);
  assert.ok(hasActiveDispatchGatingMissing());
  const noMissing = gate.conditions.find((c) => c.key === 'no_missing_legal_input');
  assert.equal(noMissing.met, false);
  assert.ok(dispatchGatingMissing().length > 0);
});

test('dispatch is blocked without a completed LocateOwnerRecord', () => {
  const property = { regulated_area_verified: true, signage_verified: true };
  const auth = createTowingAuthorisation({ property_id: 'p', operator_accreditation_valid: true });
  const log = createComplianceLog({ plate: 'YYY 888', bay: 'B', status: STATES.LOCATED_STEPS_COMPLETE });

  const gate = evaluateDispatchGate({ property, authorisation: auth, log, locateRecord: null });
  const cond = gate.conditions.find((c) => c.key === 'locate_owner_record_complete');
  assert.equal(cond.met, false);
  assert.equal(gate.canDispatch, false);
});

test('store.dispatch() refuses while the gate is not green', () => {
  const store = createStore();
  // v1 is pending_instruction in seed; drive it forward as far as the flow allows.
  store.beginLocating('v1');
  store.markLocateStep('v1', 'attempt_contact');
  store.markLocateStep('v1', 'wait_observe');
  store.markLocateStep('v1', 'document_scene');
  store.captureWindscreenPhoto('v1');
  store.completeLocateSteps('v1');
  store.setSigDrawn(true);

  const res = store.dispatch('v1');
  assert.equal(res.ok, false);
  assert.equal(res.reason, 'gate_blocked');
  // And the log never advanced to dispatched.
  assert.equal(store.findLog('v1').status, STATES.LOCATED_STEPS_COMPLETE);
});

test('reasonable-steps record is a hard precondition: completeLocateSteps needs all steps + photo', () => {
  const store = createStore();
  store.beginLocating('v1');
  store.markLocateStep('v1', 'attempt_contact'); // only one step, no photo
  store.completeLocateSteps('v1');
  // still locating_owner — not advanced
  assert.equal(store.findLog('v1').status, STATES.LOCATING_OWNER);
});

test('owner-returned branches on the load boundary (free vs on-site)', () => {
  // During load -> free release
  const a = createStore();
  a.beginLocating('v1');
  a.ownerReturned('v1');
  assert.equal(a.findLog('v1').status, STATES.OWNER_RETURNED_FREE_RELEASE);

  // After load (steps complete + load completed) -> on-site release
  const b = createStore();
  b.beginLocating('v1');
  b.markLocateStep('v1', 'attempt_contact');
  b.markLocateStep('v1', 'wait_observe');
  b.markLocateStep('v1', 'document_scene');
  b.captureWindscreenPhoto('v1');
  b.completeLoad('v1');
  b.completeLocateSteps('v1');
  b.ownerReturned('v1');
  assert.equal(b.findLog('v1').status, STATES.OWNER_RETURNED_ONSITE_RELEASE);

  // Steps complete but still before load -> owner returned is FREE release
  // (branch follows the load boundary, not the workflow node).
  const c = createStore();
  c.beginLocating('v1');
  c.markLocateStep('v1', 'attempt_contact');
  c.markLocateStep('v1', 'wait_observe');
  c.markLocateStep('v1', 'document_scene');
  c.captureWindscreenPhoto('v1');
  c.completeLocateSteps('v1'); // load NOT marked complete -> before_load
  c.ownerReturned('v1');
  assert.equal(c.findLog('v1').status, STATES.OWNER_RETURNED_FREE_RELEASE);
});
