import { describe, expect, it } from 'vitest';
import { applyAction, listActions } from './actions';
import { ACTIONS_CATALOG } from './actions.catalog';
import { buildAdvisory } from './advisory';
import { classifyAqi } from './aqi';
import { computeExposure, evaluateRiskBand } from './exposure';
import { roundInteger, roundOneDecimal } from './format';
import {
  getMemberSensitivityWeight,
  hasVulnerableMembers,
  MAX_HOUSEHOLD_MEMBERS,
  validateHouseholdProfile,
} from './household';
import { buildDayPlan, rankActions } from './plan';
import { bestWindows } from './schedule';

describe('Domain Module Direct Exports', () => {
  it('exports all domain functions and catalog definitions', () => {
    expect(classifyAqi).toBeTypeOf('function');
    expect(computeExposure).toBeTypeOf('function');
    expect(applyAction).toBeTypeOf('function');
    expect(listActions).toBeTypeOf('function');
    expect(rankActions).toBeTypeOf('function');
    expect(bestWindows).toBeTypeOf('function');
    expect(buildDayPlan).toBeTypeOf('function');
    expect(buildAdvisory).toBeTypeOf('function');
    expect(roundInteger).toBeTypeOf('function');
    expect(roundOneDecimal).toBeTypeOf('function');
    expect(validateHouseholdProfile).toBeTypeOf('function');
    expect(hasVulnerableMembers).toBeTypeOf('function');
    expect(getMemberSensitivityWeight).toBeTypeOf('function');
    expect(evaluateRiskBand).toBeTypeOf('function');
    expect(MAX_HOUSEHOLD_MEMBERS).toBe(6);
    expect(ACTIONS_CATALOG).toBeDefined();
    expect(ACTIONS_CATALOG.length).toBeGreaterThan(0);
  });
});
