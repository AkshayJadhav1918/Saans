import {
  DEFAULT_COMMUTE_MODE,
  OUTDOOR_EVENING_HOUR,
  OUTDOOR_MORNING_HOURS,
  SCHOOL_RUN_HOUR,
} from '../config/schedule-constants';
import type { ActionCategory, ActionDef, HouseholdProfile, Scenario, ScenarioHour } from './types';

function modifyHours(scenario: Scenario, updater: (h: ScenarioHour) => ScenarioHour): Scenario {
  return { hours: scenario.hours.map(updater) };
}

const hasChild = (p: HouseholdProfile): boolean => p.members.some((m) => m.role === 'child');
const always = (): boolean => true;
const noPurifierOwned = (p: HouseholdProfile): boolean => !p.hasAirPurifier;
const usesTwoWheeler = (p: HouseholdProfile): boolean =>
  (p.commuteMode ?? DEFAULT_COMMUTE_MODE) === 'commute_two_wheeler';

interface ActionConfig {
  readonly id: string;
  readonly category: ActionCategory;
  readonly effort: 1 | 2 | 3;
  readonly costBand: 0 | 1 | 2 | 3;
  readonly appliesTo?: (p: HouseholdProfile) => boolean;
  readonly apply?: (s: Scenario) => Scenario;
}

function createAction(cfg: ActionConfig): ActionDef {
  const base = {
    id: cfg.id,
    category: cfg.category,
    effort: cfg.effort,
    costBand: cfg.costBand,
    titleKey: `action.${cfg.id}.title`,
    descriptionKey: `action.${cfg.id}.desc`,
    appliesTo: cfg.appliesTo ?? always,
  };
  if (cfg.apply) {
    return { ...base, apply: cfg.apply };
  }
  return {
    ...base,
    isQualitative: true,
    reasonKey: `action.${cfg.id}.reason`,
    apply: (s) => s,
  };
}

export const ACTIONS_CATALOG: readonly ActionDef[] = [
  createAction({
    id: 'shift_outdoor_play',
    category: 'routine',
    effort: 1,
    costBand: 0,
    appliesTo: hasChild,
    apply: (s) =>
      modifyHours(s, (h) =>
        h.hour === OUTDOOR_EVENING_HOUR && h.environment === 'outdoor'
          ? { ...h, environment: 'indoor_home' }
          : h,
      ),
  }),
  createAction({
    id: 'indoor_exercise',
    category: 'routine',
    effort: 1,
    costBand: 0,
    apply: (s) =>
      modifyHours(s, (h) =>
        OUTDOOR_MORNING_HOURS.includes(h.hour) && h.environment === 'outdoor'
          ? { ...h, environment: 'indoor_home' }
          : h,
      ),
  }),
  createAction({
    id: 'commute_n95_mask',
    category: 'routine',
    effort: 1,
    costBand: 1,
    apply: (s) =>
      modifyHours(s, (h) =>
        h.environment.startsWith('commute_') || h.environment === 'outdoor'
          ? { ...h, mask: 'n95' }
          : h,
      ),
  }),
  createAction({
    id: 'school_run_timing',
    category: 'routine',
    effort: 2,
    costBand: 0,
    appliesTo: hasChild,
    apply: (s) =>
      modifyHours(s, (h) =>
        h.hour === SCHOOL_RUN_HOUR && h.environment === 'commute_two_wheeler'
          ? { ...h, environment: 'commute_car', mask: 'n95' }
          : h,
      ),
  }),
  createAction({
    id: 'seal_door_gaps',
    category: 'indoor',
    effort: 2,
    costBand: 1,
    apply: (s) => modifyHours(s, (h) => ({ ...h, windowsSealed: true })),
  }),
  createAction({
    id: 'purifier_bedroom',
    category: 'indoor',
    effort: 1,
    costBand: 2,
    appliesTo: noPurifierOwned,
    apply: (s) =>
      modifyHours(s, (h) => (h.environment === 'indoor_home' ? { ...h, purifier: 'on_room' } : h)),
  }),
  createAction({
    id: 'damp_mop_not_dry_sweep',
    category: 'indoor',
    effort: 1,
    costBand: 0,
    apply: (s) => modifyHours(s, (h) => ({ ...h, dampMopping: true })),
  }),
  createAction({
    id: 'cook_with_ventilation',
    category: 'indoor',
    effort: 1,
    costBand: 0,
    apply: (s) => modifyHours(s, (h) => ({ ...h, cookingVentilated: true })),
  }),
  createAction({
    id: 'no_incense_or_coils',
    category: 'indoor',
    effort: 1,
    costBand: 0,
    apply: (s) => modifyHours(s, (h) => ({ ...h, biomassBurning: false })),
  }),
  createAction({
    id: 'diy_corsi_rosenthal_box',
    category: 'indoor',
    effort: 3,
    costBand: 1,
    apply: (s) =>
      modifyHours(s, (h) =>
        h.environment === 'indoor_home' ? { ...h, purifier: 'on_whole_house' } : h,
      ),
  }),
  createAction({
    id: 'metro_bus_commute',
    category: 'sustainable',
    effort: 2,
    costBand: 1,
    appliesTo: usesTwoWheeler,
    apply: (s) =>
      modifyHours(s, (h) =>
        h.environment === 'commute_two_wheeler' ? { ...h, environment: 'commute_public' } : h,
      ),
  }),
  createAction({ id: 'carpool_shared_cab', category: 'sustainable', effort: 1, costBand: 1 }),
  createAction({ id: 'clean_cooking_fuel', category: 'sustainable', effort: 2, costBand: 2 }),
  createAction({ id: 'zero_waste_burning', category: 'sustainable', effort: 1, costBand: 0 }),
  createAction({ id: 'skip_firecrackers', category: 'sustainable', effort: 1, costBand: 0 }),
  createAction({ id: 'vehicle_engine_idle_off', category: 'sustainable', effort: 1, costBand: 0 }),
  createAction({ id: 'rwa_dust_control', category: 'community', effort: 2, costBand: 1 }),
  createAction({
    id: 'school_outdoor_threshold',
    category: 'community',
    effort: 2,
    costBand: 0,
    appliesTo: hasChild,
  }),
  createAction({ id: 'shared_rwa_purifier_room', category: 'community', effort: 3, costBand: 2 }),
];
