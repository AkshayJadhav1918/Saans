import type { CommuteMode } from '../domain/types';

export const HOURS_PER_DAY = 24;
export const OUTDOOR_MORNING_HOURS: readonly number[] = [6, 7];
export const OUTDOOR_EVENING_HOUR = 17;
export const OUTDOOR_ACTIVITY_HOURS: readonly number[] = [
  ...OUTDOOR_MORNING_HOURS,
  OUTDOOR_EVENING_HOUR,
];
export const COMMUTE_MORNING_HOURS: readonly number[] = [8, 9];
export const COMMUTE_EVENING_HOUR = 18;
export const COMMUTE_HOURS: readonly number[] = [...COMMUTE_MORNING_HOURS, COMMUTE_EVENING_HOUR];
export const SCHOOL_RUN_HOUR = 8;
export const WORK_SCHOOL_START_HOUR = 10;
export const WORK_SCHOOL_END_HOUR = 16;
export const DEFAULT_COMMUTE_MODE: CommuteMode = 'commute_two_wheeler';
/** Modeled assumption: baseline assumes daily residential biomass or incense smoke unless mitigated. */
export const BASELINE_ASSUMED_BIOMASS_BURNING = true;
export const MAX_PLAN_STACKED_ACTIONS = 4;
export const DEFAULT_BEST_WINDOWS_COUNT = 2;
