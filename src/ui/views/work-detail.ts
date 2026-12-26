import type { Chapter, Review, Season, Work } from '../../types.js';
import {
  deleteChapterCascade,
  deleteReview,
  deleteSeasonCascade,
  deleteWorkCascade,
} from '../../core/db.js';
import { bindSpoilerInteractions, renderMarkdown } from '../../core/markdown.js';
import {
  computeChapterRatingAvg,
  computeSeasonRatings,
  computeWorkRatings,
  formatRating,
} from '../../core/ratings.js';
import {
  categoryGroupLabel,
  categoryItemLabel,
  categoryName,
  formatDateTime,
  t,
} from '../../i18n/index.js';
import {
  getCategoryById,
  getFolderPath,
  loadAllState,
  notify,
  resolveImageUrl,
  state,
} from '../../state.js';
import { confirmDialog, escapeHtml } from '../dom.js';
import { icons } from '../icons.js';
import { openChapterModal, openSeasonModal } from '../components/chapter-modal.js';
import { openReviewModal } from '../components/review-modal.js';
import { openShareModal, openWorkShareModal } from '../components/share-modal.js';
import { renderStarsHtml } from '../components/star-picker.js';
import { openWorkModal } from '../components/work-modal.js';

function renderReviewCard(params: {
  review: Review;
  work: Work;
  season?: Season | null;
  chapter?: Chapter | null;
}): HTMLElement {
  const { review, work, season = null, chapter = null } = params;
  const card = document.createElement('article');
  card.className = 'review-card';

  const renderedBody = renderMarkdown(review.body, {
    disableExternalLinks: state.settings.disableExternalLinksGlobally,
    externalLinksBlockedLabel: t('linkDisabledLabel'),
    spoilerLabel: t('spoilerRevealHint'),
  });

  const isEdited = review.updatedAt && review.updatedAt !== review.createdAt;

  card.innerHTML = `
    <div class="review-card-header">
      <div>
        ${review.title ? `<h3 class="review-card-title">${escapeHtml(review.title)}</h3>` : ''}
        <div class="review-card-meta">
          <span class="rating-value">${renderStarsHtml(review.rating, 15)} <span>${formatRating(review.rating)}</span></span>
          <span style="display:inline-flex;align-items:center;gap:4px;">
            ${icons.clock(12)} ${escapeHtml(t('postedAt'))}: ${escapeHtml(formatDateTime(review.createdAt))}
          </span>
          ${
            isEdited
              ? `<span>(${escapeHtml(t('editedAt'))}: ${escapeHtml(formatDateTime(review.updatedAt))})</span>`
              : ''
          }
          <span class="badge">${review.lang.toUpperCase()}</span>
        </div>
      </div>
      <div class="review-card-actions">
        <button type="button" class="btn btn-sm" data-rev-share title="${escapeHtml(t('share'))}">
          ${icons.share(13)} ${escapeHtml(t('share'))}
        </button>
        <button type="button" class="btn btn-ghost btn-icon btn-sm" data-rev-edit title="${escapeHtml(t('edit'))}">
          ${icons.edit(14)}
        </button>
        <button type="button" class="btn btn-ghost btn-icon btn-sm" data-rev-del title="${escapeHtml(t('delete'))}">
          ${icons.trash(14)}
        </button>
      </div>
    </div>
    <div class="md-content">${renderedBody}</div>
  `;

  bindSpoilerInteractions(card);

  card.querySelector('[data-rev-share]')?.addEventListener('click', () => {
    openShareModal({ review, work, season, chapter });
  });

  card.querySelector('[data-rev-edit]')?.addEventListener('click', () => {
    openReviewModal({ work, season, chapter, existing: review });
  });

  card.querySelector('[data-rev-del]')?.addEventListener('click', async () => {
    const ok = await confirmDialog(
      review.title || work.title,
      t('confirmDeleteReview'),
      t('delete')
    );
    if (!ok) return;
    await deleteReview(review.id);
    await loadAllState();
  });

  return card;
}

export function renderWorkDetailView(work: Work): HTMLElement {
  const container = document.createElement('section');
  const cat = getCategoryById(work.categoryId);
  const groupLabel = categoryGroupLabel(cat);
  const itemLabel = categoryItemLabel(cat);

  const workReviews = state.reviews.filter(
    (r) => r.workId === work.id && r.chapterId === null
  );
  const workSeasons = state.seasons.filter((s) => s.workId === work.id);
  const workChapters = state.chapters.filter((c) => c.workId === work.id);
  const ratings = computeWorkRatings(work, state.seasons, state.chapters, state.reviews);
  const folderPath = getFolderPath(work.folderId);

  // Back & Breadcrumb Row
  const navRow = document.createElement('div');
  navRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:16px;flex-wrap:wrap;';

  const backBtn = document.createElement('button');
  backBtn.type = 'button';
  backBtn.className = 'btn btn-ghost btn-sm';
  backBtn.innerHTML = `${icons.arrowLeft(14)} ${escapeHtml(t('back'))}`;
  backBtn.addEventListener('click', () => {
    state.activeWorkId = null;
    notify();
  });
  navRow.appendChild(backBtn);

  if (folderPath.length > 0) {
    const bc = document.createElement('div');
    bc.className = 'breadcrumbs';
    bc.style.marginBottom = '0';
    bc.innerHTML = folderPath.map((f) => `<span>${escapeHtml(f.name)}</span>`).join(' / ');
    navRow.appendChild(bc);
  }
  container.appendChild(navRow);

  // Hero Card
  const hero = document.createElement('div');
  hero.className = 'work-hero';
  hero.innerHTML = `
    <div class="work-hero-cover ${cat.aspectRatio === 'square' ? 'is-square' : ''}" data-hero-cover>
      <div class="typographic-cover">
        <span class="typographic-cover-cat">${escapeHtml(categoryName(cat))}</span>
        <span class="typographic-cover-title">${escapeHtml(work.title)}</span>
      </div>
    </div>

    <div class="work-hero-info">
      <div class="work-hero-top">
        <div>
          <h1 class="work-hero-title">${escapeHtml(work.title)}</h1>
          <div class="work-hero-sub" style="margin-top:6px;">
            <span class="badge badge-accent">${escapeHtml(categoryName(cat))}</span>
            <span class="badge">${escapeHtml(t(`status_${work.status}`))}</span>
            ${work.year ? `<span>${escapeHtml(work.year)}</span>` : ''}
            ${work.creator ? `<span>· ${escapeHtml(work.creator)}</span>` : ''}
          </div>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-sm" data-share-work>
            ${icons.share(14)} ${escapeHtml(t('shareWorkButton'))}
          </button>
          <button type="button" class="btn btn-sm" data-edit-work>
            ${icons.edit(14)} ${escapeHtml(t('edit'))}
          </button>
          <button type="button" class="btn btn-danger btn-sm" data-del-work>
            ${icons.trash(14)} ${escapeHtml(t('delete'))}
          </button>
        </div>
      </div>

      ${work.description ? `<p class="work-hero-desc">${escapeHtml(work.description)}</p>` : ''}

      <div class="ratings-summary-strip">
        <div class="rating-box">
          <span class="rating-box-label">${escapeHtml(t('generalRatingManual'))}</span>
          <div class="rating-box-score">
            ${renderStarsHtml(ratings.manualRating, 16)}
            <span>${formatRating(ratings.manualRating)}</span>
          </div>
          <span class="rating-box-sub">
            ${
              ratings.workReviewsAvg !== null
                ? `${escapeHtml(t('workReviewsAvg'))}: ${formatRating(ratings.workReviewsAvg)} (${escapeHtml(
                    t('ratingReviewsCount', { n: ratings.workReviewsCount })
                  )})`
                : escapeHtml(t('ratingReviewsCount', { n: ratings.workReviewsCount }))
            }
          </span>
        </div>

        <div class="rating-box">
          <span class="rating-box-label">${escapeHtml(t('seasonsEpisodesAvg'))}</span>
          <div class="rating-box-score">
            ${renderStarsHtml(ratings.seasonsAvg, 16)}
            <span>${formatRating(ratings.seasonsAvg)}</span>
          </div>
          <span class="rating-box-sub">
            ${escapeHtml(t('ratingReviewsCount', { n: ratings.episodesReviewsCount }))} · ${escapeHtml(
              t('ratingChaptersCount', { n: workChapters.length })
            )}
          </span>
        </div>
      </div>
    </div>
  `;

  if (work.localCoverId) {
    const coverSlot = hero.querySelector('[data-hero-cover]') as HTMLElement;
    resolveImageUrl(work.localCoverId).then((url) => {
      if (url) coverSlot.innerHTML = `<img src="${url}" alt="${escapeHtml(work.title)}" />`;
    });
  }

  hero.querySelector('[data-share-work]')?.addEventListener('click', () => openWorkShareModal(work));
  hero.querySelector('[data-edit-work]')?.addEventListener('click', () => openWorkModal(work));
  hero.querySelector('[data-del-work]')?.addEventListener('click', async () => {
    const ok = await confirmDialog(work.title, t('confirmDeleteWork'), t('delete'));
    if (!ok) return;
    await deleteWorkCascade(work.id);
    state.activeWorkId = null;
    await loadAllState();
  });

  container.appendChild(hero);

  // Section Tabs + Action Buttons
  const tabsBar = document.createElement('div');
  tabsBar.className = 'section-tabs';

  const tabsList = document.createElement('div');
  tabsList.className = 'tabs-list';

  const revTab = document.createElement('button');
  revTab.type = 'button';
  revTab.className = `tab-btn${state.activeWorkTab === 'reviews' ? ' is-active' : ''}`;
  revTab.textContent = `${t('tabWorkReviews')} (${workReviews.length})`;
  revTab.addEventListener('click', () => {
    state.activeWorkTab = 'reviews';
    notify();
  });

  const chapTab = document.createElement('button');
  chapTab.type = 'button';
  chapTab.className = `tab-btn${state.activeWorkTab === 'chapters' ? ' is-active' : ''}`;
  chapTab.textContent = `${groupLabel} & ${itemLabel} (${workChapters.length})`;
  chapTab.addEventListener('click', () => {
    state.activeWorkTab = 'chapters';
    notify();
  });

  tabsList.append(revTab, chapTab);

  const tabActions = document.createElement('div');
  tabActions.style.cssText = 'display:flex;gap:8px;padding-bottom:8px;flex-wrap:wrap;';

  if (state.activeWorkTab === 'reviews') {
    const addRevBtn = document.createElement('button');
    addRevBtn.type = 'button';
    addRevBtn.className = 'btn btn-primary btn-sm';
    addRevBtn.innerHTML = `${icons.plus(14)} ${escapeHtml(t('newReview'))}`;
    addRevBtn.addEventListener('click', () => openReviewModal({ work }));
    tabActions.appendChild(addRevBtn);
  } else {
    const addSeasonBtn = document.createElement('button');
    addSeasonBtn.type = 'button';
    addSeasonBtn.className = 'btn btn-sm';
    addSeasonBtn.innerHTML = `${icons.layers(14)} + ${escapeHtml(groupLabel)}`;
    addSeasonBtn.addEventListener('click', () => openSeasonModal(work));

    const addChapBtn = document.createElement('button');
    addChapBtn.type = 'button';
    addChapBtn.className = 'btn btn-primary btn-sm';
    addChapBtn.innerHTML = `${icons.plus(14)} ${escapeHtml(itemLabel)}`;
    addChapBtn.addEventListener('click', () =>
      openChapterModal(work, workSeasons[workSeasons.length - 1]?.id ?? null)
    );

    tabActions.append(addSeasonBtn, addChapBtn);
  }

  tabsBar.append(tabsList, tabActions);
  container.appendChild(tabsBar);

  // Tab Content
  if (state.activeWorkTab === 'reviews') {
    if (workReviews.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.innerHTML = `
        <h3>${escapeHtml(t('emptyReviewsTitle'))}</h3>
        <p>${escapeHtml(t('emptyReviewsDesc'))}</p>
        <button type="button" class="btn btn-primary" data-first-rev>
          ${icons.plus(15)} ${escapeHtml(t('newReview'))}
        </button>
      `;
      empty.querySelector('[data-first-rev]')?.addEventListener('click', () =>
        openReviewModal({ work })
      );
      container.appendChild(empty);
    } else {
      const list = document.createElement('div');
      list.className = 'reviews-list';
      for (const rev of workReviews) {
        list.appendChild(renderReviewCard({ review: rev, work }));
      }
      container.appendChild(list);
    }
    return container;
  }

  // Seasons & Chapters Tab
  const looseChapters = workChapters.filter(
    (c) => !c.seasonId || !workSeasons.some((s) => s.id === c.seasonId)
  );

  if (workSeasons.length === 0 && looseChapters.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.innerHTML = `
      ${icons.layers(32)}
      <h3>${escapeHtml(t('emptySeasonsTitle'))}</h3>
      <p>${escapeHtml(t('emptySeasonsDesc'))}</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:center;">
        <button type="button" class="btn" data-first-sea>${icons.plus(14)} ${escapeHtml(groupLabel)}</button>
        <button type="button" class="btn btn-primary" data-first-ch>${icons.plus(14)} ${escapeHtml(itemLabel)}</button>
      </div>
    `;
    empty.querySelector('[data-first-sea]')?.addEventListener('click', () => openSeasonModal(work));
    empty.querySelector('[data-first-ch]')?.addEventListener('click', () =>
      openChapterModal(work, null)
    );
    container.appendChild(empty);
    return container;
  }

  const renderChapterRow = (chapter: Chapter, season: Season | null): HTMLElement => {
    const row = document.createElement('div');
    row.className = 'chapter-row';

    const chReviews = state.reviews.filter((r) => r.chapterId === chapter.id);
    const chAvg = computeChapterRatingAvg(chapter.id, state.reviews);
    const hasCover = Boolean(chapter.localCoverId);

    row.innerHTML = `
      <div class="chapter-top ${hasCover ? '' : 'no-cover'}">
        ${hasCover ? `<div class="chapter-cover" data-ch-cover></div>` : ''}
        <div>
          <div class="chapter-head">
            <div>
              <h4 class="chapter-title">${escapeHtml(chapter.title)}</h4>
              <div class="review-card-meta">
                ${
                  chAvg.avg !== null
                    ? `<span class="rating-value">${renderStarsHtml(chAvg.avg, 14)} ${formatRating(chAvg.avg)}</span>`
                    : `<span class="muted">${escapeHtml(t('ratingUnset'))}</span>`
                }
                <span>· ${escapeHtml(t('ratingReviewsCount', { n: chAvg.count }))}</span>
              </div>
            </div>
            <div class="review-card-actions">
              <button type="button" class="btn btn-primary btn-sm" data-ch-add-rev>
                ${icons.plus(13)} ${escapeHtml(t('newReview'))}
              </button>
              <button type="button" class="btn btn-ghost btn-icon btn-sm" data-ch-edit title="${escapeHtml(t('edit'))}">
                ${icons.edit(14)}
              </button>
              <button type="button" class="btn btn-ghost btn-icon btn-sm" data-ch-del title="${escapeHtml(t('delete'))}">
                ${icons.trash(14)}
              </button>
            </div>
          </div>
          ${chapter.description ? `<p class="chapter-desc">${escapeHtml(chapter.description)}</p>` : ''}
        </div>
      </div>
      <div class="chapter-reviews-nest" ${chReviews.length === 0 ? 'style="display:none;"' : ''}></div>
    `;

    if (chapter.localCoverId) {
      const slot = row.querySelector('[data-ch-cover]') as HTMLElement;
      resolveImageUrl(chapter.localCoverId).then((url) => {
        if (url) slot.innerHTML = `<img src="${url}" alt="${escapeHtml(chapter.title)}" loading="lazy" />`;
      });
    }

    const nest = row.querySelector('.chapter-reviews-nest') as HTMLElement;
    for (const r of chReviews) {
      nest.appendChild(renderReviewCard({ review: r, work, season, chapter }));
    }

    row.querySelector('[data-ch-add-rev]')?.addEventListener('click', () => {
      openReviewModal({ work, season, chapter });
    });
    row.querySelector('[data-ch-edit]')?.addEventListener('click', () => {
      openChapterModal(work, season?.id ?? null, chapter);
    });
    row.querySelector('[data-ch-del]')?.addEventListener('click', async () => {
      const ok = await confirmDialog(chapter.title, t('confirmDeleteChapter'), t('delete'));
      if (!ok) return;
      await deleteChapterCascade(chapter.id);
      await loadAllState();
    });

    return row;
  };

  // Render each Season block with BOTH Episodes Average + Additional Manual Season Rating
  for (const season of workSeasons) {
    const sRatings = computeSeasonRatings(season, workChapters, state.reviews);
    const sChapters = workChapters.filter((c) => c.seasonId === season.id);

    const block = document.createElement('div');
    block.className = 'season-block';

    block.innerHTML = `
      <div class="season-header">
        <div class="season-title-wrap">
          <h3 class="season-title">${escapeHtml(season.title)}</h3>
          <div class="season-ratings">
            <span class="badge">
              ${escapeHtml(t('seasonAvg'))}: <strong>${formatRating(sRatings.episodesAvg)}</strong>
            </span>
            ${
              sRatings.manualRating !== null
                ? `<span class="badge badge-accent">
                    ${escapeHtml(t('seasonManualRating'))}: <strong>${formatRating(sRatings.manualRating)}</strong>
                  </span>`
                : ''
            }
          </div>
        </div>
        <div style="display:flex;gap:6px;align-items:center;">
          <button type="button" class="btn btn-sm" data-s-add-ch>
            ${icons.plus(13)} ${escapeHtml(itemLabel)}
          </button>
          <button type="button" class="btn btn-ghost btn-icon btn-sm" data-s-edit title="${escapeHtml(t('edit'))}">
            ${icons.edit(14)}
          </button>
          <button type="button" class="btn btn-ghost btn-icon btn-sm" data-s-del title="${escapeHtml(t('delete'))}">
            ${icons.trash(14)}
          </button>
        </div>
      </div>
      <div class="chapters-list"></div>
    `;

    const chList = block.querySelector('.chapters-list') as HTMLElement;
    if (sChapters.length === 0) {
      chList.innerHTML = `<div style="padding:18px;color:var(--ink-muted);font-size:13px;">${escapeHtml(t('emptySeasonsDesc'))}</div>`;
    } else {
      for (const ch of sChapters) {
        chList.appendChild(renderChapterRow(ch, season));
      }
    }

    block.querySelector('[data-s-add-ch]')?.addEventListener('click', () => {
      openChapterModal(work, season.id);
    });
    block.querySelector('[data-s-edit]')?.addEventListener('click', () => {
      openSeasonModal(work, season);
    });
    block.querySelector('[data-s-del]')?.addEventListener('click', async () => {
      const ok = await confirmDialog(season.title, t('confirmDeleteSeason'), t('delete'));
      if (!ok) return;
      await deleteSeasonCascade(season.id);
      await loadAllState();
    });

    container.appendChild(block);
  }

  // Ungrouped Chapters
  if (looseChapters.length > 0) {
    const block = document.createElement('div');
    block.className = 'season-block';
    block.innerHTML = `
      <div class="season-header">
        <div class="season-title-wrap">
          <h3 class="season-title">${escapeHtml(t('looseChaptersTitle'))}</h3>
        </div>
      </div>
      <div class="chapters-list"></div>
    `;
    const chList = block.querySelector('.chapters-list') as HTMLElement;
    for (const ch of looseChapters) {
      chList.appendChild(renderChapterRow(ch, null));
    }
    container.appendChild(block);
  }

  return container;
}
