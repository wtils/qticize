import type { Language } from '../types.js';
import { addCustomDictionaryWord, getCustomDictionary } from './db.js';

/**
 * Optional self-hosted client-side spellchecker (PT-BR & EN-US).
 * - Zero overhead until the user enables custom spellcheck mode.
 * - Lazy-loads gzipped self-hosted wordlists from ./assets/dicts/{lang}.dict.gz
 *   using native browser DecompressionStream (no external CDN requests).
 * - Supports user's custom dictionary persisted in IndexedDB.
 */

export interface Misspelling {
  word: string;
  normalized: string;
  start: number;
  end: number;
  suggestions: string[];
}

const loadedDicts = new Map<Language, Set<string>>();
const loadingPromises = new Map<Language, Promise<Set<string>>>();
let customWordsSet = new Set<string>();
let customLoaded = false;

export async function refreshCustomDictionary(): Promise<Set<string>> {
  const list = await getCustomDictionary();
  customWordsSet = new Set(list.map((w) => w.toLowerCase()));
  customLoaded = true;
  return customWordsSet;
}

export async function addWordToUserDictionary(word: string): Promise<void> {
  const clean = word.trim().toLowerCase();
  if (!clean) return;
  await addCustomDictionaryWord(clean);
  customWordsSet.add(clean);
}

export async function ensureDictionaryLoaded(lang: Language): Promise<Set<string>> {
  if (!customLoaded) {
    await refreshCustomDictionary();
  }
  const existing = loadedDicts.get(lang);
  if (existing) return existing;

  const inflight = loadingPromises.get(lang);
  if (inflight) return inflight;

  const p = (async () => {
    const url = `./assets/dicts/${lang}.dict.gz`;
    const res = await fetch(url);
    if (!res.ok) {
      throw new Error(`Could not load dictionary (${lang}): HTTP ${res.status}`);
    }

    let text: string;
    if (typeof DecompressionStream !== 'undefined' && res.body) {
      const decompressed = res.body.pipeThrough(new DecompressionStream('gzip'));
      text = await new Response(decompressed).text();
    } else {
      text = await res.text();
    }

    const set = new Set<string>();
    for (const line of text.split('\n')) {
      const w = line.trim();
      if (w) set.add(w);
    }
    loadedDicts.set(lang, set);
    loadingPromises.delete(lang);
    return set;
  })();

  loadingPromises.set(lang, p);
  return p;
}

export function isDictionaryLoaded(lang: Language): boolean {
  return loadedDicts.has(lang);
}

const PT_CHARS = 'aáàâãbcçdeéêfghiíjklmnoóôõpqrstuúüvwxyz';
const EN_CHARS = 'abcdefghijklmnopqrstuvwxyz';

/**
 * Generates fast 1-edit (and selective accent-folding) suggestions
 * against the loaded dictionary Set.
 */
function generateSuggestions(word: string, dict: Set<string>, lang: Language): string[] {
  const suggestions: string[] = [];
  const seen = new Set<string>();
  const alphabet = lang === 'pt' ? PT_CHARS : EN_CHARS;

  const pushIfValid = (cand: string) => {
    if (cand.length < 2 || seen.has(cand)) return;
    if (dict.has(cand) || customWordsSet.has(cand)) {
      seen.add(cand);
      suggestions.push(cand);
    }
  };

  // 1. Accent / cedilla restoration for Portuguese (very common typo!)
  if (lang === 'pt') {
    const accentMap: Record<string, string[]> = {
      a: ['á', 'à', 'â', 'ã'],
      e: ['é', 'ê'],
      i: ['í'],
      o: ['ó', 'ô', 'õ'],
      u: ['ú', 'ü'],
      c: ['ç'],
    };
    for (let i = 0; i < word.length; i++) {
      const alts = accentMap[word[i]];
      if (alts) {
        for (const a of alts) {
          pushIfValid(word.slice(0, i) + a + word.slice(i + 1));
        }
      }
    }
  }

  // 2. Transpositions (adjacent swaps)
  for (let i = 0; i < word.length - 1; i++) {
    pushIfValid(word.slice(0, i) + word[i + 1] + word[i] + word.slice(i + 2));
  }

  // 3. Deletions
  for (let i = 0; i < word.length; i++) {
    pushIfValid(word.slice(0, i) + word.slice(i + 1));
  }

  // 4. Replacements
  for (let i = 0; i < word.length; i++) {
    for (let c = 0; c < alphabet.length; c++) {
      const ch = alphabet[c];
      if (ch !== word[i]) {
        pushIfValid(word.slice(0, i) + ch + word.slice(i + 1));
      }
    }
  }

  // 5. Insertions
  for (let i = 0; i <= word.length; i++) {
    for (let c = 0; c < alphabet.length; c++) {
      pushIfValid(word.slice(0, i) + alphabet[c] + word.slice(i));
    }
  }

  return suggestions.slice(0, 6);
}

/**
 * Checks a Markdown text for misspelled words, ignoring URLs, inline code,
 * fenced code blocks, numbers, and single-letter tokens.
 */
export async function checkSpelling(
  text: string,
  lang: Language
): Promise<Misspelling[]> {
  const dict = await ensureDictionaryLoaded(lang);

  // Mask out code blocks, inline code, and URLs while preserving exact character indices
  const masked = text
    .replace(/```[\s\S]*?```/g, (m) => ' '.repeat(m.length))
    .replace(/`[^`\n]*`/g, (m) => ' '.repeat(m.length))
    .replace(/https?:\/\/[^\s)]+/gi, (m) => ' '.repeat(m.length));

  const wordRe = /[A-Za-zÁÀÂÃÉÊÍÓÔÕÚÜÇáàâãéêíóôõúüç]+(?:['-][A-Za-zÁÀÂÃÉÊÍÓÔÕÚÜÇáàâãéêíóôõúüç]+)*/g;
  const results: Misspelling[] = [];
  const suggestionCache = new Map<string, string[]>();

  let m: RegExpExecArray | null;
  while ((m = wordRe.exec(masked)) !== null) {
    const raw = m[0];
    if (raw.length <= 1) continue;
    // Skip ALL-CAPS acronyms (e.g. CGI, RPG, HBO, OST)
    if (raw.length <= 5 && raw === raw.toUpperCase() && /[A-Z]/.test(raw)) continue;

    const norm = raw.toLowerCase();
    if (dict.has(norm) || customWordsSet.has(norm)) continue;

    // For hyphenated words (e.g. bem-feito, sci-fi), accept if all parts exist in dict
    if (norm.includes('-')) {
      const parts = norm.split('-').filter(Boolean);
      const clitics = new Set(['me', 'te', 'se', 'lhe', 'lhes', 'nos', 'vos', 'lo', 'la', 'los', 'las', 'no', 'na', 'nos', 'nas']);
      const allValid = parts.every(
        (p) => p.length <= 1 || dict.has(p) || customWordsSet.has(p) || (lang === 'pt' && clitics.has(p))
      );
      if (allValid) continue;
    }

    // For English contractions/possessives (e.g. character's, don't)
    if (norm.includes("'")) {
      const base = norm.replace(/'s$/, '');
      if (dict.has(base) || customWordsSet.has(base)) continue;
    }

    // Simple PT regular verb / plural suffix tolerance for less common inflections
    if (lang === 'pt' && isLikelyValidPtInflection(norm, dict)) continue;

    let suggestions = suggestionCache.get(norm);
    if (!suggestions) {
      suggestions = generateSuggestions(norm, dict, lang);
      suggestionCache.set(norm, suggestions);
    }

    results.push({
      word: raw,
      normalized: norm,
      start: m.index,
      end: m.index + raw.length,
      suggestions,
    });

    if (results.length >= 120) break;
  }

  return results;
}

function isLikelyValidPtInflection(word: string, dict: Set<string>): boolean {
  if (word.length < 4) return false;
  // Common PT verb endings (-ando, -endo, -indo, -ava, -avam, -ou, -aram, -eram, -iram, -ei, -emos, -iam, -aria, -esse, -sse)
  const rules: Array<[RegExp, string[]]> = [
    [/ando$/, ['ar']],
    [/endo$/, ['er']],
    [/indo$/, ['ir']],
    [/ado$/, ['ar']],
    [/ada$/, ['ar']],
    [/ados$/, ['ar']],
    [/adas$/, ['ar']],
    [/ido$/, ['er', 'ir']],
    [/ida$/, ['er', 'ir']],
    [/idos$/, ['er', 'ir']],
    [/idas$/, ['er', 'ir']],
    [/ava$/, ['ar']],
    [/avam$/, ['ar']],
    [/ávamos$/, ['ar']],
    [/ou$/, ['ar']],
    [/aram$/, ['ar']],
    [/eram$/, ['er']],
    [/iram$/, ['ir']],
    [/ei$/, ['ar']],
    [/emos$/, ['ar', 'er']],
    [/imos$/, ['ir']],
    [/aria$/, ['ar']],
    [/eria$/, ['er']],
    [/iria$/, ['ir']],
    [/asse$/, ['ar']],
    [/esse$/, ['er']],
    [/isse$/, ['ir']],
    [/mente$/, ['', 'o', 'a']],
    [/ções$/, ['ção']],
    [/s$/, ['']],
  ];

  for (const [re, replacements] of rules) {
    if (re.test(word)) {
      const stem = word.replace(re, '');
      if (stem.length < 2) continue;
      for (const rep of replacements) {
        if (dict.has(stem + rep)) return true;
      }
    }
  }
  return false;
}
