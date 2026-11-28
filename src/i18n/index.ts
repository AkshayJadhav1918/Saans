import { en, type TranslationKey } from './en';
import { hi } from './hi';

export type Language = 'en' | 'hi';
export type { TranslationKey };

function interpolateParams(template: string, params?: Record<string, string | number>): string {
  if (!params) {
    return template;
  }
  let text = template;
  for (const [paramKey, paramVal] of Object.entries(params)) {
    text = text.replace(new RegExp(`\\{${paramKey}\\}`, 'g'), String(paramVal));
  }
  return text;
}

/** Checks whether an arbitrary string is a valid translation dictionary key. */
export function isTranslationKey(key: string): key is TranslationKey {
  return Object.hasOwn(en, key);
}

/** Translates a message key into localized text with optional interpolation parameters. */
export function translate(
  lang: Language,
  key: TranslationKey,
  params?: Record<string, string | number>,
): string {
  const dict = lang === 'hi' ? hi : en;
  const text: string = dict[key] ?? en[key] ?? key;
  return interpolateParams(text, params);
}

/** Translates a dynamic string key if it exists in the dictionary, otherwise returns the key. */
export function translateDynamic(
  lang: Language,
  key: string,
  params?: Record<string, string | number>,
): string {
  return isTranslationKey(key) ? translate(lang, key, params) : key;
}
