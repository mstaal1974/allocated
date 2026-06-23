// Signage & equipment bundle tests (Addendum B §14).
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { createStore } from '../src/store.js';
import { deriveSignageStatus, SIGNAGE_STATE } from '../src/domain/signage.js';
import { createAsset, createSignageAudit, ASSET_TYPE, ASSET_STATUS, AUDIT_RESULT } from '../src/domain/models.js';
import { evaluateDispatchGate } from '../src/domain/gate.js';
import { LEGAL_INPUTS, isMissing } from '../src/legal/config.js';
import { dispatchGatingMissing } from '../src/legal/guards.js';

const property = { id: 'p1', audit_cadence_days: 90 };
const signN = createAsset({ id: 's1', property_id: 'p1', asset_type: ASSET_TYPE.SIGN });
const signS = createAsset({ id: 's2', property_id: 'p1', asset_type: ASSET_TYPE.SIGN });
const passAudit = (now, ahead = 30 * 86400000) => createSignageAudit({
  property_id: 'p1', audited_at: now, next_due_at: now + ahead, result: AUDIT_RESULT.PASS, all_present_legible: true,
});

test('signage gate is green only with a current passing, in-date audit and no damaged signs', () => {
  const now = Date.now();
  const ok = deriveSignageStatus({ property, assets: [signN, signS], audits: [passAudit(now)], now });
  assert.equal(ok.state, SIGNAGE_STATE.PASS);
  assert.equal(ok.ok, true);
});

test('no audit -> signage not verified', () => {
  const now = Date.now();
  const s = deriveSignageStatus({ property, assets: [signN], audits: [], now });
  assert.equal(s.state, SIGNAGE_STATE.NONE);
  assert.equal(s.ok, false);
});

test('overdue audit -> signage blocked (amber) until re-verified', () => {
  const now = Date.now();
  const stale = createSignageAudit({ property_id: 'p1', audited_at: now - 100 * 86400000, next_due_at: now - 1000, result: AUDIT_RESULT.PASS });
  const s = deriveSignageStatus({ property, assets: [signN], audits: [stale], now });
  assert.equal(s.state, SIGNAGE_STATE.OVERDUE);
  assert.equal(s.ok, false);
});

test('a damaged or missing sign -> signage blocked until re-verified', () => {
  const now = Date.now();
  const damaged = { ...signN, status: ASSET_STATUS.DAMAGED };
  const s = deriveSignageStatus({ property, assets: [damaged, signS], audits: [passAudit(now)], now });
  assert.equal(s.state, SIGNAGE_STATE.REMEDIATION);
  assert.equal(s.ok, false);
});

test('the audit records a FACTUAL finding, not a legal-adequacy claim', () => {
  const a = createSignageAudit({ property_id: 'p1' });
  // The field is factual; there is no "legally_adequate" field anywhere on it.
  assert.ok('all_present_legible' in a);
  assert.ok(!('legally_adequate' in a));
});

test('signage adequacy is a dispatch-gating legal slot (load-bearing legal question)', () => {
  assert.equal(LEGAL_INPUTS.signage_adequacy.dispatchGating, true);
  assert.ok(isMissing(LEGAL_INPUTS.signage_adequacy.value));
  assert.ok(dispatchGatingMissing().some((i) => i.key === 'signage_adequacy'));
});

test('store: derived signage condition flips the gate condition without asserting adequacy', () => {
  const store = createStore();
  // Initially no audit -> signage condition unmet.
  let gate = store.gateFor('v1');
  assert.equal(gate.conditions.find((c) => c.key === 'signage_verified').met, false);

  // Record an audit via the modal flow.
  store.uploadSlot('bayEntry'); store.uploadSlot('perimeter');
  store.toggleCheck('c1'); store.toggleCheck('c2'); store.toggleCheck('c3');
  store.confirmSignage();
  gate = store.gateFor('v1');
  assert.equal(gate.conditions.find((c) => c.key === 'signage_verified').met, true);

  // Damage a sign -> condition drops again.
  const firstSign = store.get().assets.find((a) => a.asset_type === ASSET_TYPE.SIGN);
  store.markAssetStatus(firstSign.id, ASSET_STATUS.DAMAGED);
  gate = store.gateFor('v1');
  assert.equal(gate.conditions.find((c) => c.key === 'signage_verified').met, false);

  // Dispatch is still blocked overall regardless (missing legal inputs).
  assert.equal(gate.canDispatch, false);
});

test('audit cadence comes from per-property config, not a hard-coded constant', () => {
  const fast = createStore();
  // Set a 7-day cadence and confirm the audit reflects it.
  fast.get().property.audit_cadence_days = 7;
  fast.uploadSlot('bayEntry'); fast.uploadSlot('perimeter');
  fast.toggleCheck('c1'); fast.toggleCheck('c2'); fast.toggleCheck('c3');
  fast.confirmSignage();
  const audit = fast.get().signageAudits[0];
  const days = Math.round((audit.next_due_at - audit.audited_at) / 86400000);
  assert.equal(days, 7);
});
