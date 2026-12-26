import type { SharedWorkChapterItem, WorkSharePayload } from '../../types.js';
import {
  generateUuid,
  saveChapter,
  saveSeason,
  saveWork,
  uid,
} from '../../core/db.js';
import { stripExternalLinksFromMarkdown } from '../../core/markdown.js';
import {
  hasExternalImages,
  inspectWorkExternalResources,
} from '../../core/share.js';
import { formatDateTime, t } from '../../i18n/index.js';
import {
  loadAllState,
  state,
  switchLanguage,
  switchTheme,
} from '../../state.js';
import { escapeHtml, showToast } from '../dom.js';
import { icons } from '../icons.js';

export function renderSharedWorkView(payload: WorkSharePayload | null): HTMLElement {
  const page = document.createElement('div');
  page.className = 'shared-page';

  const topbar = document.createElement('header');
  topbar.className = 'shared-topbar';

  const isDark = state.settings.theme === 'dark';
  const isPt = state.settings.language === 'pt';

  topbar.innerHTML = `
    <div class="topbar-left">
      <a href="#/" class="brand-btn" style="text-decoration:none;">
        <span class="brand-mark">q</span>
        <span class="brand-name">qticize</span>
      </a>
    </div>
    <div class="topbar-right">
      <button type="button" class="btn btn-ghost btn-sm" data-sw-lang>${isPt ? 'EN' : 'PT'}</button>
      <button type="button" class="btn btn-ghost btn-icon btn-sm" data-sw-theme aria-label="${escapeHtml(t('menuTheme'))}">
        ${isDark ? icons.sun(15) : icons.moon(15)}
      </button>
      <a href="#/" class="btn btn-primary btn-sm" style="text-decoration:none;">
        ${escapeHtml(t('sharedBackToApp'))}
      </a>
    </div>
  `;

  topbar.querySelector('[data-sw-lang]')?.addEventListener('click', async () => {
    await switchLanguage(isPt ? 'en' : 'pt');
  });
  topbar.querySelector('[data-sw-theme]')?.addEventListener('click', async () => {
    await switchTheme(isDark ? 'light' : 'dark');
  });

  page.appendChild(topbar);

  const main = document.createElement('main');
  main.className = 'shared-container';
  page.appendChild(main);

  if (!payload) {
    main.innerHTML = `
      <div class="empty-state">
        ${icons.shieldAlert(34)}
        <h3>${escapeHtml(t('sharedInvalidTitle'))}</h3>
        <p>${escapeHtml(t('sharedInvalidDesc'))}</p>
        <a href="#/" class="btn btn-primary" style="text-decoration:none;">${escapeHtml(t('sharedBackToApp'))}</a>
      </div>
    `;
    return page;
  }

  const resources = inspectWorkExternalResources(payload);
  const containsImages = hasExternalImages(resources);
  const globalBlocked = state.settings.disableExternalLinksGlobally;

  let gatePassed = resources.length === 0;
  let allowExternalImages = false;
  let stripLinks = globalBlocked;

  function renderMain(): void {
    main.innerHTML = '';
    if (!gatePassed) {
      renderSecurityGate();
    } else {
      renderCatalog();
    }
  }

  function renderSecurityGate(): void {
    const card = document.createElement('div');
    card.className = 'security-gate-card';

    card.innerHTML = `
      <div class="security-gate-head">
        <div class="security-gate-icon">${icons.shieldAlert(20)}</div>
        <div>
          <h1 class="security-gate-title">${escapeHtml(t('gateTitle'))}</h1>
          <div class="muted" style="font-size:12.5px;">${escapeHtml(payload!.w)} — ${escapeHtml(payload!.a)}</div>
        </div>
      </div>

      <p style="margin:0;color:var(--ink-secondary);line-height:1.6;">
        ${escapeHtml(t('gateDesc'))}
      </p>

      ${
        globalBlocked
          ? `<div class="share-security-note" style="border-color:var(--warning);color:var(--ink);margin-top:14px;">
              <strong>${escapeHtml(t('gateGlobalDisabledBanner'))}</strong>
            </div>`
          : ''
      }

      <div class="security-url-list">
        ${resources
          .map(
            (res) => `
          <div class="security-url-item">
            <span class="security-url-role">${escapeHtml(t(`gateRole_${res.role}`))} · ${escapeHtml(res.host)}</span>
            <span class="security-url-raw">${escapeHtml(res.url)}</span>
          </div>
        `
          )
          .join('')}
      </div>

      <div style="display:flex;flex-direction:column;gap:8px;margin-top:14px;">
        <label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;">
          <input type="checkbox" data-wgate-strip ${stripLinks ? 'checked' : ''} ${globalBlocked ? 'disabled' : ''} />
          <span>${escapeHtml(t('gateStripLinksCheckbox'))}</span>
        </label>
      </div>

      <div class="security-gate-actions">
        <button type="button" class="btn btn-primary" data-wopen-safe>
          ${icons.shield(15)} ${escapeHtml(t('gateOpenSafe'))}
        </button>
        ${
          containsImages && !globalBlocked
            ? `<button type="button" class="btn" data-wopen-images>
                ${escapeHtml(t('gateOpenWithImages'))}
              </button>`
            : ''
        }
      </div>
    `;

    card.querySelector('[data-wgate-strip]')?.addEventListener('change', (e) => {
      stripLinks = (e.target as HTMLInputElement).checked;
    });
    card.querySelector('[data-wopen-safe]')?.addEventListener('click', () => {
      allowExternalImages = false;
      gatePassed = true;
      renderMain();
    });
    card.querySelector('[data-wopen-images]')?.addEventListener('click', () => {
      allowExternalImages = true;
      gatePassed = true;
      renderMain();
    });

    main.appendChild(card);
  }

  function renderCatalog(): void {
    const p = payload!;
    const article = document.createElement('article');
    article.className = 'shared-article';

    const existingWork = state.works.find((w) => w.uuid === p.u);
    const effectiveCoverUrl = allowExternalImages && !globalBlocked ? p.wu || '' : '';
    const effectiveAvatarUrl = allowExternalImages && !globalBlocked ? p.au || '' : '';
    const initials = p.a.slice(0, 2).toUpperCase();

    const cleanText = (s?: string) =>
      !s ? '' : stripLinks || globalBlocked ? stripExternalLinksFromMarkdown(s) : s;

    const renderChapterList = (items: SharedWorkChapterItem[]): string => {
      return items
        .map((ch) => {
          const chImg = allowExternalImages && !globalBlocked ? ch.cu || '' : '';
          const desc = cleanText(ch.d);
          return `
            <div class="chapter-row">
              <div class="chapter-top ${chImg ? '' : 'no-cover'}">
                ${
                  chImg
                    ? `<div class="chapter-cover"><img src="${escapeHtml(chImg)}" alt="${escapeHtml(ch.t)}" referrerpolicy="no-referrer" loading="lazy" /></div>`
                    : ''
                }
                <div>
                  <h4 class="chapter-title">${escapeHtml(ch.t)}</h4>
                  ${desc ? `<p class="chapter-desc">${escapeHtml(desc)}</p>` : ''}
                </div>
              </div>
            </div>
          `;
        })
        .join('');
    };

    const seasonUuidSet = new Set(p.ss.map((s) => s.u));
    const looseChapters = p.cs.filter((ch) => !ch.su || !seasonUuidSet.has(ch.su));

    article.innerHTML = `
      <div class="shared-author-bar">
        <div class="shared-author-left">
          <div class="avatar-circle">
            ${
              effectiveAvatarUrl
                ? `<img src="${escapeHtml(effectiveAvatarUrl)}" alt="" referrerpolicy="no-referrer" />`
                : escapeHtml(initials)
            }
          </div>
          <div>
            <div style="font-size:12px;color:var(--ink-muted);">${escapeHtml(t('sharedWorkBy'))}</div>
            <div style="font-weight:700;font-size:14px;">${escapeHtml(p.a)}</div>
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <span class="badge">${escapeHtml(t('sharedWorkNoReviewsBadge'))}</span>
          ${
            containsImages
              ? `<span class="badge ${allowExternalImages ? 'badge-warning' : 'badge-success'}">
                  ${icons.shield(12)} ${escapeHtml(
                    allowExternalImages
                      ? t('sharedImagesLoadedBadge')
                      : t('sharedImagesBlockedBadge')
                  )}
                </span>`
              : ''
          }
        </div>
      </div>

      <div class="shared-article-header">
        <div class="shared-cover">
          ${
            effectiveCoverUrl
              ? `<img src="${escapeHtml(effectiveCoverUrl)}" alt="${escapeHtml(p.w)}" referrerpolicy="no-referrer" />`
              : `<div class="typographic-cover">
                  <span class="typographic-cover-cat">${escapeHtml(p.c)}</span>
                  <span class="typographic-cover-title" style="font-size:16px;">${escapeHtml(p.w)}</span>
                </div>`
          }
        </div>

        <div style="display:flex;flex-direction:column;gap:8px;min-width:0;flex:1;">
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <span class="badge badge-accent">${escapeHtml(p.c)}</span>
            ${p.yr ? `<span class="badge">${escapeHtml(p.yr)}</span>` : ''}
            ${p.cr ? `<span class="muted" style="font-size:13px;">${escapeHtml(p.cr)}</span>` : ''}
            <span class="badge mono" style="font-size:10.5px;">UUID: ${escapeHtml(p.u.slice(0, 8))}…</span>
          </div>

          <h1 class="work-hero-title" style="font-size:28px;">${escapeHtml(p.w)}</h1>
          ${p.d ? `<p class="work-hero-desc">${escapeHtml(cleanText(p.d))}</p>` : ''}

          <div class="review-card-meta" style="margin-top:4px;">
            <span>${escapeHtml(t('shareWorkSummary', { seasons: p.ss.length, chapters: p.cs.length }))}</span>
            <span>· ${escapeHtml(formatDateTime(p.ts))}</span>
          </div>

          <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;">
            <button type="button" class="btn btn-primary" data-import-work>
              ${icons.bookmarkPlus(15)} ${escapeHtml(
                existingWork
                  ? t('sharedWorkSyncBtn', { work: existingWork.title })
                  : t('sharedWorkImportBtn')
              )}
            </button>
            ${
              existingWork
                ? `<button type="button" class="btn" data-open-local-work>
                    ${escapeHtml(t('sharedWorkOpenInApp'))}
                  </button>`
                : ''
            }
          </div>
        </div>
      </div>

      <div style="margin-top:10px;">
        ${
          p.ss.length === 0 && looseChapters.length === 0
            ? `<p class="muted" style="font-size:13.5px;">${escapeHtml(t('sharedWorkNoEpisodes'))}</p>`
            : ''
        }

        ${p.ss
          .map((season) => {
            const sChapters = p.cs.filter((ch) => ch.su === season.u);
            return `
              <div class="season-block">
                <div class="season-header">
                  <div class="season-title-wrap">
                    <h3 class="season-title">${escapeHtml(season.t)}</h3>
                    <span class="badge">${sChapters.length}</span>
                  </div>
                </div>
                <div class="chapters-list">
                  ${
                    sChapters.length > 0
                      ? renderChapterList(sChapters)
                      : `<div style="padding:14px 18px;color:var(--ink-muted);font-size:13px;">—</div>`
                  }
                </div>
              </div>
            `;
          })
          .join('')}

        ${
          looseChapters.length > 0
            ? `<div class="season-block">
                <div class="season-header">
                  <div class="season-title-wrap">
                    <h3 class="season-title">${escapeHtml(t('looseChaptersTitle'))}</h3>
                    <span class="badge">${looseChapters.length}</span>
                  </div>
                </div>
                <div class="chapters-list">
                  ${renderChapterList(looseChapters)}
                </div>
              </div>`
            : ''
        }
      </div>
    `;

    article.querySelector('[data-open-local-work]')?.addEventListener('click', () => {
      if (!existingWork) return;
      state.activeWorkId = existingWork.id;
      window.location.hash = '#/';
    });

    article.querySelector('[data-import-work]')?.addEventListener('click', async () => {
      const now = new Date().toISOString();
      const matched = state.works.find((w) => w.uuid === p.u);
      const allowSavingUrls = !stripLinks && !globalBlocked;

      let workId: string;
      if (matched) {
        workId = matched.id;
      } else {
        workId = uid('wrk');
        const matchedCat =
          state.categories.find((c) => c.id === p.cid) ||
          state.categories.find(
            (c) =>
              c.namePt.toLowerCase() === p.c.toLowerCase() ||
              c.nameEn.toLowerCase() === p.c.toLowerCase()
          );

        await saveWork(
          {
            id: workId,
            uuid: p.u || generateUuid(),
            title: p.w,
            categoryId: matchedCat?.id || 'other',
            folderId: null,
            status: 'planned',
            description: cleanText(p.d),
            year: p.yr || '',
            creator: p.cr || '',
            localCoverId: null,
            shareCoverUrl: allowSavingUrls ? p.wu || '' : '',
            manualRating: null,
            createdAt: now,
            updatedAt: now,
          },
          p.l
        );
      }

      // Sync seasons by UUID
      const existingSeasons = state.seasons.filter((s) => s.workId === workId);
      const seasonIdByUuid = new Map<string, string>(
        existingSeasons.map((s) => [s.uuid, s.id])
      );
      let addedSeasons = 0;

      for (let i = 0; i < p.ss.length; i++) {
        const s = p.ss[i];
        if (seasonIdByUuid.has(s.u)) continue;
        const newSeasonId = uid('sea');
        await saveSeason({
          id: newSeasonId,
          uuid: s.u || generateUuid(),
          workId,
          number: s.n,
          title: s.t,
          manualRating: null,
          order: existingSeasons.length + addedSeasons,
          createdAt: now,
          updatedAt: now,
        });
        seasonIdByUuid.set(s.u, newSeasonId);
        addedSeasons++;
      }

      // Sync chapters by UUID
      const existingChapters = state.chapters.filter((c) => c.workId === workId);
      const existingChUuids = new Set(existingChapters.map((c) => c.uuid));
      let addedChapters = 0;

      for (let i = 0; i < p.cs.length; i++) {
        const ch = p.cs[i];
        if (existingChUuids.has(ch.u)) continue;
        const seasonId = ch.su ? seasonIdByUuid.get(ch.su) ?? null : null;
        await saveChapter(
          {
            id: uid('chp'),
            uuid: ch.u || generateUuid(),
            workId,
            seasonId,
            number: ch.n,
            title: ch.t,
            description: cleanText(ch.d),
            localCoverId: null,
            shareCoverUrl: allowSavingUrls ? ch.cu || '' : '',
            order: existingChapters.length + addedChapters,
            createdAt: now,
            updatedAt: now,
          },
          p.l
        );
        existingChUuids.add(ch.u);
        addedChapters++;
      }

      await loadAllState();
      if (matched) {
        showToast(
          t('sharedWorkSyncedToast', {
            work: matched.title,
            seasons: addedSeasons,
            chapters: addedChapters,
          }),
          4200
        );
      } else {
        showToast(t('sharedWorkImportedToast', { work: p.w }), 4000);
      }
      renderMain();
    });

    main.appendChild(article);
  }

  renderMain();
  return page;
}
