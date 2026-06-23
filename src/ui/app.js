// =============================================================================
// Allocated — UI (React via ESM + htm, no build step)
// -----------------------------------------------------------------------------
// Recreates the prototype's four surfaces + overlays on the spec's data model
// and guardrails. All legal content is read from src/legal + src/domain — there
// are NO hard-coded dollar caps, statutory section numbers, or form identifiers
// in this file (enforced by scripts/lint-legal-literals.mjs).
// =============================================================================

import { createElement, useEffect, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import htm from 'htm';

import { createStore } from '../store.js';
import { STATES, STATE_LABELS, isTerminal } from '../domain/states.js';
import { AUTHORISATION_STATUS } from '../domain/models.js';
import { evaluateDispatchGate } from '../domain/gate.js';
import { citation, blockedState, outstandingLegalInputs } from '../legal/guards.js';
import { formatCap, capsConfigured, capsProvenance } from '../domain/charges.js';
import { isMissing, DISPATCH_TOKEN_PLACEHOLDER } from '../legal/config.js';

const html = htm.bind(createElement);
const store = createStore();

// ---- palette ----------------------------------------------------------------
const C = {
  ink: '#16181D', ink2: '#0E0F13', brand: '#5B4BDB', brandTint: '#EEEBFB',
  surface: '#fff', appBg: '#F4F5F7', subtle: '#FAFAFB', border: '#E6E8EC',
  border2: '#EEF0F2', muted: '#8A9099', faint: '#9AA0A8',
  okFg: '#1E7A4D', okBg: '#EAF6EF', okDot: '#1E9E6A',
  warnFg: '#9A6212', warnBg: '#FBF1DD', warnDot: '#D98A1F',
  dangerFg: '#B23A2B', dangerBg: '#FBE9E5', dangerDot: '#D84A3A',
  mono: "'JetBrains Mono',monospace",
};

// ---- small helpers ----------------------------------------------------------
const clock = (ms) => { if (ms < 0) ms = 0; const s = Math.floor(ms / 1000); return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const fmtTime = (ms) => new Date(ms).toLocaleTimeString('en-AU', { hour: 'numeric', minute: '2-digit', hour12: true });
const fmtDT = (ms) => new Date(ms).toLocaleString('en-AU', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit', hour12: true });

function wlStatus(w, now) {
  if (w.expiresAt === null) return { label: 'Permanent', tone: 'ok' };
  if (w.expiresAt < now) return { label: 'Expired', tone: 'danger' };
  if (w.expiresAt - now < 10 * 60000) return { label: 'Expiring', tone: 'warn' };
  return { label: 'Active', tone: 'ok' };
}
function wlExpiry(w, now) {
  if (w.expiresAt === null) return 'No expiry';
  const d = w.expiresAt - now;
  if (d < 0) return `Expired ${Math.ceil(-d / 60000)}m ago`;
  const m = Math.ceil(d / 60000);
  return m < 60 ? `in ${m} min` : fmtTime(w.expiresAt);
}
const toneColors = { ok: { bg: C.okBg, fg: C.okFg, dot: C.okDot }, warn: { bg: C.warnBg, fg: C.warnFg, dot: C.warnDot }, danger: { bg: C.dangerBg, fg: C.dangerFg, dot: C.dangerDot } };

// ---- reusable bits ----------------------------------------------------------
const Pill = ({ tone, children }) => {
  const t = toneColors[tone] || toneColors.ok;
  return html`<span style=${{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11.5, fontWeight: 700, color: t.fg, background: t.bg, padding: '4px 9px', borderRadius: 20 }}><span style=${{ width: 6, height: 6, borderRadius: '50%', background: t.dot }}></span>${children}</span>`;
};

// A visible "Blocked: awaiting legal input — <item>" banner.
const LegalBlock = ({ slot, compact }) => {
  const b = blockedState(slot);
  if (!b) return null;
  return html`<div style=${{ background: C.warnBg, border: '1px solid #EFD9A8', borderRadius: 9, padding: compact ? '7px 10px' : '10px 12px', fontSize: compact ? 11 : 12, fontWeight: 600, color: C.warnFg, display: 'flex', gap: 8, alignItems: 'flex-start' }}>
    <span>⚠</span><div><div>${b.label}</div>${!compact && html`<div style=${{ fontWeight: 500, marginTop: 2, color: '#9A7430' }}>${b.detail}</div>`}</div>
  </div>`;
};

// A statutory citation, rendered ONLY when confirmed (else nothing).
const Citation = ({ k }) => {
  const c = citation(k);
  if (!c) return null;
  return html`<span style=${{ fontSize: 11, color: C.faint, fontFamily: C.mono }}>${c.provision}</span>`;
};

// =============================================================================
// Top bar + tabs
// =============================================================================
function TopBar({ s }) {
  return html`<div style=${{ height: 60, background: C.ink, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 22px', position: 'sticky', top: 0, zIndex: 40 }}>
    <div style=${{ display: 'flex', alignItems: 'center', gap: 11 }}>
      <div style=${{ width: 30, height: 30, borderRadius: 8, background: C.brand, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <span style=${{ color: '#fff', fontWeight: 800, fontSize: 16 }}>A</span>
      </div>
      <div style=${{ fontWeight: 800, fontSize: 17, letterSpacing: '-0.02em', color: '#fff' }}>Allocated</div>
      <div style=${{ width: 1, height: 20, background: '#33363D', margin: '0 4px' }}></div>
      <div style=${{ display: 'flex', alignItems: 'center', gap: 8, background: '#212329', border: '1px solid #2E3138', borderRadius: 9, padding: '6px 11px', color: '#E8EAED', fontSize: 13, fontWeight: 600 }}>
        <span style=${{ width: 7, height: 7, borderRadius: '50%', background: '#3FBF7F' }}></span>${s.property.name}
      </div>
    </div>
    <div style=${{ display: 'flex', alignItems: 'center', gap: 14 }}>
      <div style=${{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: '#7C8088', background: '#212329', border: '1px solid #2E3138', padding: '5px 10px', borderRadius: 7 }}>Tow Truck Act 2023 mode</div>
      <div style=${{ display: 'flex', alignItems: 'center', gap: 9 }}>
        <div style=${{ textAlign: 'right', lineHeight: 1.15 }}>
          <div style=${{ fontSize: 12.5, fontWeight: 700, color: '#fff' }}>Michael Staal</div>
          <div style=${{ fontSize: 10.5, color: '#7C8088' }}>Property Manager</div>
        </div>
        <div style=${{ width: 32, height: 32, borderRadius: '50%', background: 'linear-gradient(135deg,#5B4BDB,#8B6FE8)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 700, fontSize: 12.5 }}>MS</div>
      </div>
    </div>
  </div>`;
}

function Tabs({ s }) {
  const tabs = [
    { id: 'dashboard', label: 'Dashboard', sub: 'Manager · Desktop' },
    { id: 'capture', label: 'Field Capture', sub: 'Officer · Mobile' },
    { id: 'approvals', label: 'Approvals', sub: 'Occupier · Sign-off' },
    { id: 'kiosk', label: 'Kiosk', sub: 'Visitor · Tablet' },
  ];
  return html`<div style=${{ background: '#fff', borderBottom: `1px solid ${C.border}`, padding: '0 22px', display: 'flex', gap: 4, position: 'sticky', top: 60, zIndex: 39 }}>
    ${tabs.map((t) => html`<button key=${t.id} onClick=${() => store.go(t.id)} style=${{ position: 'relative', background: 'none', border: 'none', cursor: 'pointer', font: 'inherit', padding: '14px 16px 13px', display: 'flex', flexDirection: 'column', gap: 1, alignItems: 'flex-start' }}>
      <span style=${{ fontSize: 13.5, fontWeight: 700, color: s.screen === t.id ? C.ink : C.faint }}>${t.label}</span>
      <span style=${{ fontSize: 10.5, fontWeight: 500, color: '#A2A7AE' }}>${t.sub}</span>
      ${s.screen === t.id && html`<span style=${{ position: 'absolute', left: 12, right: 12, bottom: -1, height: 2.5, background: C.brand, borderRadius: 2 }}></span>`}
    </button>`)}
  </div>`;
}

// =============================================================================
// Compound dispatch gate — per-condition checklist (spec §2)
// =============================================================================
function GateChecklist({ gate, title = 'Compound dispatch gate' }) {
  return html`<div style=${{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 13, overflow: 'hidden' }}>
    <div style=${{ padding: '12px 16px', borderBottom: `1px solid ${C.border2}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <div style=${{ fontSize: 13.5, fontWeight: 800 }}>${title}</div>
      <span style=${{ fontSize: 11, fontWeight: 700, color: gate.canDispatch ? C.okFg : C.dangerFg, background: gate.canDispatch ? C.okBg : C.dangerBg, padding: '4px 9px', borderRadius: 20 }}>
        ${gate.canDispatch ? 'Dispatch enabled' : 'Dispatch disabled'}
      </span>
    </div>
    <div>
      ${gate.conditions.map((c) => html`<div key=${c.key} style=${{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 16px', borderBottom: `1px solid ${C.border2}` }}>
        <span style=${{ width: 18, height: 18, borderRadius: 5, flex: 'none', marginTop: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800, color: '#fff', background: c.met ? C.okDot : C.dangerDot }}>${c.met ? '✓' : '✕'}</span>
        <div>
          <div style=${{ fontSize: 12.5, fontWeight: 700, color: c.met ? C.ink : C.dangerFg }}>${c.label}</div>
          <div style=${{ fontSize: 11, color: C.muted, marginTop: 1 }}>${c.detail}</div>
        </div>
      </div>`)}
    </div>
    ${!gate.canDispatch && html`<div style=${{ padding: '10px 16px', background: C.warnBg, fontSize: 11.5, fontWeight: 600, color: C.warnFg }}>
      With today's legal inputs this gate cannot turn green — and that is the correct state. Dispatch is impossible until every condition is met.
    </div>`}
  </div>`;
}

// Accredited tow operator card. Caps come from config; none render while TODO.
function OperatorCard({ s }) {
  const prov = capsProvenance();
  return html`<div style=${{ background: C.ink, borderRadius: 14, padding: 16, color: '#fff' }}>
    <div style=${{ fontSize: 11, fontWeight: 600, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 9 }}>Accredited Tow Operator</div>
    <div style=${{ fontSize: 15, fontWeight: 800, marginBottom: 2 }}>${s.operator.name}</div>
    <div style=${{ fontSize: 11.5, color: C.muted, marginBottom: 13, fontFamily: C.mono }}>TMR Accreditation · ${s.operator.accreditation}</div>
    <div style=${{ borderTop: '1px solid #2C2F36', paddingTop: 11, display: 'flex', flexDirection: 'column', gap: 7 }}>
      ${[['Private property tow (cap)', 'tow'], ['On-site release (cap)', 'on_site_release'], ['Storage / day (cap)', 'storage_per_day']].map(([label, key]) => html`
        <div key=${key} style=${{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
          <span style=${{ color: C.muted }}>${label}</span>
          <span style=${{ fontFamily: C.mono, fontWeight: 600, color: capsConfigured() ? '#fff' : C.warnDot }}>${formatCap(key)}</span>
        </div>`)}
    </div>
    ${!capsConfigured() && html`<div style=${{ marginTop: 10 }}><${LegalBlock} slot="charge_caps" compact=${true} /></div>`}
    <div style=${{ marginTop: 11, fontSize: 10.5, color: '#6E727A', lineHeight: 1.45 }}>Fees collected off-platform at operator terminals. Allocated never issues fines or processes motorist payments.</div>
  </div>`;
}

// Signage & equipment bundle — asset register + audit status (Addendum B §14).
const ASSET_LABELS = { sign: 'Sign', anpr_camera: 'ANPR camera', boom_gate: 'Boom gate', bollard: 'Bollard', warning_light: 'Warning light', other: 'Other' };
const ASSET_TONE = { active: 'ok', damaged: 'danger', missing: 'danger', retired: 'warn' };
function SignagePanel({ s, sigStatus }) {
  const assets = s.assets.filter((a) => a.property_id === s.property.id);
  const stateTone = { pass: 'ok', none: 'warn', overdue: 'danger', remediation: 'danger' }[sigStatus.state] || 'warn';
  const firstSign = assets.find((a) => a.asset_type === 'sign');
  return html`<div style=${{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 14, overflow: 'hidden' }}>
    <div style=${{ padding: '14px 17px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: `1px solid ${C.border2}`, flexWrap: 'wrap', gap: 8 }}>
      <div>
        <div style=${{ fontSize: 14.5, fontWeight: 800 }}>Signage & equipment register</div>
        <div style=${{ fontSize: 11.5, color: C.muted, marginTop: 1 }}>Bundled product · ${assets.length} assets · re-verify every ${s.property.audit_cadence_days} days</div>
      </div>
      <div style=${{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <${Pill} tone=${stateTone}>Signage ${sigStatus.state}<//>
        ${sigStatus.nextDueAt && html`<span style=${{ fontSize: 11, color: C.muted, fontFamily: C.mono }}>next due ${new Date(sigStatus.nextDueAt).toLocaleDateString('en-AU', { day: '2-digit', month: 'short' })}</span>`}
      </div>
    </div>
    <div>
      ${assets.map((a) => html`<div key=${a.id} style=${{ display: 'grid', gridTemplateColumns: '120px 1fr 110px', padding: '10px 17px', borderBottom: '1px solid #F2F3F5', alignItems: 'center', gap: 10 }}>
        <div style=${{ fontSize: 12.5, fontWeight: 700 }}>${ASSET_LABELS[a.asset_type]}</div>
        <div style=${{ fontSize: 12, color: '#3A3E45' }}>${a.location_desc}</div>
        <div style=${{ display: 'flex', justifyContent: 'flex-end' }}><${Pill} tone=${ASSET_TONE[a.status] || 'ok'}>${a.status}<//></div>
      </div>`)}
    </div>
    <div style=${{ padding: '12px 17px', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', borderTop: `1px solid ${C.border2}`, background: C.subtle }}>
      ${firstSign && html`<button onClick=${() => store.markAssetStatus(firstSign.id, firstSign.status === 'damaged' ? 'active' : 'damaged')} style=${{ background: '#fff', border: `1px solid ${C.border}`, cursor: 'pointer', font: 'inherit', fontSize: 11.5, fontWeight: 700, padding: '7px 11px', borderRadius: 8, color: '#3A3E45' }}>${firstSign.status === 'damaged' ? 'Restore sign (demo)' : 'Report sign damaged (demo)'}</button>`}
      ${sigStatus.ok && html`<button onClick=${() => store.expireSignageAudit()} style=${{ background: '#fff', border: `1px solid ${C.border}`, cursor: 'pointer', font: 'inherit', fontSize: 11.5, fontWeight: 700, padding: '7px 11px', borderRadius: 8, color: '#3A3E45' }}>Fast-forward audit due (demo)</button>`}
      <button onClick=${() => store.openSignage()} style=${{ background: C.brand, color: '#fff', border: 'none', cursor: 'pointer', font: 'inherit', fontSize: 11.5, fontWeight: 700, padding: '7px 11px', borderRadius: 8 }}>Record signage audit</button>
    </div>
    <div style=${{ padding: '0 17px 14px' }}>
      <div style=${{ marginTop: 12 }}><${LegalBlock} slot="signage_adequacy" /></div>
      <div style=${{ marginTop: 8, fontSize: 11, color: C.muted, lineHeight: 1.5 }}>
        Audits record what an authorised person <strong>observed</strong> (present, legible, placed). They do not assert that signage is legally adequate — that is gated by the Signage adequacy legal input above.
      </div>
    </div>
  </div>`;
}

// =============================================================================
// Dashboard (spec §2 gate)
// =============================================================================
function Dashboard({ s }) {
  const now = s.now;
  const live = s.logs.filter((l) => !isTerminal(l.status) && l.status !== STATES.DISPATCHED);
  const overview = s.dashVariant === 'overview';
  const gateLog = store.findLog(s.selectedLogId) || s.logs[0];
  const sigStatus = store.signageStatus();
  const gate = evaluateDispatchGate({ property: s.property, authorisation: s.authorisation, log: gateLog, locateRecord: store.locateFor(gateLog), signageStatus: sigStatus });

  const metric = (label, value, sub, danger) => html`<div style=${{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 14, padding: '16px 17px' }}>
    <div style=${{ fontSize: 12, fontWeight: 600, color: C.muted, marginBottom: 8 }}>${label}</div>
    <div style=${{ fontSize: 28, fontWeight: 800, letterSpacing: '-0.03em', color: danger ? '#C0492F' : C.ink }}>${value}</div>
    <div style=${{ fontSize: 11.5, fontWeight: 600, marginTop: 4, color: danger ? '#C0492F' : C.muted }}>${sub}</div>
  </div>`;

  return html`<div style=${{ maxWidth: 1200, margin: '0 auto', padding: '24px 22px 60px' }}>
    <div style=${{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18, flexWrap: 'wrap', gap: 12 }}>
      <div>
        <div style=${{ fontSize: 21, fontWeight: 800, letterSpacing: '-0.02em' }}>Compliance Overview</div>
        <div style=${{ fontSize: 13, color: '#7C8088', marginTop: 1 }}>${s.property.name} · ${s.property.address}</div>
      </div>
      <div style=${{ display: 'flex', background: '#EDEEF1', borderRadius: 10, padding: 3, gap: 2 }}>
        ${[['overview', 'Overview'], ['ops', 'Live Ops']].map(([v, label]) => html`<button key=${v} onClick=${() => store.setDashVariant(v)} style=${{ border: 'none', cursor: 'pointer', font: 'inherit', fontSize: 12.5, fontWeight: 700, padding: '7px 14px', borderRadius: 8, background: s.dashVariant === v ? '#fff' : 'transparent', color: s.dashVariant === v ? C.ink : C.muted, boxShadow: s.dashVariant === v ? '0 1px 2px rgba(0,0,0,.08)' : 'none' }}>${label}</button>`)}
      </div>
    </div>

    <div style=${{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 14, marginBottom: 16 }}>
      ${metric('Active Properties', 1, sigStatus.ok ? 'Signage verified' : 'Signage ' + sigStatus.state)}
      ${metric('Allocated Bays', s.property.bays, `across ${s.property.tenancies} tenancies`)}
      ${metric('Violations in Progress', live.length, live.length ? 'needs review' : 'lot clear', live.length > 0)}
      ${metric('Completed Tows · 30d', 0, 'dispatch gated')}
    </div>

    <!-- Compound dispatch gate replaces the prototype's single signage banner -->
    <div style=${{ marginBottom: 16 }}>
      <${GateChecklist} gate=${gate} title=${`Compound dispatch gate · ${gateLog ? gateLog.plate : '—'}`} />
      <div style=${{ display: 'flex', gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
        <button onClick=${() => store.openSignage()} style=${{ background: C.ink, color: '#fff', border: 'none', cursor: 'pointer', font: 'inherit', fontSize: 12.5, fontWeight: 700, padding: '9px 15px', borderRadius: 9 }}>
          ${sigStatus.ok ? 'Re-verify signage' : 'Record signage audit'}
        </button>
        <div style=${{ flex: 1 }}></div>
      </div>
    </div>

    ${overview && html`<div style=${{ marginBottom: 16 }}><${SignagePanel} s=${s} sigStatus=${sigStatus} /></div>`}

    ${overview ? html`
    <div style=${{ display: 'grid', gridTemplateColumns: '1.9fr 1fr', gap: 16, alignItems: 'start' }}>
      <${WhitelistGrid} s=${s} now=${now} />
      <div style=${{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <${ViolationsList} s=${s} now=${now} />
        <${OperatorCard} s=${s} />
      </div>
    </div>` : html`
    <div style=${{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: 16, alignItems: 'start' }}>
      <${EnforcementBoard} s=${s} now=${now} />
      <div style=${{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <${WhitelistHealth} s=${s} now=${now} />
        <${OperatorCard} s=${s} />
      </div>
    </div>`}
  </div>`;
}

function WhitelistGrid({ s, now }) {
  const cols = '118px 84px 1fr 120px 104px';
  return html`<div style=${{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 14, overflow: 'hidden' }}>
    <div style=${{ padding: '14px 17px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: `1px solid ${C.border2}` }}>
      <div><div style=${{ fontSize: 14.5, fontWeight: 800 }}>Vehicle Whitelist</div><div style=${{ fontSize: 11.5, color: C.muted, marginTop: 1 }}>Live · ${s.whitelist.length} registered plates</div></div>
      <div style=${{ fontSize: 11, fontWeight: 700, color: C.brand, background: C.brandTint, padding: '5px 9px', borderRadius: 7, fontFamily: C.mono }}>indexed</div>
    </div>
    <div style=${{ display: 'grid', gridTemplateColumns: cols, padding: '9px 17px', background: C.subtle, borderBottom: `1px solid ${C.border2}`, fontSize: 10.5, fontWeight: 700, color: C.faint, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
      <div>Plate</div><div>Holder</div><div>Tenancy</div><div>Expiry</div><div style=${{ textAlign: 'right' }}>Status</div>
    </div>
    <div class="alc-scroll" style=${{ maxHeight: 330, overflowY: 'auto' }}>
      ${s.whitelist.map((w) => { const st = wlStatus(w, now); return html`<div key=${w.id} style=${{ display: 'grid', gridTemplateColumns: cols, padding: '11px 17px', borderBottom: '1px solid #F2F3F5', alignItems: 'center' }}>
        <div style=${{ fontFamily: C.mono, fontWeight: 700, fontSize: 13 }}>${w.plate}</div>
        <div><span style=${{ fontSize: 11, fontWeight: 600, color: w.holder === 'staff' ? C.brand : '#6E727A', background: w.holder === 'staff' ? C.brandTint : '#EEF0F2', padding: '3px 8px', borderRadius: 6 }}>${w.holder === 'staff' ? 'Staff' : 'Visitor'}</span></div>
        <div style=${{ fontSize: 12.5, color: '#3A3E45', fontWeight: 500 }}>${w.tenant}</div>
        <div style=${{ fontSize: 12, fontWeight: 600, color: st.tone === 'danger' ? C.dangerFg : (st.tone === 'warn' ? C.warnFg : '#6E727A') }}>${wlExpiry(w, now)}</div>
        <div style=${{ display: 'flex', justifyContent: 'flex-end' }}><${Pill} tone=${st.tone}>${st.label}<//></div>
      </div>`; })}
    </div>
  </div>`;
}

function logTimer(l, now) {
  if (l.status === STATES.DISPATCHED || l.status === STATES.QPS_NOTIFIED) return { label: STATE_LABELS[l.status], tone: 'ok' };
  if (isTerminal(l.status)) return { label: STATE_LABELS[l.status], tone: 'ok' };
  if (l.status === STATES.LOGGED) {
    const rem = (l.graceEndsAt || 0) - now;
    if (rem > 0) return { label: 'Grace ' + clock(rem), tone: 'warn' };
    return { label: 'Grace ended', tone: 'danger' };
  }
  return { label: STATE_LABELS[l.status], tone: 'warn' };
}

function ViolationsList({ s, now }) {
  const rows = s.logs.filter((l) => l.status !== STATES.QPS_NOTIFIED);
  return html`<div style=${{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 14, overflow: 'hidden' }}>
    <div style=${{ padding: '14px 16px', borderBottom: `1px solid ${C.border2}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      <div style=${{ fontSize: 14, fontWeight: 800 }}>Violations in Progress</div>
      <span style=${{ fontSize: 11, fontWeight: 700, color: C.dangerFg, background: C.dangerBg, padding: '3px 8px', borderRadius: 20 }}>${rows.filter((l) => !isTerminal(l.status) && l.status !== STATES.DISPATCHED).length} live</span>
    </div>
    ${rows.length ? rows.map((l) => { const t = logTimer(l, now); return html`<div key=${l.id} style=${{ padding: '13px 16px', borderBottom: '1px solid #F2F3F5' }}>
      <div style=${{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
        <div style=${{ fontFamily: C.mono, fontWeight: 700, fontSize: 14 }}>${l.plate}</div>
        <span style=${{ fontSize: 11, fontWeight: 700, color: toneColors[t.tone].fg }}>${t.label}</span>
      </div>
      <div style=${{ fontSize: 11.5, color: C.muted, marginBottom: 9 }}>${l.make} · ${l.bay}</div>
      <button onClick=${() => { store.selectLog(l.id); store.go('approvals'); }} style=${{ width: '100%', background: C.ink, color: '#fff', border: 'none', cursor: 'pointer', font: 'inherit', fontSize: 12, fontWeight: 700, padding: 8, borderRadius: 8 }}>Review instruction</button>
    </div>`; }) : html`<div style=${{ padding: '26px 16px', textAlign: 'center', fontSize: 12.5, color: C.faint }}>No active violations. Clear lot.</div>`}
  </div>`;
}

function EnforcementBoard({ s, now }) {
  const rows = s.logs.filter((l) => l.status !== STATES.QPS_NOTIFIED);
  return html`<div>
    <div style=${{ fontSize: 12.5, fontWeight: 700, color: C.muted, marginBottom: 11, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Live enforcement board</div>
    ${rows.length ? html`<div style=${{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 14 }}>
      ${rows.map((l) => { const t = logTimer(l, now); const tc = toneColors[t.tone]; return html`<div key=${l.id} style=${{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 14, padding: 16, borderTop: `3px solid ${tc.dot}` }}>
        <div style=${{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <div style=${{ fontFamily: C.mono, fontWeight: 700, fontSize: 16 }}>${l.plate}</div>
          <${Pill} tone=${t.tone}>${t.label}<//>
        </div>
        <div style=${{ fontSize: 11.5, color: C.muted, marginBottom: 11 }}>${l.make} · ${l.bay}</div>
        <button onClick=${() => { store.selectLog(l.id); store.go('approvals'); }} style=${{ width: '100%', background: C.ink, color: '#fff', border: 'none', cursor: 'pointer', font: 'inherit', fontSize: 12.5, fontWeight: 700, padding: 9, borderRadius: 9 }}>Review instruction</button>
      </div>`; })}
    </div>` : html`<div style=${{ background: '#fff', border: '1px dashed #D6D9DE', borderRadius: 14, padding: 44, textAlign: 'center', color: C.faint, fontSize: 13, fontWeight: 500 }}>No active violations — the lot is clear.</div>`}
  </div>`;
}

function WhitelistHealth({ s, now }) {
  const count = (tone) => s.whitelist.filter((w) => wlStatus(w, now).tone === tone).length;
  return html`<div style=${{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 14, padding: 16 }}>
    <div style=${{ fontSize: 12.5, fontWeight: 800, marginBottom: 11 }}>Whitelist health</div>
    ${[['Active', 'ok'], ['Expiring < 10 min', 'warn'], ['Expired', 'danger']].map(([label, tone]) => html`<div key=${tone} style=${{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 }}>
      <span style=${{ fontSize: 12, color: '#3A3E45', display: 'flex', alignItems: 'center', gap: 7 }}><span style=${{ width: 7, height: 7, borderRadius: '50%', background: toneColors[tone].dot }}></span>${label}</span>
      <span style=${{ fontFamily: C.mono, fontWeight: 700, fontSize: 13 }}>${count(tone)}</span>
    </div>`)}
  </div>`;
}

// =============================================================================
// Field Capture (mobile) — incl. reasonable-steps capture (spec §5)
// =============================================================================
function FieldCapture({ s }) {
  const cap = s.cap;
  return html`<div style=${{ background: 'radial-gradient(circle at 50% 0%,#EEF0F3,#E4E6EA)', minHeight: 'calc(100vh - 96px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '34px 20px 50px', gap: 40, flexWrap: 'wrap' }}>
    <div style=${{ width: 372, height: 760, background: '#0C0D10', borderRadius: 46, padding: 11, boxShadow: '0 30px 70px -20px rgba(20,22,28,.5)', flex: 'none' }}>
      <div style=${{ width: '100%', height: '100%', background: '#0E0F13', borderRadius: 36, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        <div style=${{ height: 38, display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 24px', color: '#fff', flex: 'none' }}>
          <span style=${{ fontSize: 12.5, fontWeight: 700, fontFamily: C.mono }}>9:51</span><span style=${{ fontSize: 10 }}>Allocated Field</span>
        </div>
        ${cap.stage === 'viewfinder' && html`<${CapViewfinder} />`}
        ${cap.stage === 'scanning' && html`<${CapScanning} />`}
        ${cap.stage === 'confirm' && html`<${CapConfirm} cap=${cap} />`}
        ${cap.stage === 'clear' && html`<${CapClear} cap=${cap} />`}
        ${cap.stage === 'grace' && html`<${CapGrace} s=${s} cap=${cap} />`}
        ${cap.stage === 'submitted' && html`<${CapSubmitted} cap=${cap} />`}
        ${cap.stage === 'locating' && html`<${LocatePanel} s=${s} cap=${cap} />`}
      </div>
    </div>
    <div style=${{ width: 300, flex: 'none', paddingTop: 8 }}>
      <div style=${{ fontSize: 11, fontWeight: 700, color: C.faint, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 12 }}>Field capture workflow</div>
      ${[
        ['1', 'Capture & OCR', 'Read the plate, normalise to uppercase, strip spaces.'],
        ['2', 'Whitelist check', 'Match against active registrations in real time.'],
        ['3', 'Grace countdown', 'Statutory wait before any enforcement step.'],
        ['4', 'Verification photo', 'Confirm the vehicle is still present after grace.'],
        ['5', 'Reasonable steps', 'Geo + time-stamped locate-owner record before any dispatch.'],
      ].map(([n, title, desc]) => html`<div key=${n} style=${{ display: 'flex', gap: 12, marginBottom: 16 }}>
        <div style=${{ width: 26, height: 26, borderRadius: 8, background: '#F2F3F5', color: C.faint, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 12, flex: 'none', fontFamily: C.mono }}>${n}</div>
        <div><div style=${{ fontSize: 13, fontWeight: 700, color: '#3A3E45' }}>${title}</div><div style=${{ fontSize: 11.5, color: C.muted, marginTop: 1, lineHeight: 1.45 }}>${desc}</div></div>
      </div>`)}
      <div style=${{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 12, padding: '13px 14px', marginTop: 6 }}>
        <div style=${{ fontSize: 11.5, fontWeight: 700, marginBottom: 5 }}>Geofenced logging</div>
        <div style=${{ fontSize: 11, color: C.muted, lineHeight: 1.5 }}>Capture is rejected if the device is more than 50 m outside the registered property boundary, preventing fraudulent logs.</div>
      </div>
    </div>
  </div>`;
}

const CapViewfinder = () => html`<div style=${{ flex: 1, position: 'relative', background: 'linear-gradient(160deg,#2A2D34,#16181C)', display: 'flex', flexDirection: 'column' }}>
  <div style=${{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '0 28px' }}>
    <div style=${{ fontSize: 12, color: '#A7ACB4', fontWeight: 600, marginBottom: 18, textAlign: 'center' }}>Align the number plate within the frame</div>
    <div style=${{ width: 240, height: 104, borderRadius: 12, position: 'relative', background: 'rgba(255,255,255,.02)', border: '1px solid rgba(91,75,219,.4)', overflow: 'hidden' }}>
      <div style=${{ position: 'absolute', left: 8, right: 8, top: '50%', height: 2, background: 'linear-gradient(90deg,transparent,#5B4BDB,transparent)', animation: 'alc-scan 1.8s ease-in-out infinite alternate' }}></div>
    </div>
    <div style=${{ marginTop: 30, display: 'flex', alignItems: 'center', gap: 7, background: 'rgba(255,255,255,.07)', padding: '7px 13px', borderRadius: 20 }}>
      <span style=${{ width: 9, height: 9, borderRadius: '50%', background: '#3FBF7F' }}></span><span style=${{ fontSize: 11, color: '#C9CDD3', fontWeight: 600 }}>Within property geofence · 12 m</span>
    </div>
  </div>
  <div style=${{ flex: 'none', padding: '18px 24px 26px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
    <button onClick=${() => store.runScan('418 GTR', 0.96)} style=${{ width: 74, height: 74, borderRadius: '50%', border: '4px solid rgba(255,255,255,.85)', background: '#fff', cursor: 'pointer' }}>
      <div style=${{ width: 56, height: 56, borderRadius: '50%', background: C.brand, margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontWeight: 700 }}>◉</div>
    </button>
    <div style=${{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
      <button onClick=${() => store.runScan('549 TKP', 0.97)} style=${{ background: 'none', border: 'none', cursor: 'pointer', color: C.muted, font: 'inherit', fontSize: 11.5, fontWeight: 600, textDecoration: 'underline' }}>Demo: scan a registered vehicle</button>
      <button onClick=${() => store.runScan('8BN 4OJ', 0.71)} style=${{ background: 'none', border: 'none', cursor: 'pointer', color: C.muted, font: 'inherit', fontSize: 11.5, fontWeight: 600, textDecoration: 'underline' }}>Demo: low-confidence read</button>
    </div>
  </div>
</div>`;

const CapScanning = () => html`<div style=${{ flex: 1, background: '#16181C', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 22 }}>
  <div style=${{ width: 54, height: 54, border: '4px solid #2C2F36', borderTopColor: C.brand, borderRadius: '50%', animation: 'alc-spin .8s linear infinite' }}></div>
  <div style=${{ textAlign: 'center' }}><div style=${{ fontSize: 15, fontWeight: 700, color: '#fff' }}>Reading plate…</div><div style=${{ fontSize: 11.5, color: C.muted, marginTop: 3, fontFamily: C.mono }}>OCR · AU alpha-numeric model</div></div>
</div>`;

const CapConfirm = ({ cap }) => html`<div style=${{ flex: 1, background: '#16181C', display: 'flex', flexDirection: 'column', padding: '22px 24px 24px', animation: 'alc-rise .35s ease' }}>
  <span style=${{ alignSelf: 'flex-start', fontSize: 11, fontWeight: 700, color: C.warnDot, background: 'rgba(217,138,31,.16)', padding: '4px 9px', borderRadius: 6, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 16 }}>Low OCR confidence</span>
  <div style=${{ fontSize: 12.5, color: '#A7ACB4', lineHeight: 1.5, marginBottom: 16 }}>The plate couldn't be read with certainty. Correct the characters before continuing — no log is created from an unverified read.</div>
  <label style=${{ fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8, display: 'block' }}>Detected plate · ${Math.round((cap.conf || 0) * 100)}% confidence</label>
  <input value=${cap.editPlate} onInput=${(e) => store.setCapEdit(e.target.value)} style=${{ width: '100%', fontFamily: C.mono, fontSize: 26, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', textAlign: 'center', padding: 14, border: '1.5px solid #33363D', borderRadius: 12, outline: 'none', background: '#1C1E24', color: '#fff', marginBottom: 'auto' }} />
  <div style=${{ display: 'flex', gap: 10, marginTop: 18 }}>
    <button onClick=${() => store.captureReset()} style=${{ background: '#26282E', color: C.faint, border: '1px solid #33363D', cursor: 'pointer', font: 'inherit', fontSize: 13, fontWeight: 700, padding: '14px 20px', borderRadius: 12 }}>Rescan</button>
    <button onClick=${() => store.confirmPlate()} style=${{ flex: 1, background: C.brand, color: '#fff', border: 'none', cursor: 'pointer', font: 'inherit', fontSize: 13.5, fontWeight: 700, padding: 14, borderRadius: 12 }}>Confirm plate & continue</button>
  </div>
</div>`;

const CapClear = ({ cap }) => html`<div style=${{ flex: 1, background: 'linear-gradient(170deg,#10331F,#0E0F13)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '0 30px', textAlign: 'center', animation: 'alc-rise .35s ease' }}>
  <div style=${{ width: 60, height: 60, borderRadius: '50%', background: '#3FBF7F', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0E2D1B', fontSize: 30, marginBottom: 20 }}>✓</div>
  <div style=${{ fontSize: 13, fontWeight: 700, color: '#3FBF7F', letterSpacing: '0.04em', textTransform: 'uppercase' }}>Whitelisted · Clear</div>
  <div style=${{ fontFamily: C.mono, fontSize: 32, fontWeight: 700, color: '#fff', margin: '10px 0 4px' }}>${cap.plate}</div>
  <div style=${{ fontSize: 12.5, color: C.muted }}>Active registration found · ${Math.round((cap.conf || 0) * 100)}% OCR confidence</div>
  <div style=${{ fontSize: 12, color: '#7C8088', marginTop: 6 }}>No further action required.</div>
  <button onClick=${() => store.captureReset()} style=${{ marginTop: 30, background: '#fff', color: C.ink, border: 'none', cursor: 'pointer', font: 'inherit', fontSize: 13.5, fontWeight: 700, padding: '13px 30px', borderRadius: 12 }}>Scan next vehicle</button>
</div>`;

function CapGrace({ s, cap }) {
  const log = store.findLog(cap.logId);
  const rem = log ? (log.graceEndsAt - s.now) : 0;
  const ended = rem <= 0;
  const deg = log ? 360 * Math.min(1, Math.max(0, rem) / (log.graceMin * 60000)) : 0;
  return html`<div style=${{ flex: 1, background: '#16181C', display: 'flex', flexDirection: 'column', padding: '22px 24px 24px', animation: 'alc-rise .35s ease' }}>
    <span style=${{ alignSelf: 'flex-start', fontSize: 11, fontWeight: 700, color: C.warnDot, background: 'rgba(217,138,31,.16)', padding: '4px 9px', borderRadius: 6, textTransform: 'uppercase', marginBottom: 18 }}>Unregistered · logged</span>
    <div style=${{ fontFamily: C.mono, fontSize: 30, fontWeight: 700, color: '#fff' }}>${cap.plate}</div>
    <div style=${{ fontSize: 12, color: C.muted, marginTop: 4 }}>${Math.round((cap.conf || 0) * 100)}% OCR confidence · Visitor Bay 14</div>
    <div style=${{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <div style=${{ width: 168, height: 168, borderRadius: '50%', background: `conic-gradient(${C.warnDot} ${deg}deg, #26282E 0)`, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <div style=${{ width: 140, height: 140, borderRadius: '50%', background: '#16181C', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <span style=${{ fontSize: 10.5, color: C.muted, fontWeight: 600, textTransform: 'uppercase' }}>${ended ? 'Grace ended' : 'Grace remaining'}</span>
          <span style=${{ fontFamily: C.mono, fontSize: 38, fontWeight: 700, color: ended ? '#E8836A' : '#fff' }}>${ended ? '00:00' : clock(rem)}</span>
        </div>
      </div>
    </div>
    <div style=${{ background: '#1C1E24', borderRadius: 12, padding: '12px 14px', marginBottom: 14, fontSize: 11.5, color: '#A7ACB4', lineHeight: 1.5 }}>A statutory grace period must elapse before any enforcement step. The vehicle is monitored — no action is taken automatically.</div>
    ${ended
      ? html`<button onClick=${() => store.captureVerify()} style=${{ background: C.brand, color: '#fff', border: 'none', cursor: 'pointer', font: 'inherit', fontSize: 13.5, fontWeight: 700, padding: 14, borderRadius: 12 }}>Capture verification photo</button>`
      : html`<button onClick=${() => store.skipGrace()} style=${{ background: '#26282E', color: C.faint, border: '1px solid #33363D', cursor: 'pointer', font: 'inherit', fontSize: 12.5, fontWeight: 700, padding: 13, borderRadius: 12 }}>Fast-forward grace (demo)</button>`}
  </div>`;
}

function CapSubmitted({ cap }) {
  return html`<div style=${{ flex: 1, background: 'linear-gradient(170deg,#1C1B33,#0E0F13)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '0 30px', textAlign: 'center', animation: 'alc-rise .35s ease' }}>
    <div style=${{ width: 56, height: 56, borderRadius: '50%', background: C.brand, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 26, marginBottom: 20 }}>◉</div>
    <div style=${{ fontSize: 13, fontWeight: 700, color: '#A99BF0', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Compliance package compiled</div>
    <div style=${{ fontFamily: C.mono, fontSize: 26, fontWeight: 700, color: '#fff', margin: '10px 0' }}>${cap.plate}</div>
    <div style=${{ fontSize: 12.5, color: C.muted, lineHeight: 1.5, maxWidth: 240 }}>Initial + verification photos and geo-metadata were sent to an Authorised Occupier. Reasonable steps (locate owner) must still be completed before any dispatch.</div>
    <div style=${{ background: 'rgba(255,255,255,.06)', borderRadius: 10, padding: '9px 14px', marginTop: 18, fontSize: 11.5, color: '#C9CDD3', fontWeight: 600 }}>Status: Pending instruction · no tow dispatched</div>
    <div style=${{ display: 'flex', gap: 10, marginTop: 26 }}>
      <button onClick=${() => store.captureReset()} style=${{ background: 'rgba(255,255,255,.1)', color: '#fff', border: 'none', cursor: 'pointer', font: 'inherit', fontSize: 13, fontWeight: 700, padding: '12px 18px', borderRadius: 11 }}>Scan next</button>
      <button onClick=${() => store.beginReasonableSteps(cap.logId)} style=${{ background: '#fff', color: C.ink, border: 'none', cursor: 'pointer', font: 'inherit', fontSize: 13, fontWeight: 700, padding: '12px 18px', borderRadius: 11 }}>Begin reasonable steps →</button>
    </div>
  </div>`;
}

// Reasonable-steps capture panel (spec §5) — driver-side LocateOwnerRecord flow.
function LocatePanel({ s, cap }) {
  const log = store.findLog(cap.logId);
  const rec = store.locateFor(log);
  if (!log || !rec) return html`<div style=${{ flex: 1, background: '#16181C', color: '#fff', padding: 24 }}>No record.</div>`;
  const allSteps = rec.steps.every((st) => st.done);
  const terminal = isTerminal(log.status);
  const boundary = blockedState('reasonable_steps_sufficiency');
  return html`<div class="alc-scroll" style=${{ flex: 1, background: '#16181C', display: 'flex', flexDirection: 'column', padding: '20px 22px', overflowY: 'auto' }}>
    <span style=${{ alignSelf: 'flex-start', fontSize: 11, fontWeight: 700, color: C.brand, background: 'rgba(91,75,219,.16)', padding: '4px 9px', borderRadius: 6, textTransform: 'uppercase', marginBottom: 12 }}>Reasonable steps · locate owner</span>
    <div style=${{ fontFamily: C.mono, fontSize: 22, fontWeight: 700, color: '#fff' }}>${log.plate}</div>
    <div style=${{ fontSize: 11.5, color: C.muted, marginBottom: 4 }}>${STATE_LABELS[log.status]} · ${log.bay}</div>
    <div style=${{ fontSize: 10.5, color: '#6E727A', fontFamily: C.mono, marginBottom: 16 }}>geo ${rec.geo ? `${rec.geo.lat}, ${rec.geo.lng}` : '—'} · started ${fmtTime(rec.started_at)}</div>

    ${rec.steps.map((st) => html`<button key=${st.key} disabled=${st.done || terminal} onClick=${() => store.markLocateStep(log.id, st.key)} style=${{ display: 'flex', gap: 11, alignItems: 'center', textAlign: 'left', background: '#1C1E24', border: '1px solid #2C2F36', borderRadius: 10, padding: '11px 12px', marginBottom: 8, cursor: st.done || terminal ? 'default' : 'pointer', font: 'inherit' }}>
      <span style=${{ width: 20, height: 20, borderRadius: 5, flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800, color: '#fff', background: st.done ? C.okDot : '#33363D' }}>${st.done ? '✓' : ''}</span>
      <div><div style=${{ fontSize: 12.5, fontWeight: 600, color: '#E8EAED' }}>${st.label}</div>${st.done && html`<div style=${{ fontSize: 10, color: C.muted, fontFamily: C.mono }}>${fmtTime(st.at)} · geo logged</div>`}</div>
    </button>`)}

    <button disabled=${!!rec.windscreen_photo || terminal} onClick=${() => store.captureWindscreenPhoto(log.id)} style=${{ background: rec.windscreen_photo ? '#1C2A20' : '#26282E', color: rec.windscreen_photo ? '#7FD0A4' : '#C9CDD3', border: '1px solid #33363D', cursor: rec.windscreen_photo || terminal ? 'default' : 'pointer', font: 'inherit', fontSize: 12.5, fontWeight: 700, padding: 12, borderRadius: 10, marginBottom: 12 }}>
      ${rec.windscreen_photo ? '✓ Windscreen / dash photo captured' : 'Capture windscreen / dash photo'}
    </button>

    <div style=${{ background: '#1C1E24', border: '1px solid #2C2F36', borderRadius: 10, padding: '11px 12px', marginBottom: 12 }}>
      <div style=${{ fontSize: 10.5, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 6 }}>Load / secure boundary</div>
      <div style=${{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style=${{ fontSize: 12.5, fontWeight: 700, color: rec.load_state === 'after_load' ? '#E8836A' : '#7FD0A4' }}>${rec.load_state === 'after_load' ? 'After load (secured)' : 'Before load (loading)'}</span>
        ${!terminal && rec.load_state === 'before_load' && html`<button onClick=${() => store.completeLoad(log.id)} style=${{ background: '#33363D', color: '#E8EAED', border: 'none', cursor: 'pointer', font: 'inherit', fontSize: 11, fontWeight: 700, padding: '6px 10px', borderRadius: 7 }}>Mark loaded</button>`}
      </div>
      <div style=${{ marginTop: 8 }}>${boundary ? html`<${LegalBlock} slot="reasonable_steps_sufficiency" compact=${true} />` : ''}</div>
    </div>

    ${!terminal && html`<button disabled=${!(allSteps && rec.windscreen_photo)} onClick=${() => store.completeLocateSteps(log.id)} style=${{ background: allSteps && rec.windscreen_photo ? C.brand : '#33363D', color: allSteps && rec.windscreen_photo ? '#fff' : C.faint, border: 'none', cursor: allSteps && rec.windscreen_photo ? 'pointer' : 'not-allowed', font: 'inherit', fontSize: 13, fontWeight: 700, padding: 13, borderRadius: 11, marginBottom: 10 }}>Complete reasonable steps</button>`}

    ${!terminal && html`<button onClick=${() => store.ownerReturned(log.id)} style=${{ background: '#2A2233', color: '#E0B8F0', border: '1px solid #4A3A55', cursor: 'pointer', font: 'inherit', fontSize: 12.5, fontWeight: 700, padding: 13, borderRadius: 11, marginBottom: 10 }}>
      Owner returned → ${rec.load_state === 'after_load' ? 'on-site release' : 'free release (no charge)'}
    </button>`}

    ${terminal && html`<div style=${{ background: C.okBg, color: C.okFg, borderRadius: 10, padding: 12, fontSize: 12.5, fontWeight: 700, textAlign: 'center', marginBottom: 10 }}>${STATE_LABELS[log.status]}</div>`}

    <button onClick=${() => store.captureReset()} style=${{ background: 'rgba(255,255,255,.1)', color: '#fff', border: 'none', cursor: 'pointer', font: 'inherit', fontSize: 12.5, fontWeight: 700, padding: 11, borderRadius: 10 }}>Back to scanner</button>
  </div>`;
}

// =============================================================================
// Approvals — reframed as operational INSTRUCTION under a standing consent (§4)
// =============================================================================
function Approvals({ s }) {
  const queue = s.logs.filter((l) => [STATES.PENDING_INSTRUCTION, STATES.LOCATING_OWNER, STATES.LOCATED_STEPS_COMPLETE, STATES.DISPATCHED, STATES.QPS_NOTIFIED].includes(l.status));
  const log = store.findLog(s.selectedLogId);
  const showLog = log && queue.includes(log) ? log : null;

  return html`<div style=${{ maxWidth: 1200, margin: '0 auto', padding: '24px 22px 60px' }}>
    <div style=${{ marginBottom: 18 }}>
      <div style=${{ fontSize: 21, fontWeight: 800, letterSpacing: '-0.02em' }}>Dispatch Instruction · Human-in-the-Loop</div>
      <div style=${{ fontSize: 13, color: '#7C8088', marginTop: 1 }}>An operational instruction issued under an existing standing authorisation — not a fresh legal authorisation.</div>
    </div>
    <div style=${{ display: 'grid', gridTemplateColumns: '288px 1fr', gap: 18, alignItems: 'start' }}>
      <div style=${{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 14, overflow: 'hidden' }}>
        <div style=${{ padding: '13px 15px', borderBottom: `1px solid ${C.border2}`, fontSize: 13, fontWeight: 800 }}>Instruction queue</div>
        ${queue.length ? queue.map((l) => { const sel = l.id === s.selectedLogId; const disp = l.status === STATES.DISPATCHED || l.status === STATES.QPS_NOTIFIED; return html`<button key=${l.id} onClick=${() => store.selectLog(l.id)} style=${{ width: '100%', textAlign: 'left', border: 'none', borderBottom: '1px solid #F2F3F5', cursor: 'pointer', font: 'inherit', background: sel ? '#F6F5FE' : '#fff', padding: '13px 15px', borderLeft: `3px solid ${sel ? C.brand : 'transparent'}` }}>
          <div style=${{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 3 }}>
            <span style=${{ fontFamily: C.mono, fontWeight: 700, fontSize: 14 }}>${l.plate}</span>
            <span style=${{ fontSize: 10, fontWeight: 700, color: disp ? C.brand : C.warnFg, background: disp ? C.brandTint : C.warnBg, padding: '3px 7px', borderRadius: 5 }}>${STATE_LABELS[l.status]}</span>
          </div>
          <div style=${{ fontSize: 11.5, color: C.muted }}>${l.bay}</div>
        </button>`; }) : html`<div style=${{ padding: '30px 16px', textAlign: 'center', fontSize: 12.5, color: C.faint }}>No pending instructions.</div>`}
      </div>
      ${showLog ? html`<${ApprovalDetail} s=${s} log=${showLog} />` : html`<div style=${{ background: '#fff', border: '1px dashed #D6D9DE', borderRadius: 14, padding: 60, textAlign: 'center', color: C.faint, fontSize: 13.5, fontWeight: 500 }}>Select an item from the instruction queue.</div>`}
    </div>
  </div>`;
}

function ApprovalDetail({ s, log }) {
  const auth = s.authorisation;
  const authStat = store.authStatus();
  const gate = evaluateDispatchGate({ property: s.property, authorisation: auth, log, locateRecord: store.locateFor(log), signageStatus: store.signageStatus() });
  const charges = store.chargesFor(log.id);
  const dispatched = log.status === STATES.DISPATCHED || log.status === STATES.QPS_NOTIFIED;

  const fields = [
    ['Property', s.property.name],
    ['Address', s.property.address],
    ['Requesting tenancy', log.tenant],
    ['Vehicle', log.make],
    ['Bay location', log.bay],
    ['Plate (normalised)', store.norm(log.plate)],
    ['OCR confidence', log.ocr ? Math.round(log.ocr * 100) + '%' : '—'],
  ];

  return html`<div style=${{ background: '#fff', border: `1px solid ${C.border}`, borderRadius: 14, overflow: 'hidden' }}>
    <div style=${{ padding: '16px 20px', borderBottom: `1px solid ${C.border2}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
      <div>
        <div style=${{ fontSize: 11, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Compliance package</div>
        <div style=${{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 5 }}><span style=${{ fontFamily: C.mono, fontWeight: 700, fontSize: 22 }}>${log.plate}</span><span style=${{ fontSize: 12, color: C.muted }}>${log.make}</span></div>
      </div>
      <span style=${{ fontSize: 11.5, fontWeight: 700, color: dispatched ? C.brand : C.warnFg, background: dispatched ? C.brandTint : C.warnBg, padding: '6px 12px', borderRadius: 20 }}>${STATE_LABELS[log.status]}</span>
    </div>

    <div style=${{ padding: '18px 20px' }}>
      <!-- Standing authorisation + consent reference (spec §4) -->
      <div style=${{ border: `1px solid ${C.border2}`, borderRadius: 11, padding: 14, marginBottom: 16, background: C.subtle }}>
        <div style=${{ fontSize: 12, fontWeight: 800, marginBottom: 8 }}>Standing authorisation</div>
        <div style=${{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12 }}>
          <div style=${{ display: 'flex', justifyContent: 'space-between' }}><span style=${{ color: C.muted }}>Authorisation ID</span><span style=${{ fontFamily: C.mono, fontWeight: 600 }}>${auth.id}</span></div>
          <div style=${{ display: 'flex', justifyContent: 'space-between' }}><span style=${{ color: C.muted }}>Signatory</span><span style=${{ fontWeight: 600 }}>${auth.signatory_identity ? `${auth.signatory_identity.name} · ${auth.signatory_identity.role}` : '—'}</span></div>
          <div style=${{ display: 'flex', justifyContent: 'space-between' }}><span style=${{ color: C.muted }}>Status</span><span style=${{ fontWeight: 700, color: authStat === AUTHORISATION_STATUS.ACTIVE ? C.okFg : C.warnFg }}>${authStat.replace(/_/g, ' ')}</span></div>
        </div>
        <div style=${{ marginTop: 10 }}>
          ${isMissing(log.consent_reference)
            ? html`<${LegalBlock} slot="towing_consent_form" compact=${true} />`
            : html`<div style=${{ fontSize: 12, color: C.okFg }}>Consent reference: ${log.consent_reference}</div>`}
        </div>
        <div style=${{ marginTop: 8, fontSize: 11, color: C.muted, lineHeight: 1.5 }}>The signature below records an operational instruction under this standing authorisation. It is not a fresh legal authorisation.</div>
      </div>

      <!-- evidence photos -->
      <div style=${{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 16 }}>
        ${[['Initial log photo', log.detectedAt], ['Post-grace verification', log.verifiedAt]].map(([label, ts], i) => html`<div key=${i} style=${{ aspectRatio: '4/3', borderRadius: 11, background: 'repeating-linear-gradient(135deg,#23262C,#23262C 11px,#272A31 11px,#272A31 22px)', position: 'relative', overflow: 'hidden', display: 'flex', alignItems: 'flex-end' }}>
          <div style=${{ position: 'absolute', top: 9, left: 9, background: 'rgba(0,0,0,.5)', color: '#fff', fontSize: 9.5, fontWeight: 600, fontFamily: C.mono, padding: '3px 7px', borderRadius: 5 }}>${ts ? fmtDT(ts) : 'pending'}</div>
          <div style=${{ width: '100%', background: 'linear-gradient(transparent,rgba(0,0,0,.55))', padding: 9, color: '#fff', fontSize: 10.5, fontWeight: 600 }}>${label}</div>
        </div>`)}
      </div>

      <!-- data + compound gate -->
      <div style=${{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 14, marginBottom: 16, alignItems: 'start' }}>
        <div style=${{ border: `1px solid ${C.border2}`, borderRadius: 11, overflow: 'hidden' }}>
          ${fields.map(([k, v], i) => html`<div key=${i} style=${{ display: 'flex', justifyContent: 'space-between', padding: '10px 13px', borderBottom: '1px solid #F4F5F6', gap: 14 }}>
            <span style=${{ fontSize: 12, color: C.muted, fontWeight: 500 }}>${k}</span>
            <span style=${{ fontSize: 12, color: C.ink, fontWeight: 600, textAlign: 'right', fontFamily: /normalised|confidence/.test(k) ? C.mono : 'inherit' }}>${v}</span>
          </div>`)}
        </div>
        <${GateChecklist} gate=${gate} title="Dispatch preconditions" />
      </div>

      <!-- charges (config-driven, branch-gated) -->
      <div style=${{ border: `1px solid ${C.border2}`, borderRadius: 11, padding: 14, marginBottom: 16 }}>
        <div style=${{ fontSize: 12, fontWeight: 800, marginBottom: 8 }}>Charges <span style=${{ fontWeight: 500, color: C.muted }}>(off-platform, vehicle owner only)</span></div>
        ${charges.lines.length ? charges.lines.map((line) => html`<div key=${line.item} style=${{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 5 }}>
          <span style=${{ color: '#3A3E45' }}>${line.label}</span><span style=${{ fontFamily: C.mono, fontWeight: 600, color: capsConfigured() ? C.ink : C.warnDot }}>${line.capDisplay}</span>
        </div>`) : html`<div style=${{ fontSize: 12, color: C.muted }}>${charges.note}</div>`}
        ${charges.lines.length > 0 && html`<div style=${{ marginTop: 8 }}>${!capsConfigured() ? html`<${LegalBlock} slot="charge_caps" compact=${true} />` : ''}</div>`}
      </div>

      ${dispatched ? html`<${DispatchResult} s=${s} log=${log} />` : html`<${InstructionSignature} s=${s} log=${log} gate=${gate} />`}
    </div>
  </div>`;
}

function InstructionSignature({ s, log, gate }) {
  const canIssue = gate.canDispatch && s.sigDrawn;
  return html`<div style=${{ border: `1px solid ${C.border2}`, borderRadius: 12, padding: 16, background: C.subtle }}>
    <div style=${{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
      <div style=${{ fontSize: 13, fontWeight: 800 }}>Instruction signature</div>
      <button onClick=${() => store.setSigDrawn(false)} style=${{ background: 'none', border: 'none', cursor: 'pointer', color: C.muted, font: 'inherit', fontSize: 11.5, fontWeight: 600, textDecoration: 'underline' }}>Clear</button>
    </div>
    <div style=${{ position: 'relative', background: '#fff', border: '1.5px solid #DADDE2', borderRadius: 10, overflow: 'hidden' }}>
      <${SignaturePad} />
      ${!s.sigDrawn && html`<div style=${{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', color: '#C2C6CC', fontSize: 13, fontWeight: 500 }}>Sign here to record the instruction</div>`}
    </div>
    <div style=${{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 14, gap: 14, flexWrap: 'wrap' }}>
      <div style=${{ fontSize: 11, color: C.muted, maxWidth: 360, lineHeight: 1.5 }}>Recording an operational instruction to ${s.operator.name} under standing authorisation <strong>${log.towing_authorisation_id}</strong>. No fine is issued; no payment is taken on-platform.</div>
      <button disabled=${!canIssue} onClick=${() => { const r = store.dispatch(log.id); if (!r.ok) console.warn('dispatch blocked', r.reason); }} style=${{ background: canIssue ? C.ink : C.border, color: canIssue ? '#fff' : '#A2A7AE', border: 'none', cursor: canIssue ? 'pointer' : 'not-allowed', font: 'inherit', fontSize: 13.5, fontWeight: 700, padding: '13px 22px', borderRadius: 11 }}>
        ${gate.canDispatch ? 'Issue dispatch instruction' : 'Dispatch blocked'}
      </button>
    </div>
    ${!gate.canDispatch && html`<div style=${{ marginTop: 11, background: C.warnBg, border: '1px solid #EFD9A8', borderRadius: 8, padding: '8px 11px', fontSize: 11, fontWeight: 600, color: C.warnFg }}>
      ⚠ Dispatch locked — unmet: ${gate.blockedReasons.join(' · ')}.
    </div>`}
  </div>`;
}

function DispatchResult({ s, log }) {
  // Preview shape only — values are config/legal-gated; the token is never a literal.
  const payload = {
    event_type: 'TOW_DISPATCH_REQUEST',
    timestamp: new Date(log.dispatchedAt || s.now).toISOString(),
    client_auth_token: DISPATCH_TOKEN_PLACEHOLDER,
    property_details: { name: s.property.name, address: s.property.address, latitude: s.property.lat, longitude: s.property.lng },
    vehicle_details: { plate: store.norm(log.plate), make_model: log.make, bay_location: log.bay },
    compliance_vault: {
      consent_reference: isMissing(log.consent_reference) ? '<blocked: awaiting Towing Consent form>' : log.consent_reference,
      towing_authorisation_id: log.towing_authorisation_id,
      initial_log_time: new Date(log.detectedAt).toISOString(),
      authorized_by: s.authorisation.signatory_identity ? `${s.authorisation.signatory_identity.name} (${s.authorisation.signatory_identity.role})` : null,
    },
  };
  return html`<div style=${{ border: '1px solid #CFE8DB', borderRadius: 12, overflow: 'hidden' }}>
    <div style=${{ background: C.okBg, padding: '13px 16px' }}>
      <div style=${{ fontSize: 13.5, fontWeight: 800, color: C.okFg }}>Dispatch instruction issued</div>
      <div style=${{ fontSize: 11.5, color: '#5C8C72' }}>${s.operator.name} notified · QPS notification proof pending</div>
      ${log.status === STATES.DISPATCHED && html`<button onClick=${() => store.notifyQps(log.id, { method: 'policelink', reference: 'PL-' + log.id })} style=${{ marginTop: 8, background: C.okFg, color: '#fff', border: 'none', cursor: 'pointer', font: 'inherit', fontSize: 12, fontWeight: 700, padding: '8px 12px', borderRadius: 8 }}>Record QPS notification proof</button>`}
    </div>
    <div style=${{ padding: '14px 16px', background: C.ink }}>
      <div style=${{ fontSize: 10.5, fontWeight: 700, color: '#6E727A', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>POST → towing partner endpoint (preview)</div>
      <pre style=${{ margin: 0, fontFamily: C.mono, fontSize: 11, lineHeight: 1.6, color: '#C9CDD3', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>${JSON.stringify(payload, null, 2)}</pre>
    </div>
  </div>`;
}

// Signature canvas — pointer/touch drawing.
function SignaturePad() {
  const attach = (node) => {
    if (!node || node._wired) return; node._wired = true;
    const ctx = node.getContext('2d');
    ctx.strokeStyle = '#16181D'; ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    let drawing = false, last = null;
    const pos = (e) => { const r = node.getBoundingClientRect(); const cx = (e.touches ? e.touches[0].clientX : e.clientX) - r.left; const cy = (e.touches ? e.touches[0].clientY : e.clientY) - r.top; return { x: cx * (node.width / r.width), y: cy * (node.height / r.height) }; };
    node.addEventListener('pointerdown', (e) => { drawing = true; last = pos(e); e.preventDefault(); });
    node.addEventListener('pointermove', (e) => { if (!drawing) return; const p = pos(e); ctx.beginPath(); ctx.moveTo(last.x, last.y); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p; if (!store.get().sigDrawn) store.setSigDrawn(true); e.preventDefault(); });
    window.addEventListener('pointerup', () => { drawing = false; });
  };
  return html`<canvas ref=${attach} width=${900} height=${200} style=${{ width: '100%', height: 170, display: 'block', cursor: 'crosshair' }}></canvas>`;
}

// =============================================================================
// Kiosk (tablet)
// =============================================================================
function Kiosk({ s }) {
  const k = s.kiosk;
  return html`<div style=${{ background: 'radial-gradient(circle at 50% 0%,#EEF0F3,#E2E4E8)', minHeight: 'calc(100vh - 96px)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '38px 20px 50px' }}>
    <div style=${{ width: 880, maxWidth: '100%', background: '#0C0D10', borderRadius: 30, padding: 14, boxShadow: '0 34px 80px -24px rgba(20,22,28,.5)' }}>
      <div style=${{ background: '#fff', borderRadius: 18, overflow: 'hidden', minHeight: 560, display: 'flex' }}>
        <div style=${{ width: 300, flex: 'none', background: 'linear-gradient(165deg,#5B4BDB,#3A2EB0)', padding: '34px 30px', display: 'flex', flexDirection: 'column', color: '#fff' }}>
          <div style=${{ fontWeight: 800, fontSize: 17, marginBottom: 'auto' }}>Allocated</div>
          <div style=${{ fontSize: 25, fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1.2, marginBottom: 12 }}>Register your vehicle for visitor parking</div>
          <div style=${{ fontSize: 13, color: 'rgba(255,255,255,.8)', lineHeight: 1.5 }}>Add your plate to today's whitelist so it won't be flagged. Takes 20 seconds — valid for 2 hours.</div>
        </div>
        <div style=${{ flex: 1, padding: '40px 44px', display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
          ${k.stage === 'form' ? html`<div>
            <div style=${{ fontSize: 22, fontWeight: 800, letterSpacing: '-0.02em', marginBottom: 4 }}>Visitor registration</div>
            <div style=${{ fontSize: 13.5, color: C.muted, marginBottom: 26 }}>${s.property.name} · front desk kiosk</div>
            <label style=${{ display: 'block', fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Number plate</label>
            <input value=${k.plate} onInput=${(e) => store.setKPlate(e.target.value)} placeholder="e.g. 481 KQP" style=${{ width: '100%', fontFamily: C.mono, fontSize: 24, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', padding: '16px 18px', border: '1.5px solid #DADDE2', borderRadius: 13, outline: 'none', marginBottom: 20 }} />
            <label style=${{ display: 'block', fontSize: 13, fontWeight: 700, marginBottom: 8 }}>Mobile number</label>
            <input value=${k.phone} onInput=${(e) => store.setKPhone(e.target.value)} placeholder="04xx xxx xxx" style=${{ width: '100%', fontSize: 16, padding: '14px 16px', border: '1.5px solid #DADDE2', borderRadius: 13, outline: 'none', marginBottom: 20, font: 'inherit' }} />
            <label style=${{ display: 'block', fontSize: 13, fontWeight: 700, marginBottom: 10 }}>Reason for visit</label>
            <div style=${{ display: 'flex', gap: 9, flexWrap: 'wrap', marginBottom: 30 }}>
              ${['Appointment', 'Loading / Delivery', 'Contractor', 'Visitor'].map((r) => html`<button key=${r} onClick=${() => store.pickReason(r)} style=${{ cursor: 'pointer', font: 'inherit', fontSize: 13.5, fontWeight: 700, padding: '11px 18px', borderRadius: 11, border: `1.5px solid ${k.reason === r ? C.ink : '#DADDE2'}`, background: k.reason === r ? C.ink : '#fff', color: k.reason === r ? '#fff' : '#3A3E45' }}>${r}</button>`)}
            </div>
            <button onClick=${() => store.kioskSubmit()} style=${{ width: '100%', background: k.plate.trim() ? C.brand : '#C7C2EE', color: '#fff', border: 'none', cursor: k.plate.trim() ? 'pointer' : 'not-allowed', font: 'inherit', fontSize: 16, fontWeight: 700, padding: 17, borderRadius: 14 }}>Register my vehicle →</button>
            <div style=${{ fontSize: 11.5, color: '#A2A7AE', textAlign: 'center', marginTop: 14, lineHeight: 1.5 }}>Your details are used only to manage parking and are auto-deleted. No payment is taken here.</div>
          </div>` : html`<div style=${{ textAlign: 'center', animation: 'alc-rise .35s ease' }}>
            <div style=${{ width: 56, height: 56, borderRadius: '50%', background: C.okDot, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 28, margin: '0 auto 22px' }}>✓</div>
            <div style=${{ fontSize: 23, fontWeight: 800, letterSpacing: '-0.02em', marginBottom: 6 }}>You're registered</div>
            <div style=${{ fontSize: 14, color: C.muted, marginBottom: 26 }}>This vehicle is now on today's whitelist.</div>
            <div style=${{ display: 'inline-block', textAlign: 'left', border: '1.5px dashed #DADDE2', borderRadius: 14, padding: '20px 26px', background: C.subtle }}>
              <div style=${{ fontSize: 11, fontWeight: 700, color: C.faint, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 5 }}>Digital receipt</div>
              <div style=${{ fontFamily: C.mono, fontSize: 30, fontWeight: 700, letterSpacing: '0.06em' }}>${k.lastPlate}</div>
              <div style=${{ height: 1, background: C.border, margin: '14px 0' }}></div>
              <div style=${{ display: 'flex', justifyContent: 'space-between', gap: 40, fontSize: 13, marginBottom: 7 }}><span style=${{ color: C.muted }}>Status</span><span style=${{ fontWeight: 700, color: C.okFg }}>Whitelisted</span></div>
              <div style=${{ display: 'flex', justifyContent: 'space-between', gap: 40, fontSize: 13 }}><span style=${{ color: C.muted }}>Valid until</span><span style=${{ fontWeight: 700, fontFamily: C.mono }}>${k.lastUntil ? fmtTime(k.lastUntil) : '—'}</span></div>
            </div>
            <div style=${{ marginTop: 28 }}><button onClick=${() => store.kioskReset()} style=${{ background: C.ink, color: '#fff', border: 'none', cursor: 'pointer', font: 'inherit', fontSize: 14, fontWeight: 700, padding: '14px 34px', borderRadius: 13 }}>Register another vehicle</button></div>
          </div>`}
        </div>
      </div>
    </div>
  </div>`;
}

// =============================================================================
// Signage modal (overlay) — prototype's unverified signage citation REMOVED
// (spec §8); this modal is now just one input into the compound gate.
// =============================================================================
function SignageModal({ s }) {
  if (!s.signageOpen) return null;
  const g = s.signage;
  const ready = g.bayEntry && g.perimeter && g.c1 && g.c2 && g.c3;
  const slot = (key, label, filled) => filled
    ? html`<div style=${{ aspectRatio: '4/3', borderRadius: 13, overflow: 'hidden', position: 'relative', background: 'repeating-linear-gradient(135deg,#3A4A40,#3A4A40 11px,#415348 11px,#415348 22px)', display: 'flex', alignItems: 'flex-end' }}>
        <div style=${{ position: 'absolute', top: 9, right: 9, width: 24, height: 24, borderRadius: '50%', background: C.okDot, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13 }}>✓</div>
        <div style=${{ width: '100%', background: 'linear-gradient(transparent,rgba(0,0,0,.6))', padding: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style=${{ color: '#fff', fontSize: 12, fontWeight: 700 }}>${label}</div>
          <button onClick=${() => store.removeSlot(key)} style=${{ background: 'rgba(255,255,255,.18)', border: 'none', cursor: 'pointer', color: '#fff', font: 'inherit', fontSize: 10.5, fontWeight: 600, padding: '5px 8px', borderRadius: 6 }}>Replace</button>
        </div>
      </div>`
    : html`<button onClick=${() => store.uploadSlot(key)} style=${{ aspectRatio: '4/3', border: '1.5px dashed #CBD0D6', borderRadius: 13, background: C.subtle, cursor: 'pointer', font: 'inherit', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 9, width: '100%' }}>
        <span style=${{ fontSize: 22, color: C.brand }}>⤒</span>
        <span style=${{ fontSize: 13, fontWeight: 700 }}>${label}</span>
        <span style=${{ fontSize: 11, color: C.faint }}>Tap to attach photo</span>
      </button>`;

  return html`<div class="alc-scroll" style=${{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(16,17,21,.55)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '46px 20px', overflowY: 'auto' }}>
    <div style=${{ width: 660, maxWidth: '100%', background: '#fff', borderRadius: 18, boxShadow: '0 40px 90px -20px rgba(0,0,0,.45)', overflow: 'hidden', animation: 'alc-rise .3s ease' }}>
      <div style=${{ padding: '20px 24px', borderBottom: `1px solid ${C.border2}`, display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14 }}>
        <div>
          <div style=${{ fontSize: 17, fontWeight: 800 }}>TMR Signage Asset Library</div>
          <!-- spec §8: the prototype's unverified signage citation is removed until confirmed in config -->
          <div style=${{ fontSize: 12.5, color: C.muted, marginTop: 2 }}>${s.property.name} · proof required to enable the signage gate condition ${citation('signage_fair_notice') ? html`· <${Citation} k="signage_fair_notice" />` : ''}</div>
        </div>
        <button onClick=${() => store.closeSignage()} style=${{ background: '#F2F3F5', border: 'none', cursor: 'pointer', width: 30, height: 30, borderRadius: 8, fontSize: 14 }}>✕</button>
      </div>
      <div style=${{ padding: '22px 24px' }}>
        <div style=${{ fontSize: 11.5, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 12 }}>Required photographs</div>
        <div style=${{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 26 }}>
          ${slot('bayEntry', 'Bay-entry signage', g.bayEntry)}
          ${slot('perimeter', 'Perimeter signage', g.perimeter)}
        </div>
        <div style=${{ fontSize: 11.5, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>Compliance declaration</div>
        ${[['c1', 'Signage installed at every vehicle entry point'], ['c2', 'Lettering legible day and night'], ['c3', 'Operator name & 24/7 contact number displayed']].map(([key, label]) => html`<button key=${key} onClick=${() => store.toggleCheck(key)} style=${{ display: 'flex', alignItems: 'center', gap: 11, background: 'none', border: 'none', cursor: 'pointer', font: 'inherit', textAlign: 'left', padding: '9px 4px', width: '100%' }}>
          <span style=${{ width: 21, height: 21, borderRadius: 6, border: `1.5px solid ${g[key] ? C.brand : '#CBD0D6'}`, background: g[key] ? C.brand : '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: 12, fontWeight: 800 }}>${g[key] ? '✓' : ''}</span>
          <span style=${{ fontSize: 13, color: '#3A3E45', fontWeight: 500 }}>${label}</span>
        </button>`)}
      </div>
      <div style=${{ padding: '0 24px' }}><${LegalBlock} slot="signage_adequacy" compact=${true} /></div>
      <div style=${{ padding: '16px 24px', borderTop: `1px solid ${C.border2}`, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 14, background: C.subtle }}>
        <div style=${{ fontSize: 11.5, color: C.muted, maxWidth: 320, lineHeight: 1.45 }}>Records a factual audit (present, legible, placed) — not a legal-adequacy finding. One input into the compound dispatch gate, not the whole gate.</div>
        <div style=${{ display: 'flex', gap: 10, flex: 'none' }}>
          <button onClick=${() => store.closeSignage()} style=${{ background: '#fff', border: '1px solid #DADDE2', cursor: 'pointer', font: 'inherit', fontSize: 13, fontWeight: 700, padding: '11px 18px', borderRadius: 10, color: '#3A3E45' }}>Cancel</button>
          <button disabled=${!ready} onClick=${() => store.confirmSignage()} style=${{ background: ready ? C.okDot : '#C5C9CF', color: '#fff', border: 'none', cursor: ready ? 'pointer' : 'not-allowed', font: 'inherit', fontSize: 13, fontWeight: 700, padding: '11px 18px', borderRadius: 10 }}>Record audit</button>
        </div>
      </div>
    </div>
  </div>`;
}

// =============================================================================
// Outstanding legal inputs ribbon (always visible — the honest status)
// =============================================================================
function LegalRibbon() {
  const outstanding = outstandingLegalInputs();
  if (!outstanding.length) return null;
  return html`<div style=${{ background: '#FFF8EC', borderTop: '1px solid #EFD9A8', padding: '10px 22px', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
    <span style=${{ fontSize: 11, fontWeight: 800, color: C.warnFg, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Outstanding legal inputs</span>
    ${outstanding.map((o) => html`<span key=${o.key} title=${o.blocks} style=${{ fontSize: 11, fontWeight: 600, color: o.dispatchGating ? C.dangerFg : C.warnFg, background: o.dispatchGating ? C.dangerBg : C.warnBg, padding: '3px 9px', borderRadius: 20 }}>${o.name}${o.dispatchGating ? ' · gating' : ''}</span>`)}
  </div>`;
}

// =============================================================================
// Root
// =============================================================================
function App() {
  const s = useSyncExternalStore(store.subscribe, store.get);
  useEffect(() => {
    const t = setInterval(() => store.tick(), 1000);
    return () => clearInterval(t);
  }, []);
  return html`<div style=${{ minHeight: '100vh' }}>
    <${TopBar} s=${s} />
    <${Tabs} s=${s} />
    ${s.screen === 'dashboard' && html`<${Dashboard} s=${s} />`}
    ${s.screen === 'capture' && html`<${FieldCapture} s=${s} />`}
    ${s.screen === 'approvals' && html`<${Approvals} s=${s} />`}
    ${s.screen === 'kiosk' && html`<${Kiosk} s=${s} />`}
    <${SignageModal} s=${s} />
    <${LegalRibbon} />
  </div>`;
}

createRoot(document.getElementById('root')).render(html`<${App} />`);
