import type { SharePayload } from '../../types.js';
import { exportReviewCardPng } from '../../core/card-export.js';
import {
  generateUuid,
  saveChapter,
  saveReview,
  saveSeason,
  saveWork,
  uid,
} from '../../core/db.js';
import {
  bindSpoilerInteractions,
  renderMarkdown,
  stripExternalLinksFromMarkdown,
} from '../../core/markdown.js';
import { formatRating } from '../../core/ratings.js';
import { hasExternalImages, inspectExternalResources } from '../../core/share.js';
import { formatDateTime, t } from '../../i18n/index.js';
import {
  loadAllState,
  state,
  switchLanguage,
  switchTheme,
} from '../../state.js';
import { escapeHtml, showToast, triggerDownload } from '../dom.js';
import { icons } from '../icons.js';
import { renderStarsHtml } from '../components/star-picker.js';

export function renderSharedView(payload: SharePayload | null): HTMLElement {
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
      <button type="button" class="btn btn-ghost btn-sm" data-sh-lang>${isPt ? 'EN' : 'PT'}</button>
      <button type="button" class="btn btn-ghost btn-icon btn-sm" data-sh-theme aria-label="${escapeHtml(t('menuTheme'))}">
        ${isDark ? icons.sun(15) : icons.moon(15)}
      </button>
      <a href="#/" class="btn btn-primary btn-sm" style="text-decoration:none;">
        ${escapeHtml(t('sharedBackToApp'))}
      </a>
    </div>
  `;

  topbar.querySelector('[data-sh-lang]')?.addEventListener('click', async () => {
    await switchLanguage(isPt ? 'en' : 'pt');
  });
  topbar.querySelector('[data-sh-theme]')?.addEventListener('click', async () => {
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

  const resources = inspectExternalResources(payload);
  const containsImages = hasExternalImages(resources);
  const globalBlocked = state.settings.disableExternalLinksGlobally;

  // Always show the anti-IP phishing gate first when any external URL/image exists
  let gatePassed = resources.length === 0;
  let allowExternalImages = false;
  let disableLinks = globalBlocked || Boolean(payload.nl);
  let stripLinks = Boolean(payload.nl);

  function renderMain(): void {
    main.innerHTML = '';
    if (!gatePassed) {
      renderSecurityGate();
    } else {
      renderArticle();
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
          <input type="checkbox" data-gate-disable-links ${disableLinks ? 'checked' : ''} ${globalBlocked ? 'disabled' : ''} />
          <span>${escapeHtml(t('gateDisableLinksCheckbox'))}</span>
        </label>
        <label style="display:flex;align-items:center;gap:8px;font-size:13px;cursor:pointer;">
          <input type="checkbox" data-gate-strip-links ${stripLinks ? 'checked' : ''} />
          <span>${escapeHtml(t('gateStripLinksCheckbox'))}</span>
        </label>
      </div>

      <div class="security-gate-actions">
        <button type="button" class="btn btn-primary" data-open-safe>
          ${icons.shield(15)} ${escapeHtml(t('gateOpenSafe'))}
        </button>
        ${
          containsImages && !globalBlocked
            ? `<button type="button" class="btn" data-open-images>
                ${escapeHtml(t('gateOpenWithImages'))}
              </button>`
            : ''
        }
      </div>
    `;

    card.querySelector('[data-gate-disable-links]')?.addEventListener('change', (e) => {
      disableLinks = (e.target as HTMLInputElement).checked;
    });
    card.querySelector('[data-gate-strip-links]')?.addEventListener('change', (e) => {
      stripLinks = (e.target as HTMLInputElement).checked;
    });

    card.querySelector('[data-open-safe]')?.addEventListener('click', () => {
      allowExternalImages = false;
      gatePassed = true;
      renderMain();
    });

    card.querySelector('[data-open-images]')?.addEventListener('click', () => {
      allowExternalImages = true;
      gatePassed = true;
      renderMain();
    });

    main.appendChild(card);
  }

  function renderArticle(): void {
    const p = payload!;
    const article = document.createElement('article');
    article.className = 'shared-article';

    const effectiveCoverUrl = allowExternalImages && !globalBlocked ? p.cu || p.wu || '' : '';
    const effectiveAvatarUrl = allowExternalImages && !globalBlocked ? p.au || '' : '';
    const isChapterReview = Boolean(p.cn);

    const bodySource = stripLinks ? stripExternalLinksFromMarkdown(p.b) : p.b;
    const renderedBody = renderMarkdown(bodySource, {
      disableExternalLinks: disableLinks || globalBlocked || stripLinks,
      externalLinksBlockedLabel: t('linkDisabledLabel'),
      spoilerLabel: t('spoilerRevealHint'),
    });

    const initials = p.a.slice(0, 2).toUpperCase();
    const matchedExistingWork = p.wuId
      ? state.works.find((w) => w.uuid === p.wuId)
      : undefined;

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
            <div style="font-size:12px;color:var(--ink-muted);">${escapeHtml(t('sharedBy'))}</div>
            <div style="font-weight:700;font-size:14px;">${escapeHtml(p.a)}</div>
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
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
          ${
            disableLinks || globalBlocked || stripLinks
              ? `<span class="badge badge-warning">${escapeHtml(t('sharedLinksBlockedBadge'))}</span>`
              : ''
          }
        </div>
      </div>

      <div class="shared-article-header">
        <div class="shared-cover ${isChapterReview ? 'is-wide' : ''}">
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
            ${p.sn ? `<span class="badge">${escapeHtml(p.sn)}</span>` : ''}
            ${p.cn ? `<span class="badge">${escapeHtml(p.cn)}</span>` : ''}
            ${
              matchedExistingWork
                ? `<span class="badge badge-success">${escapeHtml(t('sharedMatchedWorkBadge'))}</span>`
                : ''
            }
          </div>
          <h1 class="work-hero-title" style="font-size:28px;">${escapeHtml(p.w)}</h1>
          ${p.rt ? `<h2 class="serif" style="margin:2px 0 0;font-size:20px;font-weight:600;color:var(--ink-secondary);">${escapeHtml(p.rt)}</h2>` : ''}

          <div style="display:flex;align-items:center;gap:10px;margin-top:4px;flex-wrap:wrap;">
            <span class="rating-value" style="font-size:17px;">
              ${renderStarsHtml(p.r, 18)}
              <span>${formatRating(p.r)} / 5.0</span>
            </span>
          </div>

          <div class="review-card-meta" style="margin-top:4px;">
            <span style="display:inline-flex;align-items:center;gap:4px;">
              ${icons.clock(12)} ${escapeHtml(t('postedAt'))}: ${escapeHtml(formatDateTime(p.ts))}
            </span>
            ${
              p.ed
                ? `<span>(${escapeHtml(t('editedAt'))}: ${escapeHtml(formatDateTime(p.ed))})</span>`
                : ''
            }
          </div>

          ${
            p.wm !== undefined || p.wa !== undefined || p.sa !== undefined
              ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:6px;">
                  ${
                    p.wm !== undefined
                      ? `<span class="badge">${escapeHtml(t('generalRating'))}: <strong>${formatRating(p.wm)}</strong></span>`
                      : ''
                  }
                  ${
                    p.wa !== undefined
                      ? `<span class="badge">${escapeHtml(t('seasonsEpisodesAvg'))}: <strong>${formatRating(p.wa)}</strong></span>`
                      : ''
                  }
                  ${
                    p.sa !== undefined
                      ? `<span class="badge">${escapeHtml(t('seasonAvg'))}: <strong>${formatRating(p.sa)}</strong></span>`
                      : ''
                  }
                </div>`
              : ''
          }
        </div>
      </div>

      <div class="md-content">${renderedBody}</div>

      <div class="shared-footer-actions">
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-sm" data-sh-save>
            ${icons.bookmarkPlus(14)} ${escapeHtml(t('sharedSaveToLibrary'))}
          </button>
          <button type="button" class="btn btn-sm" data-sh-png>
            ${icons.image(14)} ${escapeHtml(t('shareDownloadPng'))}
          </button>
        </div>

        ${
          !globalBlocked
            ? `<label style="display:flex;align-items:center;gap:6px;font-size:12px;color:var(--ink-secondary);cursor:pointer;">
                <input type="checkbox" data-sh-toggle-strip ${stripLinks ? 'checked' : ''} />
                <span>${escapeHtml(t('sharedToggleStripLinks'))}</span>
              </label>`
            : ''
        }
      </div>
    `;

    bindSpoilerInteractions(article);

    article.querySelector('[data-sh-toggle-strip]')?.addEventListener('change', (e) => {
      stripLinks = (e.target as HTMLInputElement).checked;
      disableLinks = stripLinks || globalBlocked;
      renderMain();
    });

    article.querySelector('[data-sh-png]')?.addEventListener('click', async () => {
      const safePayload: SharePayload = stripLinks
        ? { ...p, b: stripExternalLinksFromMarkdown(p.b) }
        : p;
      const blob = await exportReviewCardPng(
        safePayload,
        state.settings.theme,
        state.settings.language,
        null
      );
      const slug = p.w.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'review';
      triggerDownload(blob, `qticize-card-${slug}.png`);
    });

    article.querySelector('[data-sh-save]')?.addEventListener('click', async () => {
      const now = new Date().toISOString();

      // Match existing work automatically by UUID when available
      const existingWork = p.wuId
        ? state.works.find((w) => w.uuid === p.wuId)
        : undefined;

      let workId: string;
      if (existingWork) {
        workId = existingWork.id;
      } else {
        workId = uid('wrk');
        const matchedCat =
          (p.cid ? state.categories.find((c) => c.id === p.cid) : undefined) ||
          state.categories.find(
            (c) =>
              c.namePt.toLowerCase() === p.c.toLowerCase() ||
              c.nameEn.toLowerCase() === p.c.toLowerCase()
          );

        await saveWork(
          {
            id: workId,
            uuid: p.wuId || generateUuid(),
            title: p.w,
            categoryId: matchedCat?.id || 'other',
            folderId: null,
            status: 'completed',
            description: `${t('sharedBy')}: ${p.a}`,
            year: '',
            creator: '',
            localCoverId: null,
            shareCoverUrl: stripLinks || globalBlocked ? '' : p.wu || '',
            manualRating: p.wm ?? p.r,
            createdAt: now,
            updatedAt: now,
          },
          p.l
        );
      }

      let seasonId: string | null = null;
      let chapterId: string | null = null;

      if (p.sn || p.suId) {
        const workSeasons = state.seasons.filter((s) => s.workId === workId);
        const matchedSeason =
          (p.suId ? workSeasons.find((s) => s.uuid === p.suId) : undefined) ||
          (p.sn
            ? workSeasons.find((s) => s.title.toLowerCase() === p.sn!.toLowerCase())
            : undefined);

        if (matchedSeason) {
          seasonId = matchedSeason.id;
        } else {
          seasonId = uid('sea');
          await saveSeason({
            id: seasonId,
            uuid: p.suId || generateUuid(),
            workId,
            number: p.snum ?? workSeasons.length + 1,
            title: p.sn || `Season ${workSeasons.length + 1}`,
            manualRating: p.sm ?? null,
            order: workSeasons.length,
            createdAt: now,
            updatedAt: now,
          });
        }
      }

      if (p.cn || p.cuId) {
        const workChapters = state.chapters.filter((c) => c.workId === workId);
        const matchedChapter =
          (p.cuId ? workChapters.find((c) => c.uuid === p.cuId) : undefined) ||
          (p.cn
            ? workChapters.find(
                (c) =>
                  c.seasonId === seasonId &&
                  c.title.toLowerCase() === p.cn!.toLowerCase()
              )
            : undefined);

        if (matchedChapter) {
          chapterId = matchedChapter.id;
        } else {
          chapterId = uid('chp');
          await saveChapter(
            {
              id: chapterId,
              uuid: p.cuId || generateUuid(),
              workId,
              seasonId,
              number: p.cnum ?? workChapters.length + 1,
              title: p.cn || `Episode ${workChapters.length + 1}`,
              description: '',
              localCoverId: null,
              shareCoverUrl: stripLinks || globalBlocked ? '' : p.cu || '',
              order: workChapters.length,
              createdAt: now,
              updatedAt: now,
            },
            p.l
          );
        }
      }

      await saveReview({
        id: uid('rev'),
        workId,
        seasonId,
        chapterId,
        title: p.rt ? `${p.rt} (${p.a})` : `${t('sharedBy')} ${p.a}`,
        rating: p.r,
        body: stripLinks || globalBlocked ? stripExternalLinksFromMarkdown(p.b) : p.b,
        lang: p.l,
        createdAt: p.ts,
        updatedAt: now,
      });

      await loadAllState();
      if (existingWork) {
        showToast(t('sharedSavedMatchedToast', { work: existingWork.title }), 4200);
      } else {
        showToast(t('sharedSavedToast'));
      }
    });

    main.appendChild(article);
  }

  renderMain();
  return page;
}
