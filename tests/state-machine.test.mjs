// State machine + charge-branch tests (TASK §9).
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  STATES, canTransition, transition, isTerminal, nextStates,
} from '../src/domain/states.js';
import {
  computeCharges, FORBIDDEN_LINE_ITEMS, assertNoForbiddenLines, capsConfigured,
} from '../src/domain/charges.js';
import { createComplianceLog, createLocateOwnerRecord } from '../src/domain/models.js';

test('legal transitions are allowed, illegal ones throw', () => {
  assert.ok(canTransition(STATES.LOGGED, STATES.PENDING_INSTRUCTION));
  assert.ok(canTransition(STATES.LOCATING_OWNER, STATES.OWNER_RETURNED_FREE_RELEASE));
  assert.ok(canTransition(STATES.LOCATED_STEPS_COMPLETE, STATES.DISPATCHED));
  assert.ok(!canTransition(STATES.LOGGED, STATES.DISPATCHED));
  assert.throws(() => transition(STATES.LOGGED, STATES.DISPATCHED), /Illegal state transition/);
});

test('release branches are terminal with no outgoing transitions', () => {
  assert.ok(isTerminal(STATES.OWNER_RETURNED_FREE_RELEASE));
  assert.ok(isTerminal(STATES.OWNER_RETURNED_ONSITE_RELEASE));
  assert.deepEqual(nextStates(STATES.OWNER_RETURNED_FREE_RELEASE), []);
});

test('free-release branch carries NO charge', () => {
  const log = createComplianceLog({ plate: 'AAA 111', bay: 'B1', status: STATES.OWNER_RETURNED_FREE_RELEASE });
  const summary = computeCharges(log, createLocateOwnerRecord({ compliance_log_id: log.id, load_state: 'before_load' }));
  assert.equal(summary.chargeable, false);
  assert.equal(summary.lines.length, 0);
  assert.equal(summary.payer, null);
});

test('on-site-release fee only attaches in the after_load branch', () => {
  const log = createComplianceLog({ plate: 'BBB 222', bay: 'B2', status: STATES.OWNER_RETURNED_ONSITE_RELEASE });

  // after_load -> chargeable with on_site_release line
  const after = createLocateOwnerRecord({ compliance_log_id: log.id, load_state: 'after_load' });
  const ok = computeCharges(log, after);
  assert.equal(ok.chargeable, true);
  assert.equal(ok.payer, 'vehicle_owner');
  assert.deepEqual(ok.lines.map((l) => l.item), ['on_site_release']);

  // before_load -> hard guard throws (fee must never attach pre-load)
  const before = createLocateOwnerRecord({ compliance_log_id: log.id, load_state: 'before_load' });
  assert.throws(() => computeCharges(log, before), /after_load/);
});

test('only the vehicle owner is ever a payer (never the property owner)', () => {
  const log = createComplianceLog({ plate: 'CCC 333', bay: 'B3', status: STATES.DISPATCHED });
  const summary = computeCharges(log, createLocateOwnerRecord({ compliance_log_id: log.id }));
  assert.equal(summary.payer, 'vehicle_owner');
});

test('forbidden line items can never appear', () => {
  for (const status of [STATES.DISPATCHED, STATES.OWNER_RETURNED_ONSITE_RELEASE, STATES.QPS_NOTIFIED]) {
    const log = createComplianceLog({ plate: 'DDD 444', bay: 'B4', status });
    const rec = createLocateOwnerRecord({ compliance_log_id: log.id, load_state: 'after_load' });
    const summary = assertNoForbiddenLines(computeCharges(log, rec));
    for (const line of summary.lines) {
      assert.ok(!FORBIDDEN_LINE_ITEMS.includes(line.item));
    }
  }
});

test('charge figures are guarded while caps are unconfirmed', () => {
  // With caps on TODO, no dollar figure renders — caps show the awaiting string.
  if (!capsConfigured()) {
    const log = createComplianceLog({ plate: 'EEE 555', bay: 'B5', status: STATES.DISPATCHED });
    const summary = computeCharges(log, createLocateOwnerRecord({ compliance_log_id: log.id }));
    for (const line of summary.lines) {
      assert.equal(line.capDisplay, 'awaiting confirmed caps');
    }
  }
});
