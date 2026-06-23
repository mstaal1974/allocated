// Legal-guard + citation tests (TASK §7, §8).
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { outstandingLegalInputs, citation, hasActiveDispatchGatingMissing } from '../src/legal/guards.js';
import { LEGAL_INPUTS, isMissing } from '../src/legal/config.js';

test('outstanding legal inputs reflects every MISSING slot', () => {
  const outstanding = outstandingLegalInputs();
  const missingKeys = Object.values(LEGAL_INPUTS).filter((i) => isMissing(i.value)).map((i) => i.key);
  assert.deepEqual(outstanding.map((o) => o.key).sort(), missingKeys.sort());
});

test('dispatch-gating inputs being missing is reflected globally', () => {
  // With the shipped TODO config, dispatch-gating inputs are missing.
  assert.equal(hasActiveDispatchGatingMissing(), true);
});

test('no statutory citation is surfaced until confirmed (s.74 stays removed)', () => {
  // Every citation key resolves to null while unconfirmed — the UI shows none.
  assert.equal(citation('signage_fair_notice'), null);
  assert.equal(citation('private_property_towing'), null);
  assert.equal(citation('on_site_release'), null);
  assert.equal(citation('qps_notification_timing'), null);
});
