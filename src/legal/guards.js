// =============================================================================
// Allocated — Legal guards
// -----------------------------------------------------------------------------
// Runtime helpers that turn the solicitor slots in config.js into loud,
// observable guards. The UI, the dispatch gate, the charges engine, and the CI
// release check all read from here so there is exactly one notion of "what is
// still outstanding".
// =============================================================================

import {
  LEGAL_INPUTS,
  CITATIONS,
  isMissing,
} from './config.js';

/**
 * Every legal input that is still MISSING, as a flat list.
 * @returns {{ key:string, name:string, description:string, dispatchGating:boolean, blocks:string }[]}
 */
export function outstandingLegalInputs() {
  return Object.values(LEGAL_INPUTS)
    .filter((input) => isMissing(input.value))
    .map(({ key, name, description, dispatchGating, blocks }) => ({
      key,
      name,
      description,
      dispatchGating,
      blocks,
    }));
}

/**
 * The dispatch-gating subset of outstanding inputs. While this is non-empty the
 * app is, by design, incapable of dispatching a tow, and the release gate fails
 * the build.
 */
export function dispatchGatingMissing() {
  return outstandingLegalInputs().filter((input) => input.dispatchGating);
}

/** True if any dispatch-gating legal input is still missing. */
export function hasActiveDispatchGatingMissing() {
  return dispatchGatingMissing().length > 0;
}

/**
 * A standard "blocked: awaiting legal input" descriptor for a single named slot,
 * for the UI to render a visible blocked state. Returns null if the input is
 * present (not missing).
 */
export function blockedState(key) {
  const input = LEGAL_INPUTS[key];
  if (!input || !isMissing(input.value)) return null;
  return {
    blocked: true,
    item: input.name,
    label: `Blocked: awaiting legal input — ${input.name}`,
    detail: input.blocks,
  };
}

/**
 * Resolve an in-product statutory citation. Returns the confirmed citation
 * object, or null if the provision has not been confirmed by a solicitor (in
 * which case the UI surfaces NO citation — never a guess).
 * @returns {{ provision:string, source:string } | null}
 */
export function citation(key) {
  const entry = CITATIONS[key];
  if (!entry || isMissing(entry.value)) return null;
  return entry.value;
}
