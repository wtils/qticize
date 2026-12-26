import type {
  AppSettings,
  Category,
  Chapter,
  Folder,
  Language,
  LocalProfile,
  Review,
  Season,
  Theme,
  Work,
  WorkStatus,
} from './types.js';
import {
  BUILTIN_CATEGORIES,
  DEFAULT_PROFILE,
  DEFAULT_SETTINGS,
  getAllCategories,
  getChapters,
  getFolders,
  getImage,
  getProfile,
  getReviews,
  getSeasons,
  getSettings,
  getWorks,
  recordLanguageTransition,
  saveSettings,
} from './core/db.js';
import { getCachedObjectUrl } from './core/image.js';
import { setLanguage } from './i18n/index.js';

export type SortMode = 'recent' | 'title' | 'manual_rating' | 'episodes_avg';

export interface AppState {
  settings: AppSettings;
  profile: LocalProfile;
  categories: Category[];
  folders: Folder[];
  works: Work[];
  seasons: Season[];
  chapters: Chapter[];
  reviews: Review[];
  // UI Navigation
  selectedFolderId: string | null; // null = All Works, '__none__' = Uncategorized
  selectedCategoryId: string; // 'all' or categoryId
  selectedStatus: WorkStatus | 'all';
  sortBy: SortMode;
  activeWorkId: string | null;
  activeWorkTab: 'reviews' | 'chapters';
  mobileSidebarOpen: boolean;
}

export const state: AppState = {
  settings: { ...DEFAULT_SETTINGS },
  profile: { ...DEFAULT_PROFILE },
  categories: [...BUILTIN_CATEGORIES],
  folders: [],
  works: [],
  seasons: [],
  chapters: [],
  reviews: [],
  selectedFolderId: null,
  selectedCategoryId: 'all',
  selectedStatus: 'all',
  sortBy: 'recent',
  activeWorkId: null,
  activeWorkTab: 'reviews',
  mobileSidebarOpen: false,
};

const listeners = new Set<() => void>();

export function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function notify(): void {
  for (const fn of listeners) fn();
}

export function applyTheme(theme: Theme): void {
  document.documentElement.dataset.theme = theme;
  const meta = document.getElementById('meta-theme-color');
  if (meta) {
    meta.setAttribute('content', theme === 'dark' ? '#181a1e' : '#ffffff');
  }
}

export async function loadAllState(): Promise<void> {
  const [settings, profile, categories, folders, works, seasons, chapters, reviews] =
    await Promise.all([
      getSettings(),
      getProfile(),
      getAllCategories(),
      getFolders(),
      getWorks(),
      getSeasons(),
      getChapters(),
      getReviews(),
    ]);

  state.settings = settings;
  state.profile = profile;
  state.categories = categories;
  state.folders = folders;
  state.works = works;
  state.seasons = seasons;
  state.chapters = chapters;
  state.reviews = reviews;

  setLanguage(settings.language);
  applyTheme(settings.theme);

  if (state.activeWorkId && !works.some((w) => w.id === state.activeWorkId)) {
    state.activeWorkId = null;
  }

  notify();
}

export async function switchTheme(theme: Theme): Promise<void> {
  state.settings = { ...state.settings, theme, updatedAt: new Date().toISOString() };
  applyTheme(theme);
  await saveSettings(state.settings);
  notify();
}

export async function switchLanguage(lang: Language): Promise<void> {
  const prev = state.settings.language;
  if (prev === lang) return;
  state.settings = { ...state.settings, language: lang, updatedAt: new Date().toISOString() };
  setLanguage(lang);
  await saveSettings(state.settings);
  await recordLanguageTransition(prev, lang, false);
  notify();
}

export function getCategoryById(id: string): Category {
  return (
    state.categories.find((c) => c.id === id) ||
    BUILTIN_CATEGORIES[BUILTIN_CATEGORIES.length - 1]
  );
}

export function getFolderDescendantIds(folderId: string): Set<string> {
  const ids = new Set<string>([folderId]);
  let added = true;
  while (added) {
    added = false;
    for (const f of state.folders) {
      if (f.parentId && ids.has(f.parentId) && !ids.has(f.id)) {
        ids.add(f.id);
        added = true;
      }
    }
  }
  return ids;
}

export function getFolderPath(folderId: string | null): Folder[] {
  if (!folderId || folderId === '__none__') return [];
  const path: Folder[] = [];
  let cur = state.folders.find((f) => f.id === folderId);
  const guard = new Set<string>();
  while (cur && !guard.has(cur.id)) {
    guard.add(cur.id);
    path.unshift(cur);
    cur = cur.parentId ? state.folders.find((f) => f.id === cur!.parentId) : undefined;
  }
  return path;
}

export async function resolveImageUrl(imageId: string | null | undefined): Promise<string | null> {
  if (!imageId) return null;
  const img = await getImage(imageId);
  if (!img) return null;
  return getCachedObjectUrl(img.id, img.blob);
}
