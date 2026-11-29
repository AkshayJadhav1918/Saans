import { buildBaselineScenario } from '../src/domain/plan';
import type { Clock, IdGen, Timers } from '../src/domain/ports';
import type { HourlySeries, HouseholdProfile, Scenario } from '../src/domain/types';

/**
 * Shared mock clock fixture for deterministic testing.
 */
export const mockClock: Clock = {
  now: () => 1763539200000,
  iso: () => '2026-11-19T08:00:00.000Z',
};

/**
 * Shared mock identifier generator fixture for testing.
 */
export const mockIdGen: IdGen = {
  nextId: () => 'test_id_1',
};

/**
 * Shared sample household profile with adult and child members.
 */
export const sampleHouseholdProfile: HouseholdProfile = {
  id: 'h1',
  name: 'Sharma Family',
  city: 'Delhi',
  members: [
    { id: 'm1', role: 'adult', hasRespiratoryCondition: false },
    { id: 'm2', role: 'child', hasRespiratoryCondition: true },
  ],
};

/**
 * Shared high-smog hourly PM2.5 and AQI series fixture.
 */
export const sampleHourlySeries: HourlySeries = Array.from({ length: 24 }, (_, hour) => ({
  hour,
  pm25: 250,
  aqi: 300,
}));

/**
 * Creates a fresh baseline 24-hour activity scenario fixture.
 */
export function createDefaultScenario(): Scenario {
  return {
    hours: Array.from({ length: 24 }, (_, hour) => ({
      hour,
      environment: hour >= 8 && hour <= 9 ? 'commute_two_wheeler' : 'indoor_home',
      mask: 'none',
      purifier: 'off',
      windowsSealed: false,
      cookingVentilated: false,
      dampMopping: false,
      biomassBurning: true,
    })),
  };
}

/**
 * Shared baseline 24-hour activity scenario fixture.
 */
export const defaultScenario: Scenario = createDefaultScenario();

/** Generates a default 24-hour diurnal routine baseline scenario for exposure calculation. */
export function createDefaultBaselineScenario(): Scenario {
  return buildBaselineScenario({
    id: 'h_default',
    name: 'Our Family',
    city: 'Delhi',
    members: [],
    commuteMode: 'commute_two_wheeler',
    hasAirPurifier: false,
  });
}

/** Manually driven timer fixture that records requested delays and fires callbacks on demand. */
export interface FakeTimers extends Timers {
  readonly delays: number[];
  readonly sleeps: number[];
  readonly pending: () => number;
  readonly fireAll: () => void;
}

/** Creates a deterministic timer port for tests that must not wait on real time. */
export function createFakeTimers(): FakeTimers {
  const queue = new Map<number, () => void>();
  const delays: number[] = [];
  const sleeps: number[] = [];
  let nextHandle = 0;
  return {
    delays,
    sleeps,
    after: (delayMs, callback) => {
      nextHandle += 1;
      const handle = nextHandle;
      delays.push(delayMs);
      queue.set(handle, callback);
      return () => {
        queue.delete(handle);
      };
    },
    sleep: (delayMs) => {
      sleeps.push(delayMs);
      return Promise.resolve();
    },
    pending: () => queue.size,
    fireAll: () => {
      const callbacks = [...queue.values()];
      queue.clear();
      callbacks.forEach((callback) => callback());
    },
  };
}
