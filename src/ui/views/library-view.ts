import type { WorkStatus } from '../../types.js';
import { computeWorkRatings, formatRating } from '../../core/ratings.js';
import { categoryName, t } from '../../i18n/index.js';
import {
  getCategoryById,
  getFolderDescendantIds,
  getFolderPath,
  notify,
  resolveImageUrl,
  state,
  type SortMode,
} from '../../state.js';
import { escapeHtml } from '../dom.js';
import { icons, starSvg } from '../icons.js';
import { openFolderModal } from '../components/sidebar.js';
import { openWorkModal } from '../components/work-modal.js';

export function renderLibraryView(): HTMLElement {
  const container = document.createElement('section');

  // Filter works by folder, category, and status
  let filtered = state.works.slice();

  if (state.selectedFolderId === '__none__') {
    filtered = filtered.filter((w) => !w.folderId);
  } else if (state.selectedFolderId) {
    const descIds = getFolderDescendantIds(state.selectedFolderId);
    filtered = filtered.filter((w) => w.folderId && descIds.has(w.folderId));
  }

  if (state.selectedCategoryId !== 'all') {
    filtered = filtered.filter((w) => w.categoryId === state.selectedCategoryId);
  }

  if (state.selectedStatus !== 'all') {
    filtered = filtered.filter((w) => w.status === state.selectedStatus);
  }

  // Precompute rating summaries for sorting & display
  const summaryMap = new Map(
    filtered.map((w) => [
      w.id,
      computeWorkRatings(w, state.seasons, state.chapters, state.reviews),
    ])
  );

  filtered.sort((a, b) => {
    if (state.sortBy === 'title') return a.title.localeCompare(b.title);
    if (state.sortBy === 'manual_rating') {
      const ra = summaryMap.get(a.id)?.manualRating ?? summaryMap.get(a.id)?.workReviewsAvg ?? -1;
      const rb = summaryMap.get(b.id)?.manualRating ?? summaryMap.get(b.id)?.workReviewsAvg ?? -1;
      return rb - ra;
    }
    if (state.sortBy === 'episodes_avg') {
      const ra = summaryMap.get(a.id)?.seasonsAvg ?? -1;
      const rb = summaryMap.get(b.id)?.seasonsAvg ?? -1;
      return rb - ra;
    }
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  // Page Header + Folder Breadcrumbs
  const header = document.createElement('div');
  header.className = 'page-header';

  const titleWrap = document.createElement('div');
  const folderPath = getFolderPath(state.selectedFolderId);

  if (folderPath.length > 0 || state.selectedFolderId === '__none__') {
    const bc = document.createElement('div');
    bc.className = 'breadcrumbs';
    const rootBtn = document.createElement('button');
    rootBtn.type = 'button';
    rootBtn.textContent = t('allWorks');
    rootBtn.addEventListener('click', () => {
      state.selectedFolderId = null;
      notify();
    });
    bc.appendChild(rootBtn);

    if (state.selectedFolderId === '__none__') {
      bc.insertAdjacentHTML('beforeend', `<span>/</span><span>${escapeHtml(t('uncategorizedFolder'))}</span>`);
    } else {
      for (const f of folderPath) {
        bc.insertAdjacentHTML('beforeend', '<span>/</span>');
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = f.name;
        b.addEventListener('click', () => {
          state.selectedFolderId = f.id;
          notify();
        });
        bc.appendChild(b);
      }
    }
    titleWrap.appendChild(bc);
  }

  let headingText = t('allWorks');
  if (state.selectedFolderId === '__none__') {
    headingText = t('uncategorizedFolder');
  } else if (folderPath.length > 0) {
    headingText = folderPath[folderPath.length - 1].name;
  } else if (state.selectedCategoryId !== 'all') {
    headingText = categoryName(getCategoryById(state.selectedCategoryId));
  }

  const h1 = document.createElement('h1');
  h1.className = 'page-title';
  h1.textContent = headingText;
  titleWrap.appendChild(h1);

  const actions = document.createElement('div');
  actions.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;';
  const addSubBtn = document.createElement('button');
  addSubBtn.type = 'button';
  addSubBtn.className = 'btn';
  addSubBtn.innerHTML = `${icons.folderPlus(14)} ${escapeHtml(
    state.selectedFolderId && state.selectedFolderId !== '__none__'
      ? t('newSubfolder')
      : t('newFolder')
  )}`;
  addSubBtn.addEventListener('click', () => {
    const parent =
      state.selectedFolderId && state.selectedFolderId !== '__none__'
        ? state.selectedFolderId
        : null;
    openFolderModal(parent);
  });
  actions.appendChild(addSubBtn);

  header.append(titleWrap, actions);
  container.appendChild(header);

  // Filter & Sort Bar
  const filterBar = document.createElement('div');
  filterBar.className = 'filter-bar';

  const statuses: WorkStatus[] = ['completed', 'in_progress', 'paused', 'dropped', 'planned'];

  filterBar.innerHTML = `
    <div class="filter-group">
      <select class="filter-select" data-filter-cat>
        <option value="all">${escapeHtml(t('allCategories'))}</option>
        ${state.categories
          .map(
            (c) =>
              `<option value="${escapeHtml(c.id)}" ${state.selectedCategoryId === c.id ? 'selected' : ''}>${escapeHtml(categoryName(c))}</option>`
          )
          .join('')}
      </select>
      <select class="filter-select" data-filter-status>
        <option value="all">${escapeHtml(t('allStatuses'))}</option>
        ${statuses
          .map(
            (s) =>
              `<option value="${s}" ${state.selectedStatus === s ? 'selected' : ''}>${escapeHtml(t(`status_${s}`))}</option>`
          )
          .join('')}
      </select>
    </div>
    <div class="filter-group">
      <span class="muted" style="font-size:12.5px;">${filtered.length}</span>
      <select class="filter-select" data-sort-by>
        <option value="recent" ${state.sortBy === 'recent' ? 'selected' : ''}>${escapeHtml(t('sortByRecent'))}</option>
        <option value="title" ${state.sortBy === 'title' ? 'selected' : ''}>${escapeHtml(t('sortByTitle'))}</option>
        <option value="manual_rating" ${state.sortBy === 'manual_rating' ? 'selected' : ''}>${escapeHtml(t('sortByManualRating'))}</option>
        <option value="episodes_avg" ${state.sortBy === 'episodes_avg' ? 'selected' : ''}>${escapeHtml(t('sortByEpisodesAvg'))}</option>
      </select>
    </div>
  `;

  filterBar.querySelector('[data-filter-cat]')?.addEventListener('change', (e) => {
    state.selectedCategoryId = (e.target as HTMLSelectElement).value;
    notify();
  });
  filterBar.querySelector('[data-filter-status]')?.addEventListener('change', (e) => {
    state.selectedStatus = (e.target as HTMLSelectElement).value as WorkStatus | 'all';
    notify();
  });
  filterBar.querySelector('[data-sort-by]')?.addEventListener('change', (e) => {
    state.sortBy = (e.target as HTMLSelectElement).value as SortMode;
    notify();
  });

  container.appendChild(filterBar);

  // Empty State or Grid
  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.innerHTML = `
      ${icons.library(34)}
      <h3>${escapeHtml(t('emptyLibraryTitle'))}</h3>
      <p>${escapeHtml(t('emptyLibraryDesc'))}</p>
      <button type="button" class="btn btn-primary" data-empty-add>
        ${icons.plus(15)} ${escapeHtml(t('newWork'))}
      </button>
    `;
    empty.querySelector('[data-empty-add]')?.addEventListener('click', () => openWorkModal());
    container.appendChild(empty);
    return container;
  }

  const grid = document.createElement('div');
  grid.className = 'works-grid';

  for (const work of filtered) {
    const cat = getCategoryById(work.categoryId);
    const ratings = summaryMap.get(work.id)!;
    const generalVal = ratings.manualRating ?? ratings.workReviewsAvg;

    const card = document.createElement('article');
    card.className = 'work-card';
    card.tabIndex = 0;

    card.innerHTML = `
      <div class="work-cover-wrap ${cat.aspectRatio === 'square' ? 'is-square' : ''}" data-cover-slot>
        <div class="typographic-cover">
          <span class="typographic-cover-cat">${escapeHtml(categoryName(cat))}</span>
          <span class="typographic-cover-title">${escapeHtml(work.title)}</span>
        </div>
      </div>
      <div class="work-card-body">
        <div class="work-card-meta-row">
          <span>${escapeHtml(categoryName(cat))}${work.year ? ` · ${escapeHtml(work.year)}` : ''}</span>
          <span>${escapeHtml(t(`status_${work.status}`))}</span>
        </div>
        <h3 class="work-card-title">${escapeHtml(work.title)}</h3>
        <div class="work-card-ratings">
          <div class="rating-line">
            <span class="rating-line-label">${escapeHtml(t('generalRating'))}</span>
            <span class="rating-value">
              <span class="star-glyph">${starSvg(generalVal !== null ? 'full' : 'empty', 13)}</span>
              ${formatRating(generalVal)}
            </span>
          </div>
          ${
            ratings.seasonsAvg !== null
              ? `<div class="rating-line">
                  <span class="rating-line-label">${escapeHtml(t('seasonsEpisodesAvg'))}</span>
                  <span class="rating-value">
                    <span class="star-glyph">${starSvg('full', 13)}</span>
                    ${formatRating(ratings.seasonsAvg)}
                  </span>
                </div>`
              : ''
          }
        </div>
      </div>
    `;

    if (work.localCoverId) {
      const slot = card.querySelector('[data-cover-slot]') as HTMLElement;
      resolveImageUrl(work.localCoverId).then((url) => {
        if (url) {
          slot.innerHTML = `<img src="${url}" alt="${escapeHtml(work.title)}" loading="lazy" />`;
        }
      });
    }

    const openWork = () => {
      state.activeWorkId = work.id;
      state.activeWorkTab = 'reviews';
      notify();
    };
    card.addEventListener('click', openWork);
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openWork();
      }
    });

    grid.appendChild(card);
  }

  container.appendChild(grid);
  return container;
}
