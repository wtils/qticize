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
    w: work.title,
    c: catLabel,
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
    payload.sn = season.title;
    const sr = computeSeasonRatings(season, chapters, reviews);
    if (sr.episodesAvg !== null) payload.sa = sr.episodesAvg;
    if (sr.manualRating !== null) payload.sm = sr.manualRating;
  }

  if (chapter) {
    payload.cn = chapter.title;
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

export function hasExternalImages(resources: ExternalResourceInfo[]): boolean {
  return resources.some(
    (r) => r.role === 'work_cover' || r.role === 'chapter_cover' || r.role === 'author_avatar'
  );
}
