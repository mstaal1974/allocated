#!/usr/bin/env node
// =============================================================================
// Release gate (TASK §9)
// -----------------------------------------------------------------------------
// Fails the build while ANY dispatch-gating legal input is still on TODO, so the
// app can never be shipped "live" with an unfilled solicitor slot in a
// dispatch-gating path. This failure is BY DESIGN until a solicitor fills the
// slots in src/legal/config.js.
//
// Exit 0  -> all dispatch-gating legal inputs confirmed; safe to ship live.
// Exit 1  -> outstanding dispatch-gating legal input(s); release blocked.
// =============================================================================

import { outstandingLegalInputs, dispatchGatingMissing } from '../src/legal/guards.js';

const all = outstandingLegalInputs();
const gating = dispatchGatingMissing();

console.log('Allocated — legal release gate\n');

if (all.length) {
  console.log('Outstanding legal inputs:');
  for (const i of all) {
    const tag = i.dispatchGating ? 'DISPATCH-GATING' : 'non-gating';
    console.log(`  • [${tag}] ${i.name} — blocks: ${i.blocks}`);
  }
  console.log('');
}

if (gating.length) {
  console.error(
    `RELEASE BLOCKED: ${gating.length} dispatch-gating legal input(s) still on TODO.\n` +
    `The app is, by design, incapable of dispatching a tow. Fill the relevant\n` +
    `solicitor slot(s) in src/legal/config.js to unblock:\n` +
    gating.map((g) => `  - ${g.name}`).join('\n'),
  );
  process.exit(1);
}

console.log('All dispatch-gating legal inputs confirmed. Release gate passes.');
process.exit(0);
