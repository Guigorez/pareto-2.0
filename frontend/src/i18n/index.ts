import ptBR from './pt-BR.json';
import enUS from './en-US.json';
import esES from './es-ES.json';

export const translations = {
  'pt-BR': ptBR,
  'en-US': enUS,
  'es-ES': esES,
};

export type LanguageCode = keyof typeof translations;

export function getTranslation(lang: string | undefined | null) {
  if (!lang) return translations['pt-BR'];
  if (lang in translations) return translations[lang as LanguageCode];
  return translations['pt-BR']; // default fallback
}

export function t(lang: string | undefined | null, key: string, params?: Record<string, string | number>) {
  const dictionary = getTranslation(lang);
  const keys = key.split('.');
  let current: unknown = dictionary;

  for (const k of keys) {
    if (current && typeof current === 'object' && k in current) {
      current = (current as Record<string, unknown>)[k];
    } else {
      return key; // return the key itself if not found
    }
  }

  if (typeof current !== 'string') return key;

  if (params) {
    let result = current;
    for (const [pKey, pValue] of Object.entries(params)) {
      result = result.replace(new RegExp(`{${pKey}}`, 'g'), String(pValue));
    }
    return result;
  }

  return current;
}
