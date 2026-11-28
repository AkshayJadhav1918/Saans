import { beforeEach, describe, expect, it } from 'vitest';
import { en } from './en';
import { hi } from './hi';
import { isTranslationKey, translate, translateDynamic } from './index';
import { MESSAGE_KEYS, type FeatureKeyGroup } from './keys';
import { useAppStore } from '../state/store';

describe('i18n Dictionaries & Key Parity', () => {
  it('exports valid FeatureKeyGroup keys', () => {
    const group: FeatureKeyGroup = 'shell';
    expect(MESSAGE_KEYS[group]).toBeDefined();
  });

  it('enforces complete key parity between English and Hindi dictionaries', () => {
    const enKeys = Object.keys(en);
    const hiKeys = Object.keys(hi);

    expect(enKeys.sort()).toEqual(hiKeys.sort());
  });

  it('guarantees no empty strings exist across any language dictionary', () => {
    for (const [key, value] of Object.entries(en)) {
      expect(value.trim().length, `Empty English value for key: ${key}`).toBeGreaterThan(0);
    }
    for (const [key, value] of Object.entries(hi)) {
      expect(value.trim().length, `Empty Hindi value for key: ${key}`).toBeGreaterThan(0);
    }
  });

  it('contains every key defined in the MESSAGE_KEYS contract', () => {
    const allContractKeys = Object.values(MESSAGE_KEYS).flat();
    for (const key of allContractKeys) {
      expect(en).toHaveProperty(key);
      expect(hi).toHaveProperty(key);
    }
  });
});

describe('i18n Translation & Fallbacks', () => {
  it('interpolates single and multiple parameters accurately', () => {
    const interpolated = translate('en', 'plan.windows.hours', { start: 14, end: 16 });
    expect(interpolated).toBe('14:00 - 16:00');

    const counter = translate('en', 'ask.input.counter', { count: 120 });
    expect(counter).toBe('120/280 characters');

    const counterHi = translate('hi', 'ask.input.counter', { count: 50 });
    expect(counterHi).toBe('50/280 अक्षर');
  });

  it('falls back safely to English or key when language or parameter is missing', () => {
    const text = translate('en', 'aqi.band.good');
    expect(text).toBe('Good');

    const textHi = translate('hi', 'aqi.band.good');
    expect(textHi).toContain('अच्छा');

    const untypedTranslate = (...args: [string, string]): string =>
      String(Reflect.apply(translate, undefined, args));

    const fallbackLang = untypedTranslate('fr', 'aqi.band.good');
    expect(fallbackLang).toBe('Good');

    const fallbackKey = untypedTranslate('en', 'missing.key');
    expect(fallbackKey).toBe('missing.key');
  });

  it('validates translation keys and resolves dynamic keys safely', () => {
    expect(isTranslationKey('aqi.band.good')).toBe(true);
    expect(isTranslationKey('missing.key')).toBe(false);
    expect(isTranslationKey('toString')).toBe(false);

    expect(translateDynamic('en', 'aqi.band.good')).toBe('Good');
    expect(translateDynamic('hi', 'aqi.band.good')).toContain('अच्छा');
    expect(translateDynamic('en', 'plan.windows.hours', { start: 14, end: 16 })).toBe(
      '14:00 - 16:00',
    );
    expect(translateDynamic('en', 'missing.key')).toBe('missing.key');
  });
});

describe('Store State and Language Slices', () => {
  beforeEach(() => {
    useAppStore.setState({
      language: 'en',
      airData: null,
      plan: null,
      aiKey: '',
    });
  });

  it('manages language switching and updates documentElement lang', () => {
    expect(useAppStore.getState().language).toBe('en');

    useAppStore.getState().setLanguage('hi');
    expect(useAppStore.getState().language).toBe('hi');
    if (typeof document !== 'undefined') {
      expect(document.documentElement.lang).toBe('hi');
    }

    useAppStore.getState().setLanguage('en');
    expect(useAppStore.getState().language).toBe('en');
    if (typeof document !== 'undefined') {
      expect(document.documentElement.lang).toBe('en');
    }
  });

  it('manages aiKey slice with whitespace trimming and clearing', () => {
    expect(useAppStore.getState().aiKey).toBe('');

    useAppStore.getState().setAiKey('   test-api-key   ');
    expect(useAppStore.getState().aiKey).toBe('test-api-key');

    useAppStore.getState().clearAiKey();
    expect(useAppStore.getState().aiKey).toBe('');
  });

  it('manages air data loading and error states', () => {
    expect(useAppStore.getState().isAirLoading).toBe(false);
    expect(useAppStore.getState().airError).toBeNull();

    useAppStore.getState().setAirLoading(true);
    expect(useAppStore.getState().isAirLoading).toBe(true);

    useAppStore.getState().setAirError('Network failed');
    expect(useAppStore.getState().isAirLoading).toBe(false);
    expect(useAppStore.getState().airError).toBe('Network failed');
  });
});
