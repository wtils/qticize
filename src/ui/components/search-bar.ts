import { formatRating } from '../../core/ratings.js';
import { categoryName, t } from '../../i18n/index.js';
import { getCategoryById, notify, state } from '../../state.js';
import { escapeHtml } from '../dom.js';
import { icons } from '../icons.js';

export function createSearchBar(): HTMLElement {
  const wrap = document.createElement('div');
  wrap.className = 'topbar-search-wrap';

  wrap.innerHTML = `
    <div class="topbar-search-box">
      <span class="topbar-search-icon">${icons.search(15)}</span>
      <input
        type="search"
        class="topbar-search-input"
        placeholder="${escapeHtml(t('searchPlaceholder'))}"
        aria-label="${escapeHtml(t('searchPlaceholder'))}"
        autocomplete="off"
      />
      <span class="topbar-search-kbd">Ctrl K</span>
    </div>
    <div class="search-results-dropdown" style="display:none;"></div>
  `;

  const input = wrap.querySelector('.topbar-search-input') as HTMLInputElement;
  const dropdown = wrap.querySelector('.search-results-dropdown') as HTMLElement;

  function closeDropdown(): void {
    dropdown.style.display = 'none';
  }

  function renderResults(rawQuery: string): void {
    const q = rawQuery.trim().toLowerCase();
    if (!q) {
      closeDropdown();
      return;
    }

    const worksMatches = state.works
      .filter((w) => {
        const cat = getCategoryById(w.categoryId);
        return (
          w.title.toLowerCase().includes(q) ||
          w.description.toLowerCase().includes(q) ||
          w.creator.toLowerCase().includes(q) ||
          w.year.toLowerCase().includes(q) ||
          cat.namePt.toLowerCase().includes(q) ||
          cat.nameEn.toLowerCase().includes(q)
        );
      })
      .slice(0, 6);

    const reviewsMatches = state.reviews
      .filter(
        (r) =>
          r.title.toLowerCase().includes(q) ||
          r.body.toLowerCase().includes(q)
      )
      .slice(0, 8);

    const chaptersMatches = state.chapters
      .filter(
        (c) =>
          c.title.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q)
      )
      .slice(0, 6);

    const folderMatches = state.folders
      .filter((f) => f.name.toLowerCase().includes(q))
      .slice(0, 5);

    const total =
      worksMatches.length +
      reviewsMatches.length +
      chaptersMatches.length +
      folderMatches.length;

    dropdown.style.display = 'block';
    dropdown.innerHTML = '';

    if (total === 0) {
      dropdown.innerHTML = `<div class="search-empty">${escapeHtml(t('searchEmpty'))}</div>`;
      return;
    }

    const addGroup = (title: string, items: HTMLElement[]) => {
      if (items.length === 0) return;
      const head = document.createElement('div');
      head.className = 'search-group-title';
      head.textContent = title;
      dropdown.appendChild(head);
      for (const el of items) dropdown.appendChild(el);
    };

    addGroup(
      t('searchGroupWorks'),
      worksMatches.map((w) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'search-result-item';
        const cat = getCategoryById(w.categoryId);
        btn.innerHTML = `
          <div class="search-result-head">
            <span class="search-result-title">${escapeHtml(w.title)}</span>
            <span class="badge">${escapeHtml(categoryName(cat))}</span>
          </div>
          <div class="search-result-sub">${escapeHtml(w.creator || w.description || w.year || '')}</div>
        `;
        btn.addEventListener('click', () => {
          state.activeWorkId = w.id;
          state.activeWorkTab = 'reviews';
          input.value = '';
          closeDropdown();
          notify();
        });
        return btn;
      })
    );

    addGroup(
      t('searchGroupReviews'),
      reviewsMatches.map((r) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'search-result-item';
        const work = state.works.find((w) => w.id === r.workId);
        const chapter = r.chapterId
          ? state.chapters.find((c) => c.id === r.chapterId)
          : null;
        const snippet = r.body.replace(/\s+/g, ' ').slice(0, 110);
        btn.innerHTML = `
          <div class="search-result-head">
            <span class="search-result-title">${escapeHtml(r.title || work?.title || 'Review')}</span>
            <span class="badge badge-accent">★ ${formatRating(r.rating)}</span>
          </div>
          <div class="search-result-sub">${escapeHtml(
            [work?.title, chapter?.title, snippet].filter(Boolean).join(' · ')
          )}</div>
        `;
        btn.addEventListener('click', () => {
          state.activeWorkId = r.workId;
          state.activeWorkTab = r.chapterId ? 'chapters' : 'reviews';
          input.value = '';
          closeDropdown();
          notify();
        });
        return btn;
      })
    );

    addGroup(
      t('searchGroupChapters'),
      chaptersMatches.map((ch) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'search-result-item';
        const work = state.works.find((w) => w.id === ch.workId);
        btn.innerHTML = `
          <div class="search-result-head">
            <span class="search-result-title">${escapeHtml(ch.title)}</span>
            <span class="badge">${escapeHtml(work?.title || '')}</span>
          </div>
          <div class="search-result-sub">${escapeHtml(ch.description || '')}</div>
        `;
        btn.addEventListener('click', () => {
          state.activeWorkId = ch.workId;
          state.activeWorkTab = 'chapters';
          input.value = '';
          closeDropdown();
          notify();
        });
        return btn;
      })
    );

    addGroup(
      t('searchGroupFolders'),
      folderMatches.map((f) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'search-result-item';
        btn.innerHTML = `
          <div class="search-result-head">
            <span class="search-result-title">${escapeHtml(f.name)}</span>
            <span class="badge">${escapeHtml(t('directories'))}</span>
          </div>
        `;
        btn.addEventListener('click', () => {
          state.activeWorkId = null;
          state.selectedFolderId = f.id;
          input.value = '';
          closeDropdown();
          notify();
        });
        return btn;
      })
    );
  }

  input.addEventListener('input', () => renderResults(input.value));
  input.addEventListener('focus', () => {
    if (input.value.trim()) renderResults(input.value);
  });

  document.addEventListener('click', (e) => {
    if (!wrap.contains(e.target as Node)) closeDropdown();
  });

  // Global shortcut Ctrl+K / Cmd+K
  const keyHandler = (e: KeyboardEvent) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      input.focus();
      input.select();
    }
  };
  document.addEventListener('keydown', keyHandler);
  // Store cleanup hook on element
  (wrap as unknown as { _cleanup?: () => void })._cleanup = () => {
    document.removeEventListener('keydown', keyHandler);
  };

  return wrap;
}
