import type { Category, Language } from '../types.js';
import { en } from './en.js';
import { pt, type TranslationKey } from './pt.js';

let currentLang: Language = 'pt';

export function setLanguage(lang: Language): void {
  currentLang = lang;
  document.documentElement.lang = lang === 'pt' ? 'pt-BR' : 'en';
}

export function getLanguage(): Language {
  return currentLang;
}

export function t(
  key: TranslationKey,
  vars?: Record<string, string | number>
): string {
  const dict = currentLang === 'pt' ? pt : en;
  let str = dict[key] ?? pt[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      str = str.replaceAll(`{${k}}`, String(v));
    }
  }
  return str;
}

export function categoryName(cat: Category, lang: Language = currentLang): string {
  return lang === 'pt' ? cat.namePt : cat.nameEn;
}

export function categoryGroupLabel(cat: Category, lang: Language = currentLang): string {
  return lang === 'pt' ? cat.groupLabelPt : cat.groupLabelEn;
}

export function categoryItemLabel(cat: Category, lang: Language = currentLang): string {
  return lang === 'pt' ? cat.itemLabelPt : cat.itemLabelEn;
}

export function formatDateTime(iso: string, lang: Language = currentLang): string {
  try {
    return new Intl.DateTimeFormat(lang === 'pt' ? 'pt-BR' : 'en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let idx = 0;
  let val = bytes;
  while (val >= 1024 && idx < units.length - 1) {
    val /= 1024;
    idx++;
  }
  return `${idx === 0 ? Math.round(val) : val.toFixed(1)} ${units[idx]}`;
}
