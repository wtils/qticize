import type {
  AppSettings,
  BackupData,
  Category,
  Chapter,
  CompressionMeta,
  Folder,
  Language,
  LanguageTransition,
  LocalProfile,
  Review,
  Season,
  StorageAnalytics,
  StoredImage,
  Work,
} from '../types.js';
import {
  compressText,
  decompressText,
  detectTextLanguage,
} from './compression.js';
import {
  base64ToBlob,
  blobToBase64,
  revokeCachedObjectUrl,
} from './image.js';

const DB_NAME = 'qticize_db';
const DB_VERSION = 1;

export const BUILTIN_CATEGORIES: Category[] = [
  {
    id: 'movie',
    namePt: 'Filmes',
    nameEn: 'Movies',
    groupLabelPt: 'Atos',
    groupLabelEn: 'Acts',
    itemLabelPt: 'Cenas',
    itemLabelEn: 'Scenes',
    aspectRatio: 'poster',
    isCustom: false,
  },
  {
    id: 'series',
    namePt: 'Séries',
    nameEn: 'Series',
    groupLabelPt: 'Temporadas',
    groupLabelEn: 'Seasons',
    itemLabelPt: 'Episódios',
    itemLabelEn: 'Episodes',
    aspectRatio: 'poster',
    isCustom: false,
  },
  {
    id: 'anime',
    namePt: 'Animes',
    nameEn: 'Anime',
    groupLabelPt: 'Temporadas',
    groupLabelEn: 'Seasons',
    itemLabelPt: 'Episódios',
    itemLabelEn: 'Episodes',
    aspectRatio: 'poster',
    isCustom: false,
  },
  {
    id: 'manga',
    namePt: 'Mangás',
    nameEn: 'Manga',
    groupLabelPt: 'Volumes',
    groupLabelEn: 'Volumes',
    itemLabelPt: 'Capítulos',
    itemLabelEn: 'Chapters',
    aspectRatio: 'poster',
    isCustom: false,
  },
  {
    id: 'book',
    namePt: 'Livros',
    nameEn: 'Books',
    groupLabelPt: 'Partes',
    groupLabelEn: 'Parts',
    itemLabelPt: 'Capítulos',
    itemLabelEn: 'Chapters',
    aspectRatio: 'poster',
    isCustom: false,
  },
  {
    id: 'game',
    namePt: 'Jogos',
    nameEn: 'Games',
    groupLabelPt: 'Atos',
    groupLabelEn: 'Acts',
    itemLabelPt: 'Capítulos',
    itemLabelEn: 'Chapters',
    aspectRatio: 'poster',
    isCustom: false,
  },
  {
    id: 'music',
    namePt: 'Músicas & Álbuns',
    nameEn: 'Music & Albums',
    groupLabelPt: 'Discos',
    groupLabelEn: 'Discs',
    itemLabelPt: 'Faixas',
    itemLabelEn: 'Tracks',
    aspectRatio: 'square',
    isCustom: false,
  },
  {
    id: 'comic',
    namePt: 'HQs & Quadrinhos',
    nameEn: 'Comics',
    groupLabelPt: 'Arcos',
    groupLabelEn: 'Arcs',
    itemLabelPt: 'Edições',
    itemLabelEn: 'Issues',
    aspectRatio: 'poster',
    isCustom: false,
  },
  {
    id: 'documentary',
    namePt: 'Documentários',
    nameEn: 'Documentaries',
    groupLabelPt: 'Partes',
    groupLabelEn: 'Parts',
    itemLabelPt: 'Episódios',
    itemLabelEn: 'Episodes',
    aspectRatio: 'poster',
    isCustom: false,
  },
  {
    id: 'other',
    namePt: 'Outros',
    nameEn: 'Other',
    groupLabelPt: 'Grupos',
    groupLabelEn: 'Groups',
    itemLabelPt: 'Capítulos',
    itemLabelEn: 'Chapters',
    aspectRatio: 'poster',
    isCustom: false,
  },
];

export const DEFAULT_PROFILE: LocalProfile = {
  displayName: '',
  bio: '',
  localAvatarId: null,
  shareAvatarUrl: '',
};

export const DEFAULT_SETTINGS: AppSettings = {
  language:
    typeof navigator !== 'undefined' && navigator.language.toLowerCase().startsWith('pt')
      ? 'pt'
      : 'en',
  theme:
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches
      ? 'dark'
      : 'light',
  spellcheckMode: 'native',
  disableExternalLinksGlobally: true,
  externalLinksUserOverride: false,
  updatedAt: new Date().toISOString(),
};

interface StoredWorkRecord extends Omit<Work, 'description'> {
  description?: string;
  descriptionCompressed?: Uint8Array;
  descriptionMeta?: CompressionMeta;
}

interface StoredChapterRecord extends Omit<Chapter, 'description'> {
  description?: string;
  descriptionCompressed?: Uint8Array;
  descriptionMeta?: CompressionMeta;
}

interface StoredReviewRecord extends Omit<Review, 'body'> {
  body?: string;
  bodyCompressed?: Uint8Array;
  bodyMeta?: CompressionMeta;
}

export function uid(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Generates a standard RFC-4122 UUID v4 for cross-device work/season/chapter identification. */
export function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint8Array(16);
    crypto.getRandomValues(buf);
    buf[6] = (buf[6] & 0x0f) | 0x40;
    buf[8] = (buf[8] & 0x3f) | 0x80;
    const hex = Array.from(buf, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

let dbPromise: Promise<IDBDatabase> | null = null;

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      const stores = [
        'folders',
        'works',
        'seasons',
        'chapters',
        'reviews',
        'images',
        'categories',
        'customDict',
        'transitions',
        'kv',
      ];
      for (const name of stores) {
        if (!db.objectStoreNames.contains(name)) {
          if (name === 'kv') {
            db.createObjectStore(name, { keyPath: 'key' });
          } else if (name === 'customDict') {
            db.createObjectStore(name, { keyPath: 'word' });
          } else {
            db.createObjectStore(name, { keyPath: 'id' });
          }
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function txGetAll<T>(db: IDBDatabase, storeName: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

function txGet<T>(db: IDBDatabase, storeName: string, key: IDBValidKey): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readonly');
    const req = tx.objectStore(storeName).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

function txPut<T>(db: IDBDatabase, storeName: string, value: T): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function txDelete(db: IDBDatabase, storeName: string, key: IDBValidKey): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function txClear(db: IDBDatabase, storeName: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    tx.objectStore(storeName).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// --- Settings & Profile ---

export async function getSettings(): Promise<AppSettings> {
  const db = await openDB();
  const row = await txGet<{ key: string; value: AppSettings }>(db, 'kv', 'settings');
  if (!row) {
    await txPut(db, 'kv', { key: 'settings', value: DEFAULT_SETTINGS });
    return { ...DEFAULT_SETTINGS };
  }
  const merged: AppSettings = { ...DEFAULT_SETTINGS, ...row.value };
  // Enforce safe default (global external links disabled) unless user explicitly opted out
  if (!row.value.externalLinksUserOverride && !merged.disableExternalLinksGlobally) {
    merged.disableExternalLinksGlobally = true;
    await txPut(db, 'kv', { key: 'settings', value: merged });
  }
  return merged;
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await openDB();
  await txPut(db, 'kv', {
    key: 'settings',
    value: { ...settings, updatedAt: new Date().toISOString() },
  });
}

export async function getProfile(): Promise<LocalProfile> {
  const db = await openDB();
  const row = await txGet<{ key: string; value: LocalProfile }>(db, 'kv', 'profile');
  if (!row) return { ...DEFAULT_PROFILE };
  return { ...DEFAULT_PROFILE, ...row.value };
}

export async function saveProfile(profile: LocalProfile): Promise<void> {
  const db = await openDB();
  await txPut(db, 'kv', { key: 'profile', value: profile });
}

// --- Categories ---

export async function getCustomCategories(): Promise<Category[]> {
  const db = await openDB();
  return txGetAll<Category>(db, 'categories');
}

export async function getAllCategories(): Promise<Category[]> {
  const custom = await getCustomCategories();
  return [...BUILTIN_CATEGORIES, ...custom];
}

export async function saveCustomCategory(cat: Category): Promise<void> {
  const db = await openDB();
  await txPut(db, 'categories', { ...cat, isCustom: true });
}

export async function deleteCustomCategory(id: string): Promise<void> {
  const db = await openDB();
  await txDelete(db, 'categories', id);
}

// --- Folders ---

export async function getFolders(): Promise<Folder[]> {
  const db = await openDB();
  const list = await txGetAll<Folder>(db, 'folders');
  return list.sort((a, b) => a.name.localeCompare(b.name));
}

export async function saveFolder(folder: Folder): Promise<void> {
  const db = await openDB();
  await txPut(db, 'folders', folder);
}

export async function deleteFolderCascade(folderId: string): Promise<void> {
  const db = await openDB();
  const folders = await getFolders();
  const toDelete = new Set<string>([folderId]);

  let changed = true;
  while (changed) {
    changed = false;
    for (const f of folders) {
      if (f.parentId && toDelete.has(f.parentId) && !toDelete.has(f.id)) {
        toDelete.add(f.id);
        changed = true;
      }
    }
  }

  // Move works inside deleted folders back to root (null) so user never loses works accidentally
  const works = await getWorks();
  for (const w of works) {
    if (w.folderId && toDelete.has(w.folderId)) {
      await saveWork({ ...w, folderId: null, updatedAt: new Date().toISOString() });
    }
  }

  for (const id of toDelete) {
    await txDelete(db, 'folders', id);
  }
}

// --- Works (with compressed description) ---

export async function getWorks(): Promise<Work[]> {
  const db = await openDB();
  const raw = await txGetAll<StoredWorkRecord>(db, 'works');
  const out: Work[] = [];
  for (const r of raw) {
    let description = r.description ?? '';
    if (r.descriptionCompressed instanceof Uint8Array) {
      try {
        const dec = await decompressText(r.descriptionCompressed);
        description = dec.text;
      } catch {
        description = r.description ?? '';
      }
    }
    const { descriptionCompressed: _ignored, ...rest } = r;
    let uuid = rest.uuid;
    if (!uuid) {
      uuid = generateUuid();
      await txPut(db, 'works', { ...r, uuid });
    }
    out.push({ ...rest, uuid, description });
  }
  return out.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export async function saveWork(work: Work, fallbackLang: Language = 'pt'): Promise<Work> {
  const db = await openDB();
  const ensuredUuid = work.uuid || generateUuid();
  const lang = detectTextLanguage(work.description, fallbackLang);
  const comp = await compressText(work.description || '', lang);
  const record: StoredWorkRecord = {
    ...work,
    uuid: ensuredUuid,
    descriptionCompressed: comp.bytes,
    descriptionMeta: comp.meta,
  };
  delete record.description;
  await txPut(db, 'works', record);
  return { ...work, uuid: ensuredUuid, descriptionMeta: comp.meta };
}

export async function deleteWorkCascade(workId: string): Promise<void> {
  const db = await openDB();
  const [works, seasons, chapters, reviews] = await Promise.all([
    getWorks(),
    getSeasons(),
    getChapters(),
    getReviews(),
  ]);
  const work = works.find((w) => w.id === workId);
  if (work?.localCoverId) {
    await deleteImage(work.localCoverId);
  }
  for (const ch of chapters.filter((c) => c.workId === workId)) {
    if (ch.localCoverId) await deleteImage(ch.localCoverId);
    await txDelete(db, 'chapters', ch.id);
  }
  for (const s of seasons.filter((x) => x.workId === workId)) {
    await txDelete(db, 'seasons', s.id);
  }
  for (const r of reviews.filter((x) => x.workId === workId)) {
    await txDelete(db, 'reviews', r.id);
  }
  await txDelete(db, 'works', workId);
}

// --- Seasons ---

export async function getSeasons(): Promise<Season[]> {
  const db = await openDB();
  const list = await txGetAll<Season>(db, 'seasons');
  for (const s of list) {
    if (!s.uuid) {
      s.uuid = generateUuid();
      await txPut(db, 'seasons', s);
    }
  }
  return list.sort((a, b) => a.order - b.order || a.number - b.number);
}

export async function saveSeason(season: Season): Promise<void> {
  const db = await openDB();
  await txPut(db, 'seasons', { ...season, uuid: season.uuid || generateUuid() });
}

export async function deleteSeasonCascade(seasonId: string): Promise<void> {
  const db = await openDB();
  const [chapters, reviews] = await Promise.all([getChapters(), getReviews()]);
  const chIds = new Set<string>();
  for (const ch of chapters.filter((c) => c.seasonId === seasonId)) {
    chIds.add(ch.id);
    if (ch.localCoverId) await deleteImage(ch.localCoverId);
    await txDelete(db, 'chapters', ch.id);
  }
  for (const r of reviews) {
    if (r.seasonId === seasonId || (r.chapterId && chIds.has(r.chapterId))) {
      await txDelete(db, 'reviews', r.id);
    }
  }
  await txDelete(db, 'seasons', seasonId);
}

// --- Chapters (with compressed description) ---

export async function getChapters(): Promise<Chapter[]> {
  const db = await openDB();
  const raw = await txGetAll<StoredChapterRecord>(db, 'chapters');
  const out: Chapter[] = [];
  for (const r of raw) {
    let description = r.description ?? '';
    if (r.descriptionCompressed instanceof Uint8Array) {
      try {
        const dec = await decompressText(r.descriptionCompressed);
        description = dec.text;
      } catch {
        description = r.description ?? '';
      }
    }
    const { descriptionCompressed: _ignored, ...rest } = r;
    let uuid = rest.uuid;
    if (!uuid) {
      uuid = generateUuid();
      await txPut(db, 'chapters', { ...r, uuid });
    }
    out.push({ ...rest, uuid, description });
  }
  return out.sort((a, b) => a.order - b.order || a.number - b.number);
}

export async function saveChapter(
  chapter: Chapter,
  fallbackLang: Language = 'pt'
): Promise<Chapter> {
  const db = await openDB();
  const ensuredUuid = chapter.uuid || generateUuid();
  const lang = detectTextLanguage(chapter.description, fallbackLang);
  const comp = await compressText(chapter.description || '', lang);
  const record: StoredChapterRecord = {
    ...chapter,
    uuid: ensuredUuid,
    descriptionCompressed: comp.bytes,
    descriptionMeta: comp.meta,
  };
  delete record.description;
  await txPut(db, 'chapters', record);
  return { ...chapter, uuid: ensuredUuid, descriptionMeta: comp.meta };
}

export async function deleteChapterCascade(chapterId: string): Promise<void> {
  const db = await openDB();
  const [chapters, reviews] = await Promise.all([getChapters(), getReviews()]);
  const ch = chapters.find((c) => c.id === chapterId);
  if (ch?.localCoverId) await deleteImage(ch.localCoverId);
  for (const r of reviews.filter((x) => x.chapterId === chapterId)) {
    await txDelete(db, 'reviews', r.id);
  }
  await txDelete(db, 'chapters', chapterId);
}

// --- Reviews (with PT/EN 2-stage compressed body) ---

export async function getReviews(): Promise<Review[]> {
  const db = await openDB();
  const raw = await txGetAll<StoredReviewRecord>(db, 'reviews');
  const out: Review[] = [];
  for (const r of raw) {
    let body = r.body ?? '';
    if (r.bodyCompressed instanceof Uint8Array) {
      try {
        const dec = await decompressText(r.bodyCompressed);
        body = dec.text;
      } catch {
        body = r.body ?? '';
      }
    }
    const { bodyCompressed: _ignored, ...rest } = r;
    out.push({ ...rest, body });
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function saveReview(review: Review): Promise<Review> {
  const db = await openDB();
  const effectiveLang = review.lang || detectTextLanguage(review.body, 'pt');
  const comp = await compressText(review.body || '', effectiveLang);
  const record: StoredReviewRecord = {
    ...review,
    lang: effectiveLang,
    bodyCompressed: comp.bytes,
    bodyMeta: comp.meta,
  };
  delete record.body;
  await txPut(db, 'reviews', record);
  return { ...review, lang: effectiveLang, bodyMeta: comp.meta };
}

export async function deleteReview(reviewId: string): Promise<void> {
  const db = await openDB();
  await txDelete(db, 'reviews', reviewId);
}

// --- Images ---

export async function saveImage(img: StoredImage): Promise<void> {
  const db = await openDB();
  await txPut(db, 'images', img);
}

export async function getImage(id: string): Promise<StoredImage | undefined> {
  const db = await openDB();
  return txGet<StoredImage>(db, 'images', id);
}

export async function getAllImages(): Promise<StoredImage[]> {
  const db = await openDB();
  return txGetAll<StoredImage>(db, 'images');
}

export async function deleteImage(id: string): Promise<void> {
  const db = await openDB();
  revokeCachedObjectUrl(id);
  await txDelete(db, 'images', id);
}

// --- Custom User Spellcheck Dictionary ---

export async function getCustomDictionary(): Promise<string[]> {
  const db = await openDB();
  const rows = await txGetAll<{ word: string }>(db, 'customDict');
  return rows.map((r) => r.word).sort((a, b) => a.localeCompare(b));
}

export async function addCustomDictionaryWord(word: string): Promise<void> {
  const cleaned = word.trim().toLowerCase();
  if (!cleaned) return;
  const db = await openDB();
  await txPut(db, 'customDict', { word: cleaned, addedAt: new Date().toISOString() });
}

export async function removeCustomDictionaryWord(word: string): Promise<void> {
  const db = await openDB();
  await txDelete(db, 'customDict', word.trim().toLowerCase());
}

// --- Language Transitions & Recompression ---

export async function getLanguageTransitions(): Promise<LanguageTransition[]> {
  const db = await openDB();
  const list = await txGetAll<LanguageTransition>(db, 'transitions');
  return list.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

export async function recordLanguageTransition(
  from: Language,
  to: Language,
  recompress = false
): Promise<{ transition: LanguageTransition; savedDeltaBytes: number }> {
  const db = await openDB();
  const reviews = await getReviews();
  let savedDeltaBytes = 0;

  if (recompress) {
    const res = await reoptimizeAllCompression(to, false);
    savedDeltaBytes = res.savedDeltaBytes;
  }

  const transition: LanguageTransition = {
    id: uid('tr'),
    from,
    to,
    timestamp: new Date().toISOString(),
    reviewsCount: reviews.length,
    recompressed: recompress,
  };
  await txPut(db, 'transitions', transition);
  return { transition, savedDeltaBytes };
}

/**
 * Recompresses all reviews and descriptions in IndexedDB.
 * If forceLang is false, auto-detects each text's natural language (PT vs EN)
 * with fallbackLang, maximizing compression even in bilingual libraries.
 */
export async function reoptimizeAllCompression(
  fallbackLang: Language,
  forceLang = false
): Promise<{ processed: number; savedDeltaBytes: number }> {
  const [works, chapters, reviews] = await Promise.all([
    getWorks(),
    getChapters(),
    getReviews(),
  ]);

  let beforeStored = 0;
  let afterStored = 0;
  let processed = 0;

  for (const r of reviews) {
    beforeStored += r.bodyMeta?.storedBytes ?? new TextEncoder().encode(r.body).byteLength;
    const lang = forceLang ? fallbackLang : detectTextLanguage(r.body, r.lang || fallbackLang);
    const saved = await saveReview({ ...r, lang });
    afterStored += saved.bodyMeta?.storedBytes ?? 0;
    processed++;
  }

  for (const w of works) {
    beforeStored += w.descriptionMeta?.storedBytes ?? new TextEncoder().encode(w.description).byteLength;
    const lang = forceLang ? fallbackLang : detectTextLanguage(w.description, fallbackLang);
    const saved = await saveWork(w, lang);
    afterStored += saved.descriptionMeta?.storedBytes ?? 0;
    processed++;
  }

  for (const ch of chapters) {
    beforeStored += ch.descriptionMeta?.storedBytes ?? new TextEncoder().encode(ch.description).byteLength;
    const lang = forceLang ? fallbackLang : detectTextLanguage(ch.description, fallbackLang);
    const saved = await saveChapter(ch, lang);
    afterStored += saved.descriptionMeta?.storedBytes ?? 0;
    processed++;
  }

  return {
    processed,
    savedDeltaBytes: beforeStored - afterStored,
  };
}

// --- Storage Analytics & Maintenance ---

export async function getStorageAnalytics(): Promise<StorageAnalytics> {
  const [
    works,
    seasons,
    chapters,
    reviews,
    folders,
    images,
    profile,
    customDict,
    transitions,
  ] = await Promise.all([
    getWorks(),
    getSeasons(),
    getChapters(),
    getReviews(),
    getFolders(),
    getAllImages(),
    getProfile(),
    getCustomDictionary(),
    getLanguageTransitions(),
  ]);

  let quotaBytes: number | null = null;
  let usageBytes: number | null = null;
  if (typeof navigator !== 'undefined' && navigator.storage && navigator.storage.estimate) {
    try {
      const est = await navigator.storage.estimate();
      quotaBytes = est.quota ?? null;
      usageBytes = est.usage ?? null;
    } catch {
      // ignore
    }
  }

  let rawTextBytes = 0;
  let compressedTextBytes = 0;
  const reviewsByLang = { pt: 0, en: 0 };
  const algBreakdown: Record<number, number> = { 0: 0, 1: 0, 2: 0, 3: 0 };

  for (const r of reviews) {
    reviewsByLang[r.lang === 'en' ? 'en' : 'pt']++;
    if (r.bodyMeta) {
      rawTextBytes += r.bodyMeta.rawBytes;
      compressedTextBytes += r.bodyMeta.storedBytes;
      algBreakdown[r.bodyMeta.alg] = (algBreakdown[r.bodyMeta.alg] || 0) + 1;
    }
  }
  for (const w of works) {
    if (w.descriptionMeta) {
      rawTextBytes += w.descriptionMeta.rawBytes;
      compressedTextBytes += w.descriptionMeta.storedBytes;
    }
  }
  for (const c of chapters) {
    if (c.descriptionMeta) {
      rawTextBytes += c.descriptionMeta.rawBytes;
      compressedTextBytes += c.descriptionMeta.storedBytes;
    }
  }

  const savingsPercent =
    rawTextBytes > 0
      ? Math.max(0, Math.round(((rawTextBytes - compressedTextBytes) / rawTextBytes) * 1000) / 10)
      : 0;

  // Determine referenced image IDs to spot any orphans
  const referenced = new Set<string>();
  if (profile.localAvatarId) referenced.add(profile.localAvatarId);
  for (const w of works) if (w.localCoverId) referenced.add(w.localCoverId);
  for (const c of chapters) if (c.localCoverId) referenced.add(c.localCoverId);

  let workCoversBytes = 0;
  let workCoversCount = 0;
  let chapterCoversBytes = 0;
  let chapterCoversCount = 0;
  let avatarBytes = 0;
  let orphanImagesCount = 0;

  for (const img of images) {
    if (!referenced.has(img.id)) {
      orphanImagesCount++;
    }
    if (img.kind === 'work_cover') {
      workCoversBytes += img.bytes;
      workCoversCount++;
    } else if (img.kind === 'chapter_cover') {
      chapterCoversBytes += img.bytes;
      chapterCoversCount++;
    } else if (img.kind === 'avatar') {
      avatarBytes += img.bytes;
    }
  }

  return {
    quotaBytes,
    usageBytes,
    worksCount: works.length,
    seasonsCount: seasons.length,
    chaptersCount: chapters.length,
    reviewsCount: reviews.length,
    foldersCount: folders.length,
    customDictCount: customDict.length,
    rawTextBytes,
    compressedTextBytes,
    savingsPercent,
    workCoversBytes,
    workCoversCount,
    chapterCoversBytes,
    chapterCoversCount,
    avatarBytes,
    orphanImagesCount,
    reviewsByLang,
    algBreakdown,
    languageTransitions: transitions,
  };
}

export async function cleanOrphanImages(): Promise<number> {
  const [works, chapters, profile, images] = await Promise.all([
    getWorks(),
    getChapters(),
    getProfile(),
    getAllImages(),
  ]);
  const referenced = new Set<string>();
  if (profile.localAvatarId) referenced.add(profile.localAvatarId);
  for (const w of works) if (w.localCoverId) referenced.add(w.localCoverId);
  for (const c of chapters) if (c.localCoverId) referenced.add(c.localCoverId);

  let removed = 0;
  for (const img of images) {
    if (!referenced.has(img.id)) {
      await deleteImage(img.id);
      removed++;
    }
  }
  return removed;
}

// --- Full & Light Backup Export / Import ---

export async function exportBackup(includeImages: boolean): Promise<BackupData> {
  const [
    profile,
    settings,
    customCategories,
    customDictionary,
    folders,
    works,
    seasons,
    chapters,
    reviews,
    languageTransitions,
    images,
  ] = await Promise.all([
    getProfile(),
    getSettings(),
    getCustomCategories(),
    getCustomDictionary(),
    getFolders(),
    getWorks(),
    getSeasons(),
    getChapters(),
    getReviews(),
    getLanguageTransitions(),
    includeImages ? getAllImages() : Promise.resolve([]),
  ]);

  const backup: BackupData = {
    format: 'qticize-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    includesImages: includeImages,
    profile: includeImages ? profile : { ...profile, localAvatarId: null },
    settings,
    customCategories,
    customDictionary,
    folders,
    works: includeImages
      ? works
      : works.map((w) => ({ ...w, localCoverId: null })),
    seasons,
    chapters: includeImages
      ? chapters
      : chapters.map((c) => ({ ...c, localCoverId: null })),
    reviews,
    languageTransitions,
  };

  if (includeImages && images.length > 0) {
    backup.images = [];
    for (const img of images) {
      backup.images.push({
        id: img.id,
        kind: img.kind,
        ownerId: img.ownerId,
        mimeType: img.mimeType,
        width: img.width,
        height: img.height,
        createdAt: img.createdAt,
        dataBase64: await blobToBase64(img.blob),
      });
    }
  }

  return backup;
}

export async function importBackup(
  data: BackupData,
  mode: 'merge' | 'replace'
): Promise<void> {
  if (!data || data.format !== 'qticize-backup') {
    throw new Error('Invalid qticize backup file.');
  }

  const db = await openDB();
  if (mode === 'replace') {
    const stores = [
      'folders',
      'works',
      'seasons',
      'chapters',
      'reviews',
      'images',
      'categories',
      'customDict',
      'transitions',
    ];
    for (const s of stores) await txClear(db, s);
  }

  const fallbackLang: Language = data.settings?.language || 'pt';

  if (data.profile) await saveProfile(data.profile);
  if (data.settings) await saveSettings(data.settings);

  for (const cat of data.customCategories || []) {
    await saveCustomCategory(cat);
  }
  for (const word of data.customDictionary || []) {
    await addCustomDictionaryWord(word);
  }
  for (const folder of data.folders || []) {
    await saveFolder(folder);
  }
  for (const work of data.works || []) {
    await saveWork(work, fallbackLang);
  }
  for (const season of data.seasons || []) {
    await saveSeason(season);
  }
  for (const chapter of data.chapters || []) {
    await saveChapter(chapter, fallbackLang);
  }
  for (const review of data.reviews || []) {
    await saveReview(review);
  }
  for (const tr of data.languageTransitions || []) {
    await txPut(db, 'transitions', tr);
  }
  if (data.images) {
    for (const img of data.images) {
      const blob = base64ToBlob(img.dataBase64, img.mimeType);
      await saveImage({
        id: img.id,
        kind: img.kind,
        ownerId: img.ownerId,
        mimeType: img.mimeType,
        blob,
        bytes: blob.size,
        width: img.width,
        height: img.height,
        createdAt: img.createdAt,
      });
    }
  }
}

export async function clearAllData(): Promise<void> {
  const db = await openDB();
  const stores = [
    'folders',
    'works',
    'seasons',
    'chapters',
    'reviews',
    'images',
    'categories',
    'customDict',
    'transitions',
    'kv',
  ];
  for (const s of stores) await txClear(db, s);
}
