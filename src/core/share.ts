import type {
  Category,
  Chapter,
  ExternalResourceInfo,
  Language,
  LocalProfile,
  Review,
  Season,
  SharePayload,
  Work,
  WorkSharePayload,
} from '../types.js';
import {
  compressText,
  decompressText,
  detectTextLanguage,
  fromBase64Url,
  toBase64Url,
} from './compression.js';
import {
  extractMarkdownLinks,
  isSafeHttpUrl,
  stripExternalLinksFromMarkdown,
} from './markdown.js';
import { computeSeasonRatings, computeWorkRatings } from './ratings.js';

export interface ShareBuildOptions {
  stripLinks?: boolean;
  includeShareCoverUrl?: boolean;
  includeShareAvatarUrl?: boolean;
}

export interface BuiltShareLink {
  url: string;
  hashPayload: string;
  payload: SharePayload;
  rawJsonBytes: number;
  compressedBytes: number;
  urlLength: number;
  externalResources: ExternalResourceInfo[];
}

export interface BuiltWorkShareLink {
  url: string;
  hashPayload: string;
  payload: WorkSharePayload;
  rawJsonBytes: number;
  compressedBytes: number;
  urlLength: number;
  externalResources: ExternalResourceInfo[];
}

export function buildSharePayload(params: {
  review: Review;
  work: Work;
  category: Category;
  profile: LocalProfile;
  seasons: Season[];
  chapters: Chapter[];
  reviews: Review[];
  season?: Season | null;
  chapter?: Chapter | null;
  uiLang: Language;
  options?: ShareBuildOptions;
}): SharePayload {
  const {
    review,
    work,
    category,
    profile,
    seasons,
    chapters,
    reviews,
    season,
    chapter,
    uiLang,
    options = {},
  } = params;

  const lang = review.lang || detectTextLanguage(review.body, uiLang);
  const catLabel = lang === 'pt' ? category.namePt : category.nameEn;
  const workRatings = computeWorkRatings(work, seasons, chapters, reviews);

  const body = options.stripLinks
    ? stripExternalLinksFromMarkdown(review.body)
    : review.body;

  const payload: SharePayload = {
    v: 1,
    l: lang,
    a: profile.displayName.trim() || (lang === 'pt' ? 'Crítico Anônimo' : 'Anonymous Critic'),
    wuId: work.uuid,
    w: work.title,
    c: catLabel,
    cid: work.categoryId,
    rt: review.title,
    r: review.rating,
    b: body,
    ts: review.createdAt,
  };

  // Profile: ONLY displayName + optional shareAvatarUrl (never local avatar, never bio)
  if (
    options.includeShareAvatarUrl !== false &&
    profile.shareAvatarUrl &&
    isSafeHttpUrl(profile.shareAvatarUrl)
  ) {
    payload.au = profile.shareAvatarUrl.trim();
  }

  // Work cover: ONLY external shareCoverUrl (never local uploaded image)
  if (
    options.includeShareCoverUrl !== false &&
    work.shareCoverUrl &&
    isSafeHttpUrl(work.shareCoverUrl)
  ) {
    payload.wu = work.shareCoverUrl.trim();
  }

  if (workRatings.manualRating !== null) payload.wm = workRatings.manualRating;
  if (workRatings.seasonsAvg !== null) payload.wa = workRatings.seasonsAvg;

  if (season) {
    payload.suId = season.uuid;
    payload.sn = season.title;
    payload.snum = season.number;
    const sr = computeSeasonRatings(season, chapters, reviews);
    if (sr.episodesAvg !== null) payload.sa = sr.episodesAvg;
    if (sr.manualRating !== null) payload.sm = sr.manualRating;
  }

  if (chapter) {
    payload.cuId = chapter.uuid;
    payload.cn = chapter.title;
    payload.cnum = chapter.number;
    if (
      options.includeShareCoverUrl !== false &&
      chapter.shareCoverUrl &&
      isSafeHttpUrl(chapter.shareCoverUrl)
    ) {
      payload.cu = chapter.shareCoverUrl.trim();
    }
  }

  if (review.updatedAt && review.updatedAt !== review.createdAt) {
    payload.ed = review.updatedAt;
  }

  if (options.stripLinks) {
    payload.nl = 1;
  }

  return payload;
}

export async function createShareLink(
  payload: SharePayload
): Promise<BuiltShareLink> {
  const json = JSON.stringify(payload);
  const rawJsonBytes = new TextEncoder().encode(json).byteLength;
  const comp = await compressText(json, payload.l);
  const hashPayload = toBase64Url(comp.bytes);

  const base = `${window.location.origin}${window.location.pathname}`;
  const url = `${base}#/share/${hashPayload}`;

  return {
    url,
    hashPayload,
    payload,
    rawJsonBytes,
    compressedBytes: comp.bytes.byteLength,
    urlLength: url.length,
    externalResources: inspectExternalResources(payload),
  };
}

export async function decodeShareHash(hash: string): Promise<SharePayload | null> {
  const match = hash.match(/^#\/share\/([A-Za-z0-9_-]+)$/);
  if (!match) return null;
  try {
    const bytes = fromBase64Url(match[1]);
    const { text } = await decompressText(bytes);
    const parsed = JSON.parse(text) as SharePayload;
    if (!parsed || parsed.v !== 1 || typeof parsed.w !== 'string' || typeof parsed.b !== 'string') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

// --- Work Catalog Sharing (Work + Seasons + Chapters WITHOUT reviews) ---

export interface WorkShareBuildOptions {
  includeShareCoverUrls?: boolean;
  includeShareAvatarUrl?: boolean;
  includeChapterDescriptions?: boolean;
}

export function buildWorkSharePayload(params: {
  work: Work;
  category: Category;
  profile: LocalProfile;
  seasons: Season[];
  chapters: Chapter[];
  uiLang: Language;
  options?: WorkShareBuildOptions;
}): WorkSharePayload {
  const { work, category, profile, seasons, chapters, uiLang, options = {} } = params;
  const lang = detectTextLanguage(work.description || work.title, uiLang);
  const catLabel = lang === 'pt' ? category.namePt : category.nameEn;

  const workSeasons = seasons
    .filter((s) => s.workId === work.id)
    .sort((a, b) => a.order - b.order || a.number - b.number);
  const seasonUuidById = new Map(workSeasons.map((s) => [s.id, s.uuid]));

  const workChapters = chapters
    .filter((c) => c.workId === work.id)
    .sort((a, b) => a.order - b.order || a.number - b.number);

  const payload: WorkSharePayload = {
    v: 1,
    kind: 'work',
    l: lang,
    u: work.uuid,
    a: profile.displayName.trim() || (lang === 'pt' ? 'Crítico Anônimo' : 'Anonymous Critic'),
    w: work.title,
    c: catLabel,
    cid: work.categoryId,
    ss: workSeasons.map((s) => ({
      u: s.uuid,
      n: s.number,
      t: s.title,
    })),
    cs: workChapters.map((c) => {
      const item: WorkSharePayload['cs'][number] = {
        u: c.uuid,
        n: c.number,
        t: c.title,
      };
      if (c.seasonId && seasonUuidById.has(c.seasonId)) {
        item.su = seasonUuidById.get(c.seasonId);
      }
      if (options.includeChapterDescriptions !== false && c.description.trim()) {
        item.d = c.description.trim();
      }
      if (
        options.includeShareCoverUrls !== false &&
        c.shareCoverUrl &&
        isSafeHttpUrl(c.shareCoverUrl)
      ) {
        item.cu = c.shareCoverUrl.trim();
      }
      return item;
    }),
    ts: new Date().toISOString(),
  };

  if (work.year.trim()) payload.yr = work.year.trim();
  if (work.creator.trim()) payload.cr = work.creator.trim();
  if (work.description.trim()) payload.d = work.description.trim();

  if (
    options.includeShareCoverUrls !== false &&
    work.shareCoverUrl &&
    isSafeHttpUrl(work.shareCoverUrl)
  ) {
    payload.wu = work.shareCoverUrl.trim();
  }

  if (
    options.includeShareAvatarUrl !== false &&
    profile.shareAvatarUrl &&
    isSafeHttpUrl(profile.shareAvatarUrl)
  ) {
    payload.au = profile.shareAvatarUrl.trim();
  }

  return payload;
}

export async function createWorkShareLink(
  payload: WorkSharePayload
): Promise<BuiltWorkShareLink> {
  const json = JSON.stringify(payload);
  const rawJsonBytes = new TextEncoder().encode(json).byteLength;
  const comp = await compressText(json, payload.l);
  const hashPayload = toBase64Url(comp.bytes);

  const base = `${window.location.origin}${window.location.pathname}`;
  const url = `${base}#/work/${hashPayload}`;

  return {
    url,
    hashPayload,
    payload,
    rawJsonBytes,
    compressedBytes: comp.bytes.byteLength,
    urlLength: url.length,
    externalResources: inspectWorkExternalResources(payload),
  };
}

export async function decodeWorkShareHash(hash: string): Promise<WorkSharePayload | null> {
  const match = hash.match(/^#\/work\/([A-Za-z0-9_-]+)$/);
  if (!match) return null;
  try {
    const bytes = fromBase64Url(match[1]);
    const { text } = await decompressText(bytes);
    const parsed = JSON.parse(text) as WorkSharePayload;
    if (
      !parsed ||
      parsed.v !== 1 ||
      parsed.kind !== 'work' ||
      typeof parsed.w !== 'string' ||
      typeof parsed.u !== 'string' ||
      !Array.isArray(parsed.ss) ||
      !Array.isArray(parsed.cs)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function inspectExternalResources(payload: SharePayload): ExternalResourceInfo[] {
  const list: ExternalResourceInfo[] = [];
  const push = (role: ExternalResourceInfo['role'], url?: string) => {
    if (!url || !isSafeHttpUrl(url)) return;
    try {
      const parsed = new URL(url);
      list.push({
        role,
        url,
        host: parsed.hostname,
        protocol: parsed.protocol,
      });
    } catch {
      // ignore invalid URL
    }
  };

  push('work_cover', payload.wu);
  push('chapter_cover', payload.cu);
  push('author_avatar', payload.au);
  for (const link of extractMarkdownLinks(payload.b)) {
    push('body_link', link);
  }
  return list;
}

export function inspectWorkExternalResources(payload: WorkSharePayload): ExternalResourceInfo[] {
  const list: ExternalResourceInfo[] = [];
  const seen = new Set<string>();
  const push = (role: ExternalResourceInfo['role'], url?: string) => {
    if (!url || !isSafeHttpUrl(url)) return;
    const key = `${role}:${url}`;
    if (seen.has(key)) return;
    seen.add(key);
    try {
      const parsed = new URL(url);
      list.push({
        role,
        url,
        host: parsed.hostname,
        protocol: parsed.protocol,
      });
    } catch {
      // ignore invalid URL
    }
  };

  push('work_cover', payload.wu);
  push('author_avatar', payload.au);
  for (const ch of payload.cs) {
    push('chapter_cover', ch.cu);
    if (ch.d) {
      for (const link of extractMarkdownLinks(ch.d)) push('body_link', link);
    }
  }
  if (payload.d) {
    for (const link of extractMarkdownLinks(payload.d)) push('body_link', link);
  }
  return list;
}

export function hasExternalImages(resources: ExternalResourceInfo[]): boolean {
  return resources.some(
    (r) => r.role === 'work_cover' || r.role === 'chapter_cover' || r.role === 'author_avatar'
  );
}
