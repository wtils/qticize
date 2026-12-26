export type Language = 'pt' | 'en';
export type Theme = 'light' | 'dark';
export type SpellcheckMode = 'native' | 'custom';

export type WorkStatus =
  | 'completed'
  | 'in_progress'
  | 'paused'
  | 'dropped'
  | 'planned';

export type AspectRatioType = 'poster' | 'square' | 'wide';

export interface Category {
  id: string;
  namePt: string;
  nameEn: string;
  groupLabelPt: string;
  groupLabelEn: string;
  itemLabelPt: string;
  itemLabelEn: string;
  aspectRatio: AspectRatioType;
  isCustom: boolean;
}

export interface Folder {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CompressionMeta {
  alg: number; // 0=raw, 1=dict, 2=deflate, 3=dict+deflate
  lang: Language;
  rawBytes: number;
  storedBytes: number;
}

export interface Work {
  id: string;
  /** Persistent cross-device UUID shared in work & review links for automatic matching */
  uuid: string;
  title: string;
  categoryId: string;
  folderId: string | null;
  status: WorkStatus;
  description: string;
  year: string;
  creator: string;
  localCoverId: string | null;
  shareCoverUrl: string;
  /** Explicit overall rating chosen manually by the user (0.5 - 5.0) */
  manualRating: number | null;
  createdAt: string;
  updatedAt: string;
  descriptionMeta?: CompressionMeta;
}

export interface Season {
  id: string;
  uuid: string;
  workId: string;
  number: number;
  title: string;
  /** Optional additional overall rating chosen manually for this season (0.5 - 5.0) */
  manualRating: number | null;
  order: number;
  createdAt: string;
  updatedAt: string;
}

export interface Chapter {
  id: string;
  uuid: string;
  workId: string;
  seasonId: string | null;
  number: number;
  title: string;
  description: string;
  localCoverId: string | null;
  shareCoverUrl: string;
  order: number;
  createdAt: string;
  updatedAt: string;
  descriptionMeta?: CompressionMeta;
}

export interface Review {
  id: string;
  workId: string;
  seasonId: string | null;
  chapterId: string | null; // null = work-level review, non-null = chapter/episode review
  title: string;
  rating: number; // 0.5 to 5.0 in 0.5 increments
  body: string;
  lang: Language;
  createdAt: string; // Exact posting ISO date & time
  updatedAt: string;
  bodyMeta?: CompressionMeta;
}

export interface StoredImage {
  id: string;
  kind: 'work_cover' | 'chapter_cover' | 'avatar';
  ownerId: string;
  mimeType: string;
  blob: Blob;
  bytes: number;
  width: number;
  height: number;
  createdAt: string;
}

export interface LocalProfile {
  displayName: string;
  bio: string; // Local only, never shared in hash
  localAvatarId: string | null; // Local only, never shared in hash
  shareAvatarUrl: string; // Optional external URL used only when sharing
}

export interface AppSettings {
  language: Language;
  theme: Theme;
  spellcheckMode: SpellcheckMode;
  disableExternalLinksGlobally: boolean;
  /** Tracks whether the user explicitly toggled disableExternalLinksGlobally */
  externalLinksUserOverride?: boolean;
  updatedAt: string;
}

export interface LanguageTransition {
  id: string;
  from: Language;
  to: Language;
  timestamp: string;
  reviewsCount: number;
  recompressed: boolean;
}

export interface StorageAnalytics {
  quotaBytes: number | null;
  usageBytes: number | null;
  worksCount: number;
  seasonsCount: number;
  chaptersCount: number;
  reviewsCount: number;
  foldersCount: number;
  customDictCount: number;
  rawTextBytes: number;
  compressedTextBytes: number;
  savingsPercent: number;
  workCoversBytes: number;
  workCoversCount: number;
  chapterCoversBytes: number;
  chapterCoversCount: number;
  avatarBytes: number;
  orphanImagesCount: number;
  reviewsByLang: { pt: number; en: number };
  algBreakdown: Record<number, number>;
  languageTransitions: LanguageTransition[];
}

export interface WorkRatingSummary {
  /** User's explicit overall rating for the work (or fallback to work reviews avg if not set) */
  manualRating: number | null;
  /** Average of all work-level reviews */
  workReviewsAvg: number | null;
  workReviewsCount: number;
  /** Average of all chapter/episode reviews across seasons */
  episodesAvg: number | null;
  episodesReviewsCount: number;
  /** Average computed across seasons (using each season's episode average or season manual rating) */
  seasonsAvg: number | null;
}

export interface SeasonRatingSummary {
  seasonId: string;
  manualRating: number | null;
  episodesAvg: number | null;
  episodesReviewsCount: number;
  chaptersCount: number;
}

export interface SharePayload {
  v: 1;
  l: Language;
  a: string; // Author displayName
  au?: string; // Author shareAvatarUrl (optional)
  /** Cross-device UUID of the Work so importing a review attaches automatically */
  wuId?: string;
  suId?: string; // Season UUID (optional)
  cuId?: string; // Chapter UUID (optional)
  w: string; // Work title
  c: string; // Category label
  cid?: string; // Category ID (optional)
  wu?: string; // Work shareCoverUrl (optional)
  sn?: string; // Season title (if chapter review)
  snum?: number; // Season number (optional)
  cn?: string; // Chapter title (if chapter review)
  cnum?: number; // Chapter number (optional)
  cu?: string; // Chapter shareCoverUrl (optional)
  rt: string; // Review title
  r: number; // Review rating (0.5 - 5.0)
  wm?: number; // Work manual overall rating (optional)
  wa?: number; // Work episodes/seasons average (optional)
  sa?: number; // Season average (optional)
  sm?: number; // Season manual rating (optional)
  b: string; // Review body markdown
  ts: string; // Review createdAt ISO timestamp
  ed?: string; // Review updatedAt ISO timestamp (if edited)
  nl?: 1; // If sharer disabled/stripped links
}

export interface SharedWorkSeasonItem {
  u: string; // Season UUID
  n: number; // Season number
  t: string; // Season title
}

export interface SharedWorkChapterItem {
  u: string; // Chapter UUID
  su?: string; // Parent season UUID (optional if ungrouped)
  n: number; // Chapter number
  t: string; // Chapter title
  d?: string; // Chapter description (optional)
  cu?: string; // Chapter shareCoverUrl (optional)
}

export interface WorkSharePayload {
  v: 1;
  kind: 'work';
  l: Language;
  u: string; // Work UUID
  a: string; // Shared by displayName
  au?: string; // Shared by avatar URL (optional)
  w: string; // Work title
  c: string; // Category label
  cid: string; // Category ID
  yr?: string; // Year
  cr?: string; // Creator / Director / Author
  d?: string; // Work description / synopsis
  wu?: string; // Work shareCoverUrl (optional)
  ss: SharedWorkSeasonItem[]; // All seasons (no reviews!)
  cs: SharedWorkChapterItem[]; // All chapters/episodes (no reviews!)
  ts: string; // Share timestamp
}

export interface ExternalResourceInfo {
  role: 'work_cover' | 'chapter_cover' | 'author_avatar' | 'body_link';
  url: string;
  host: string;
  protocol: string;
}

export interface BackupData {
  format: 'qticize-backup';
  version: 1;
  exportedAt: string;
  includesImages: boolean;
  profile: LocalProfile;
  settings: AppSettings;
  customCategories: Category[];
  customDictionary: string[];
  folders: Folder[];
  works: Work[];
  seasons: Season[];
  chapters: Chapter[];
  reviews: Review[];
  languageTransitions: LanguageTransition[];
  images?: Array<{
    id: string;
    kind: StoredImage['kind'];
    ownerId: string;
    mimeType: string;
    width: number;
    height: number;
    createdAt: string;
    dataBase64: string;
  }>;
}
