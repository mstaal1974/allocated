#!/usr/bin/env node
// =============================================================================
// Legal-literal lint guard (TASK §9)
// -----------------------------------------------------------------------------
// Fails if a hard-coded dollar cap, a raw statutory section number, or a form
// identifier appears in UI source. All such content must come from the approved
// config (src/legal/config.js), never from a component.
//
// Scans: src/ui/**.  Skips: src/legal/** (the approved home for legal content)
// and the generated prototype runtime (not part of this build).
// =============================================================================

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const UI_DIR = 'src/ui';

// Each rule: a regex + why it's forbidden. Kept deliberately tight to avoid
// false positives on general regime framing (e.g. "Tow Truck Act 2023 mode").
const RULES = [
  { name: 'hard-coded dollar amount', re: /\$\s?\d/ },
  { name: 'raw statutory section number', re: /\bs\.?\s?\d+\b/ },
  { name: 'statutory "section N" reference', re: /\bsection\s+\d+/i },
  { name: 'form identifier', re: /\bForm\s*F?\d{3,}/i },
  { name: 'unverified "F5209" form id', re: /F5209/ },
];

function walk(dir) {
  let files = [];
  for (const entry of readdirSync(dir)) {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) files = files.concat(walk(p));
    else if (/\.(m?js|jsx|ts|tsx)$/.test(entry)) files.push(p);
  }
  return files;
}

const violations = [];
let files = [];
try {
  files = walk(UI_DIR);
} catch {
  console.log(`No ${UI_DIR} directory yet — nothing to lint.`);
  process.exit(0);
}

for (const file of files) {
  const lines = readFileSync(file, 'utf8').split('\n');
  lines.forEach((line, i) => {
    // Allow comments that explicitly reference the prohibition (e.g. removal notes).
    for (const rule of RULES) {
      if (rule.re.test(line)) {
        violations.push({ file, line: i + 1, rule: rule.name, text: line.trim() });
      }
    }
  });
}

console.log('Allocated — legal-literal lint\n');

if (violations.length) {
  console.error('Forbidden legal literals found in UI source:\n');
  for (const v of violations) {
    console.error(`  ${v.file}:${v.line}  [${v.rule}]\n    ${v.text}`);
  }
  console.error('\nMove these into src/legal/config.js and render via the guards/charges helpers.');
  process.exit(1);
}

console.log(`Scanned ${files.length} UI file(s). No hard-coded legal literals. OK.`);
process.exit(0);
