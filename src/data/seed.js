// =============================================================================
// Allocated — Seeded demo data
// -----------------------------------------------------------------------------
// Mirrors the prototype's demo lot (Milton Business Park) but on the spec's data
// model. The standing TowingAuthorisation is intentionally BLOCKED because its
// contract/consent/authority references are MISSING legal inputs — so dispatch
// cannot be green. That is the designed state.
//
// No dollar figures or statutory section numbers appear here — those live only
// in src/legal/config.js.
// =============================================================================

import {
  createTowingAuthorisation,
  createComplianceLog,
  createAsset,
  ASSET_TYPE,
} from '../domain/models.js';
import { STATES } from '../domain/states.js';

export function buildSeed(now = Date.now()) {
  const property = {
    id: 'prop_milton',
    name: 'Milton Business Park',
    address: '123 Coronation Drive, Milton QLD 4064',
    lat: -27.4712,
    lng: 153.0045,
    bays: 48,
    tenancies: 6,
    // Compound-gate property-level facts:
    regulated_area_verified: true,
    // Signage is now DERIVED from SignageAudit records (Addendum B §14.3), not a
    // boolean. Re-verification cadence is per-property operational config (set by
    // the subscription tier) — NOT hard-coded in logic, and NOT a legal figure.
    audit_cadence_days: 90,
  };

  // Asset register (§14.2). Seeded with the bundle's signs + equipment. There is
  // no passing SignageAudit yet, so the derived signage gate starts amber until
  // an authorised person records one in-app.
  const assets = [
    createAsset({ id: 'as_sign_n', property_id: property.id, asset_type: ASSET_TYPE.SIGN, spec_ref: 'signage_adequacy:template', location_desc: 'Main entry, north', installed_at: now - 30 * 86400000, install_photo_url: 'evidence://install/sign_n' }),
    createAsset({ id: 'as_sign_s', property_id: property.id, asset_type: ASSET_TYPE.SIGN, spec_ref: 'signage_adequacy:template', location_desc: 'Loading dock, south', installed_at: now - 30 * 86400000, install_photo_url: 'evidence://install/sign_s' }),
    createAsset({ id: 'as_cam_1', property_id: property.id, asset_type: ASSET_TYPE.ANPR_CAMERA, spec_ref: 'anpr-fixed-v2', location_desc: 'Main entry gantry', installed_at: now - 30 * 86400000 }),
    createAsset({ id: 'as_boom_1', property_id: property.id, asset_type: ASSET_TYPE.BOOM_GATE, spec_ref: 'boom-std', location_desc: 'Visitor entry', installed_at: now - 30 * 86400000 }),
  ];

  const operator = {
    name: 'Brisbane Metro Towing',
    accreditation: 'TT-04417',
  };

  // One active authorisation per property. Its legal references are MISSING, so
  // authorisationStatus() resolves to BLOCKED_MISSING_LEGAL_INPUT.
  const authorisation = createTowingAuthorisation({
    id: 'auth_milton',
    property_id: property.id,
    signatory_identity: { name: 'Michael Staal', role: 'Property Manager' },
    operator_accreditation_valid: true,
    // contract_executed / consent_completed stay false; refs stay MISSING.
  });

  const whitelist = [
    { id: 'w1', plate: '549 TKP', holder: 'staff', tenant: 'Coronation Legal', expiresAt: null },
    { id: 'w2', plate: '112 NRX', holder: 'staff', tenant: 'Riverbend Physiotherapy', expiresAt: null },
    { id: 'w3', plate: '883 QFD', holder: 'visitor', tenant: 'Coronation Legal', expiresAt: now + 47 * 60000 },
    { id: 'w4', plate: '274 LMP', holder: 'visitor', tenant: 'BlueScope Logistics', expiresAt: now + 7 * 60000 },
    { id: 'w5', plate: '016 WZK', holder: 'staff', tenant: 'Northshore Dental', expiresAt: null },
    { id: 'w6', plate: '730 BHV', holder: 'visitor', tenant: 'Riverbend Physiotherapy', expiresAt: now - 5 * 60000 },
  ];

  const logs = [
    createComplianceLog({
      id: 'v1', plate: '905 XQR', bay: 'Loading Zone Bay 2', make: 'White Toyota Hilux',
      color: 'White', tenant: 'BlueScope Logistics', ocr: 0.97,
      detectedAt: now - 22 * 60000, verifiedAt: now - 6 * 60000, graceEndsAt: now - 7 * 60000, graceMin: 15,
      towing_authorisation_id: authorisation.id,
      status: STATES.PENDING_INSTRUCTION,
    }),
    createComplianceLog({
      id: 'v2', plate: '402 JHT', bay: 'Visitor Bay 03', make: 'Black Hyundai i30',
      color: 'Black', tenant: 'Northshore Dental', ocr: 0.95,
      detectedAt: now - 7 * 60000, graceEndsAt: now + 8 * 60000, graceMin: 15,
      towing_authorisation_id: authorisation.id,
      status: STATES.LOGGED,
    }),
    createComplianceLog({
      id: 'v3', plate: '671 PDW', bay: 'Retail Bay 9', make: 'Blue Mazda CX-5',
      color: 'Blue', tenant: 'Coronation Legal', ocr: 0.92,
      detectedAt: now - 12 * 60000, graceEndsAt: now - 90000, graceMin: 10,
      towing_authorisation_id: authorisation.id,
      status: STATES.LOGGED,
    }),
  ];

  return { property, operator, authorisation, whitelist, logs, assets };
}
