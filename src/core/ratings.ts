import type {
  Chapter,
  Review,
  Season,
  SeasonRatingSummary,
  Work,
  WorkRatingSummary,
} from '../types.js';

export function roundRating(value: number): number {
  return Math.round(value * 100) / 100;
}

export function clampHalfStar(value: number): number {
  const snapped = Math.round(value * 2) / 2;
  return Math.max(0.5, Math.min(5.0, snapped));
}

export function formatRating(value: number | null): string {
  if (value === null || Number.isNaN(value)) return '—';
  // Show 1 decimal for .0/.5 or 2 decimals for calculated averages if needed
  const rounded1 = Math.round(value * 10) / 10;
  return rounded1.toFixed(1);
}

export function computeSeasonRatings(
  season: Season,
  chapters: Chapter[],
  reviews: Review[]
): SeasonRatingSummary {
  const seasonChapters = chapters.filter((c) => c.seasonId === season.id);
  const chapterIds = new Set(seasonChapters.map((c) => c.id));
  const epReviews = reviews.filter(
    (r) => r.chapterId !== null && chapterIds.has(r.chapterId)
  );

  // Average per chapter first so a chapter with 3 reviews doesn't outweigh a chapter with 1 review
  const perChapterAvgs: number[] = [];
  for (const ch of seasonChapters) {
    const chRevs = epReviews.filter((r) => r.chapterId === ch.id);
    if (chRevs.length > 0) {
      const avg = chRevs.reduce((s, r) => s + r.rating, 0) / chRevs.length;
      perChapterAvgs.push(avg);
    }
  }

  const episodesAvg =
    perChapterAvgs.length > 0
      ? roundRating(perChapterAvgs.reduce((s, v) => s + v, 0) / perChapterAvgs.length)
      : null;

  return {
    seasonId: season.id,
    manualRating: season.manualRating,
    episodesAvg,
    episodesReviewsCount: epReviews.length,
    chaptersCount: seasonChapters.length,
  };
}

export function computeWorkRatings(
  work: Work,
  seasons: Season[],
  chapters: Chapter[],
  reviews: Review[]
): WorkRatingSummary {
  const workReviews = reviews.filter((r) => r.workId === work.id && r.chapterId === null);
  const workReviewsAvg =
    workReviews.length > 0
      ? roundRating(workReviews.reduce((s, r) => s + r.rating, 0) / workReviews.length)
      : null;

  const workChapters = chapters.filter((c) => c.workId === work.id);
  const epReviews = reviews.filter((r) => r.workId === work.id && r.chapterId !== null);

  // Episode-level average (averaged per chapter first)
  const perChapterAvgs: number[] = [];
  for (const ch of workChapters) {
    const chRevs = epReviews.filter((r) => r.chapterId === ch.id);
    if (chRevs.length > 0) {
      perChapterAvgs.push(chRevs.reduce((s, r) => s + r.rating, 0) / chRevs.length);
    }
  }
  const episodesAvg =
    perChapterAvgs.length > 0
      ? roundRating(perChapterAvgs.reduce((s, v) => s + v, 0) / perChapterAvgs.length)
      : null;

  // Seasons average (using each season's episodesAvg, falling back to season manualRating)
  const workSeasons = seasons.filter((s) => s.workId === work.id);
  const seasonScores: number[] = [];
  for (const s of workSeasons) {
    const sr = computeSeasonRatings(s, workChapters, epReviews);
    const val = sr.episodesAvg ?? sr.manualRating;
    if (val !== null) seasonScores.push(val);
  }
  const seasonsAvg =
    seasonScores.length > 0
      ? roundRating(seasonScores.reduce((sum, v) => sum + v, 0) / seasonScores.length)
      : episodesAvg;

  return {
    manualRating: work.manualRating,
    workReviewsAvg,
    workReviewsCount: workReviews.length,
    episodesAvg,
    episodesReviewsCount: epReviews.length,
    seasonsAvg,
  };
}

export function computeChapterRatingAvg(chapterId: string, reviews: Review[]): {
  avg: number | null;
  count: number;
} {
  const chRevs = reviews.filter((r) => r.chapterId === chapterId);
  if (chRevs.length === 0) return { avg: null, count: 0 };
  const avg = roundRating(chRevs.reduce((s, r) => s + r.rating, 0) / chRevs.length);
  return { avg, count: chRevs.length };
}
