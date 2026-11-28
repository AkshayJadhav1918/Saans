import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createManualAirQuality, fetchAirQuality } from './airquality';
import { CACHE_TTL_MS, SessionCache } from './cache';
import { PRESET_CITIES } from './cities';
import { searchCities } from './geocode';
import { fetchJson } from './http';
import type { Clock } from '../domain/ports';

let mockTime = 100000;
const mockClock: Clock = { now: () => mockTime, iso: () => new Date(mockTime).toISOString() };

function mockHourlyResponse(pm25Val: number, aqiVal: number, includeCurrent: boolean) {
  const hourly = {
    time: Array.from({ length: 24 }, (_, i) => `2026-11-19T${i}:00`),
    pm2_5: Array.from({ length: 24 }, () => pm25Val),
    us_aqi: Array.from({ length: 24 }, () => aqiVal),
  };
  return {
    ok: true,
    headers: new Headers(),
    json: async () =>
      includeCurrent ? { current: { us_aqi: aqiVal, pm2_5: pm25Val }, hourly } : { hourly },
  };
}

beforeEach(() => {
  mockTime = 100000;
  vi.restoreAllMocks();
});

afterEach(() => vi.restoreAllMocks());

describe('HTTP Adapter (fetchJson)', () => {
  it('fetchJson handles successful responses', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers(),
      json: async () => ({ status: 'ok' }),
    });

    const res = await fetchJson('https://example.com/api');
    expect(res).toEqual({ ok: true, value: { status: 'ok' } });
  });

  it('fetchJson handles HTTP error status codes safely without throwing', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      headers: new Headers(),
    });

    const res = await fetchJson('https://example.com/api');
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toBe('http.error.status_404');
  });

  it('fetchJson handles timeout abort', async () => {
    global.fetch = vi.fn().mockRejectedValue(new DOMException('Aborted', 'AbortError'));

    const res = await fetchJson('https://example.com/api');
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toBe('http.error.timeout');
  });

  it('fetchJson rejects payloads exceeding size threshold', async () => {
    const headers = new Headers();
    headers.set('content-length', '3000000'); // 3MB > 2MB limit
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers,
      json: async () => ({}),
    });

    const res = await fetchJson('https://example.com/large');
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toBe('http.error.response_too_large');
  });
});

describe('Geocoding Adapter (searchCities)', () => {
  it('searchCities parses geocoding results and returns empty for short queries', async () => {
    const emptyRes = await searchCities('a');
    expect(emptyRes.ok).toBe(true);
    if (emptyRes.ok) expect(emptyRes.value.length).toBe(0);

    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers(),
      json: async () => ({
        results: [{ id: 1, name: 'Delhi', latitude: 28.6, longitude: 77.2, country: 'India' }],
      }),
    });

    const searchRes = await searchCities('Delhi');
    expect(searchRes.ok).toBe(true);
    if (searchRes.ok) {
      expect(searchRes.value.length).toBe(1);
      expect(searchRes.value[0]?.name).toBe('Delhi');
    }
  });

  it('fetchAirQuality and searchCities return structured error on invalid JSON schemas', async () => {
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      headers: new Headers(),
      json: async () => ({ results: 'invalid', hourly: 'invalid' }),
    });

    const aqRes = await fetchAirQuality(28.6, 77.2);
    expect(aqRes.ok).toBe(false);
    if (!aqRes.ok) expect(aqRes.error).toBe('airquality.error.invalid_format');

    const geoRes = await searchCities('Kolkata');
    expect(geoRes.ok).toBe(false);
    if (!geoRes.ok) expect(geoRes.error).toBe('geocode.error.invalid_format');
  });
});

describe('Air Quality Adapters', () => {
  it('fetchAirQuality parses Open-Meteo responses and populates 24h series', async () => {
    global.fetch = vi.fn().mockResolvedValue(mockHourlyResponse(180, 250, true));

    const res = await fetchAirQuality(28.6, 77.2);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.currentAqi).toBe(250);
      expect(res.value.currentPm25).toBe(180);
      expect(res.value.hourly.length).toBe(24);
      expect(res.value.isManual).toBe(false);
    }
  });

  it('fetchAirQuality handles missing current measurements and falls back to hourly series', async () => {
    global.fetch = vi.fn().mockResolvedValue(mockHourlyResponse(120, 185, false));

    const res = await fetchAirQuality(28.6, 77.2);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.value.currentAqi).toBe(185);
      expect(res.value.currentPm25).toBe(120);
    }
  });

  it('createManualAirQuality produces valid flat 24h synthetic series', () => {
    const manual = createManualAirQuality(150);
    expect(manual.isManual).toBe(true);
    expect(manual.currentPm25).toBe(150);
    expect(manual.hourly.length).toBe(24);
    expect(manual.hourly.every((h) => h.pm25 === 150)).toBe(true);
  });
});

describe('SessionCache & Preset Cities', () => {
  it('SessionCache caches items and honors expiration TTL', () => {
    expect(CACHE_TTL_MS).toBe(30 * 60 * 1000);
    const cache = new SessionCache<string>(mockClock);
    cache.set('test_key', 'hello', 1000);
    expect(cache.get('test_key')).toBe('hello');
    mockTime += 1500; // Fast-forward past TTL
    expect(cache.get('test_key')).toBeNull();
    cache.set('test_key2', 'world', 5000);
    cache.clear();
    expect(cache.get('test_key2')).toBeNull();
  });

  it('SessionCache restores valid sessionStorage entries with a runtime type guard', () => {
    window.sessionStorage.clear();
    const writer = new SessionCache<string>(mockClock);
    writer.set('persisted', 'cached-value', 5000);
    const reader = new SessionCache<string>(mockClock, (v): v is string => typeof v === 'string');
    expect(reader.get('persisted')).toBe('cached-value');
    const bad = JSON.stringify({ expiresAt: mockTime + 5000, data: 123 });
    window.sessionStorage.setItem('saans.cache.bad_type', bad);
    expect(reader.get('bad_type')).toBeNull();
    expect(window.sessionStorage.getItem('saans.cache.bad_type')).toBeNull();
  });

  it('PRESET_CITIES contains 8 verified Indian cities with coordinates', () => {
    expect(PRESET_CITIES.length).toBe(8);
    for (const city of PRESET_CITIES) {
      expect(city.name).toBeDefined();
      expect(city.latitude).toBeGreaterThan(8);
      expect(city.latitude).toBeLessThan(36);
      expect(city.longitude).toBeGreaterThan(68);
      expect(city.longitude).toBeLessThan(98);
    }
  });

  it('exports all public adapters and constants directly from modules', () => {
    expect(fetchJson).toBeTypeOf('function');
    expect(searchCities).toBeTypeOf('function');
    expect(fetchAirQuality).toBeTypeOf('function');
    expect(createManualAirQuality).toBeTypeOf('function');
    expect(SessionCache).toBeDefined();
    expect(PRESET_CITIES).toBeDefined();
  });
});
