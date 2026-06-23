// =============================================================================
// Allocated — In-memory store (framework-agnostic)
// -----------------------------------------------------------------------------
// A tiny observable store holding the whole app state and all workflow actions.
// Kept free of React so Node tests can drive the exact same transitions the UI
// drives. Swap this for a real backend later without touching the domain modules.
// =============================================================================

import { buildSeed } from './data/seed.js';
import {
  createComplianceLog,
  createLocateOwnerRecord,
  createQpsNotification,
  createSignageAudit,
  markStepDone,
  authorisationStatus,
  ASSET_TYPE,
  AUDIT_RESULT,
} from './domain/models.js';
import { STATES, transition, canTransition } from './domain/states.js';
import { evaluateDispatchGate } from './domain/gate.js';
import { deriveSignageStatus } from './domain/signage.js';
import { computeCharges, assertNoForbiddenLines } from './domain/charges.js';

export function createStore(now = Date.now()) {
  const seed = buildSeed(now);

  let state = {
    screen: 'dashboard',
    dashVariant: 'overview',
    now,

    property: seed.property,
    operator: seed.operator,
    authorisation: seed.authorisation,

    whitelist: seed.whitelist,
    logs: seed.logs,
    locateRecords: {}, // id -> LocateOwnerRecord
    qpsNotifications: {}, // id -> QpsNotification

    // Addendum B §14: asset register + signage audits.
    assets: seed.assets, // Asset[]
    signageAudits: [], // SignageAudit[] (none yet -> signage gate starts amber)

    // capture flow sub-state
    cap: { stage: 'viewfinder', plate: null, conf: null, whitelisted: false, logId: null, editPlate: '' },

    // signage modal sub-state
    signageOpen: false,
    signage: { bayEntry: false, perimeter: false, c1: false, c2: false, c3: false },

    selectedLogId: 'v1',
    sigDrawn: false,

    kiosk: { stage: 'form', plate: '', phone: '', reason: 'Appointment', lastPlate: '', lastUntil: null },
  };

  const listeners = new Set();
  const get = () => state;
  const set = (patch) => {
    state = typeof patch === 'function' ? { ...state, ...patch(state) } : { ...state, ...patch };
    listeners.forEach((l) => l());
  };
  const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l); };

  // ---- helpers --------------------------------------------------------------
  const norm = (p) => (p || '').replace(/[\s-]/g, '').toUpperCase();
  const findLog = (id) => state.logs.find((l) => l.id === id);
  const locateFor = (log) => (log && log.locate_owner_record_id ? state.locateRecords[log.locate_owner_record_id] : null);
  const updateLog = (id, patch) =>
    set((s) => ({ logs: s.logs.map((l) => (l.id === id ? { ...l, ...patch } : l)) }));

  // ---- capture --------------------------------------------------------------
  let _scanT = null;
  function runScan(plate, conf) {
    set((s) => ({ cap: { ...s.cap, stage: 'scanning' } }));
    clearTimeout(_scanT);
    _scanT = setTimeout(() => {
      if (conf < 0.85) set((s) => ({ cap: { ...s.cap, stage: 'confirm', plate, conf, editPlate: plate } }));
      else resolvePlate(plate, conf);
    }, 1800);
  }
  function resolvePlate(plate, conf) {
    const t = Date.now();
    const n = norm(plate);
    const wl = state.whitelist.find((w) => norm(w.plate) === n && (w.expiresAt === null || w.expiresAt > t));
    if (wl) {
      set((s) => ({ cap: { ...s.cap, stage: 'clear', plate, conf, whitelisted: true } }));
      return;
    }
    const log = createComplianceLog({
      plate, bay: 'Visitor Bay 14', make: 'Silver Ford Ranger', color: 'Silver',
      tenant: 'Unassigned', ocr: conf, detectedAt: t, graceEndsAt: t + 15 * 60000, graceMin: 15,
      towing_authorisation_id: state.authorisation.id, status: STATES.LOGGED,
    });
    set((s) => ({ logs: [log, ...s.logs], cap: { ...s.cap, stage: 'grace', plate, conf, whitelisted: false, logId: log.id } }));
  }
  const setCapEdit = (val) => set((s) => ({ cap: { ...s.cap, editPlate: val } }));
  const confirmPlate = () => { const p = state.cap.editPlate; if (p && p.trim()) resolvePlate(p.toUpperCase(), 0.99); };
  const skipGrace = () => { const id = state.cap.logId; updateLog(id, { graceEndsAt: Date.now() - 1000 }); };
  // After grace + verification photo: logged -> pending_instruction
  function captureVerify() {
    const id = state.cap.logId; const log = findLog(id); if (!log) return;
    updateLog(id, { status: transition(log.status, STATES.PENDING_INSTRUCTION), verifiedAt: Date.now() });
    set((s) => ({ cap: { ...s.cap, stage: 'submitted' } }));
  }
  const captureReset = () => set({ cap: { stage: 'viewfinder', plate: null, conf: null, whitelisted: false, logId: null, editPlate: '' } });
  // From the submitted screen: open the reasonable-steps capture for this log.
  function beginReasonableSteps(logId) {
    beginLocating(logId);
    set((st) => ({ cap: { ...st.cap, stage: 'locating', logId } }));
  }

  // ---- reasonable-steps capture (§5) ---------------------------------------
  // pending_instruction -> locating_owner, creating the LocateOwnerRecord.
  function beginLocating(logId) {
    const log = findLog(logId); if (!log) return;
    const rec = createLocateOwnerRecord({
      compliance_log_id: logId,
      geo: { lat: state.property.lat, lng: state.property.lng },
      load_started_at: Date.now(),
    });
    set((s) => ({ locateRecords: { ...s.locateRecords, [rec.id]: rec } }));
    updateLog(logId, { status: transition(log.status, STATES.LOCATING_OWNER), locate_owner_record_id: rec.id });
  }
  function markLocateStep(logId, key) {
    const log = findLog(logId); const rec = locateFor(log); if (!rec) return;
    const updated = markStepDone(rec, key, rec.geo);
    set((s) => ({ locateRecords: { ...s.locateRecords, [rec.id]: updated } }));
  }
  function captureWindscreenPhoto(logId) {
    const log = findLog(logId); const rec = locateFor(log); if (!rec) return;
    set((s) => ({ locateRecords: { ...s.locateRecords, [rec.id]: { ...rec, windscreen_photo: { at: Date.now() } } } }));
  }
  // The elapsed-to-load boundary: before_load -> after_load.
  function completeLoad(logId) {
    const log = findLog(logId); const rec = locateFor(log); if (!rec) return;
    set((s) => ({ locateRecords: { ...s.locateRecords, [rec.id]: { ...rec, load_state: 'after_load', load_completed_at: Date.now() } } }));
  }
  // Finish reasonable steps: locating_owner -> located_steps_complete.
  function completeLocateSteps(logId) {
    const log = findLog(logId); const rec = locateFor(log); if (!rec) return;
    if (!rec.steps.every((s) => s.done) || !rec.windscreen_photo) return; // hard precondition
    set((s) => ({ locateRecords: { ...s.locateRecords, [rec.id]: { ...rec, completed: true } } }));
    updateLog(logId, { status: transition(log.status, STATES.LOCATED_STEPS_COMPLETE) });
  }
  // Persistent "owner returned" control — branch is determined ONLY by the load
  // boundary (before_load -> free, after_load -> on-site). The canonical
  // transition table validates it's reachable from the current state.
  function ownerReturned(logId) {
    const log = findLog(logId); const rec = locateFor(log); if (!log || !rec) return;
    const afterLoad = rec.load_state === 'after_load';
    const branch = afterLoad ? 'onsite_release' : 'free_release';
    const target = afterLoad ? STATES.OWNER_RETURNED_ONSITE_RELEASE : STATES.OWNER_RETURNED_FREE_RELEASE;
    if (!canTransition(log.status, target)) return;
    set((s) => ({ locateRecords: { ...s.locateRecords, [rec.id]: { ...rec, owner_returned: { at: Date.now(), branch } } } }));
    updateLog(logId, { status: transition(log.status, target) });
  }

  // ---- signage status (Addendum B §14.3) -----------------------------------
  function signageStatus() {
    return deriveSignageStatus({
      property: state.property, assets: state.assets, audits: state.signageAudits, now: state.now,
    });
  }

  // ---- dispatch (compound-gated) -------------------------------------------
  function gateFor(logId) {
    const log = findLog(logId);
    return evaluateDispatchGate({
      property: state.property,
      authorisation: state.authorisation,
      log,
      locateRecord: locateFor(log),
      signageStatus: signageStatus(),
    });
  }
  function dispatch(logId) {
    const log = findLog(logId); if (!log) return { ok: false, reason: 'no log' };
    const gate = gateFor(logId);
    if (!gate.canDispatch) return { ok: false, reason: 'gate_blocked', gate };
    if (!state.sigDrawn) return { ok: false, reason: 'no_signature' };
    updateLog(logId, { status: transition(log.status, STATES.DISPATCHED), dispatchedAt: Date.now() });
    return { ok: true };
  }
  // post-dispatch: capture proof of QPS notification -> qps_notified.
  function notifyQps(logId, init = {}) {
    const log = findLog(logId); if (!log || log.status !== STATES.DISPATCHED) return;
    const qps = createQpsNotification({ compliance_log_id: logId, ...init });
    set((s) => ({ qpsNotifications: { ...s.qpsNotifications, [qps.id]: qps } }));
    updateLog(logId, { status: transition(log.status, STATES.QPS_NOTIFIED), qps_notification_id: qps.id });
  }

  // ---- charges --------------------------------------------------------------
  function chargesFor(logId) {
    const log = findLog(logId);
    return assertNoForbiddenLines(computeCharges(log, locateFor(log)));
  }

  // ---- signage / gate inputs ------------------------------------------------
  const openSignage = () => set({ signageOpen: true });
  const closeSignage = () => set({ signageOpen: false });
  const uploadSlot = (key) => set((s) => ({ signage: { ...s.signage, [key]: true } }));
  const removeSlot = (key) => set((s) => ({ signage: { ...s.signage, [key]: false } }));
  const toggleCheck = (key) => set((s) => ({ signage: { ...s.signage, [key]: !s.signage[key] } }));
  // Recording a signage audit (replaces the old boolean verify). Requires both
  // evidence photos + the factual declaration. Sets next_due_at from the
  // property's operational cadence config (NOT hard-coded, NOT a legal figure).
  // `all_present_legible` is a FACTUAL finding — never a legal-adequacy claim.
  function confirmSignage() {
    const g = state.signage;
    if (!(g.bayEntry && g.perimeter && g.c1 && g.c2 && g.c3)) return;
    const t = Date.now();
    const cadenceMs = (state.property.audit_cadence_days || 90) * 86400000;
    const signAssets = state.assets.filter((a) => a.property_id === state.property.id && a.asset_type === ASSET_TYPE.SIGN);
    const audit = createSignageAudit({
      property_id: state.property.id,
      audited_by_user_id: state.authorisation.signatory_identity ? 'user_michael_staal' : null,
      audited_at: t,
      assets_checked: signAssets.map((a) => ({ asset_id: a.id, condition: a.status })),
      all_present_legible: true,
      photo_urls: ['evidence://audit/bay_entry', 'evidence://audit/perimeter'],
      next_due_at: t + cadenceMs,
      result: AUDIT_RESULT.PASS,
    });
    set((s) => ({ signageAudits: [audit, ...s.signageAudits], signageOpen: false, signage: { bayEntry: false, perimeter: false, c1: false, c2: false, c3: false } }));
  }
  // Asset condition change (e.g. a sign reported damaged) -> signage gate reacts.
  const markAssetStatus = (assetId, status) =>
    set((s) => ({ assets: s.assets.map((a) => (a.id === assetId ? { ...a, status } : a)) }));
  // Demo: expire the current audit so the gate goes overdue/amber.
  function expireSignageAudit() {
    const t = Date.now();
    set((s) => ({ signageAudits: s.signageAudits.map((a, i) => (i === 0 ? { ...a, next_due_at: t - 1000 } : a)) }));
  }

  // ---- kiosk ----------------------------------------------------------------
  const setKPlate = (val) => set((s) => ({ kiosk: { ...s.kiosk, plate: val } }));
  const setKPhone = (val) => set((s) => ({ kiosk: { ...s.kiosk, phone: val } }));
  const pickReason = (r) => set((s) => ({ kiosk: { ...s.kiosk, reason: r } }));
  function kioskSubmit() {
    const k = state.kiosk; if (!k.plate.trim()) return;
    const t = Date.now(); const plate = k.plate.toUpperCase(); const until = t + 2 * 3600000;
    const row = { id: 'k' + t, plate, holder: 'visitor', tenant: 'Front Desk Visitor', expiresAt: until };
    set((s) => ({ whitelist: [row, ...s.whitelist], kiosk: { ...s.kiosk, stage: 'receipt', lastPlate: plate, lastUntil: until } }));
  }
  const kioskReset = () => set((s) => ({ kiosk: { stage: 'form', plate: '', phone: '', reason: 'Appointment', lastPlate: s.kiosk.lastPlate, lastUntil: s.kiosk.lastUntil } }));

  // ---- nav / misc -----------------------------------------------------------
  const go = (screen) => set({ screen });
  const setDashVariant = (v) => set({ dashVariant: v });
  const selectLog = (id) => set({ selectedLogId: id, sigDrawn: false });
  const setSigDrawn = (v) => set({ sigDrawn: v });
  const tick = () => set({ now: Date.now() });

  return {
    get, subscribe,
    // derived helpers
    norm, findLog, locateFor, gateFor, chargesFor, signageStatus,
    authStatus: () => authorisationStatus(state.authorisation, state.now),
    // actions
    runScan, resolvePlate, setCapEdit, confirmPlate, skipGrace, captureVerify, captureReset, beginReasonableSteps,
    beginLocating, markLocateStep, captureWindscreenPhoto, completeLoad, completeLocateSteps, ownerReturned,
    dispatch, notifyQps,
    openSignage, closeSignage, uploadSlot, removeSlot, toggleCheck, confirmSignage, markAssetStatus, expireSignageAudit,
    setKPlate, setKPhone, pickReason, kioskSubmit, kioskReset,
    go, setDashVariant, selectLog, setSigDrawn, tick,
  };
}
