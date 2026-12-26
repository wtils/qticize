import type { Chapter, Review, Season, Work } from '../../types.js';
import { exportReviewCardPng } from '../../core/card-export.js';
import { getImage } from '../../core/db.js';
import {
  generateQrCode,
  QR_MAX_BYTES,
  QR_SAFE_SCAN_BYTES,
  renderQrToSvg,
} from '../../core/qrcode.js';
import {
  buildSharePayload,
  buildWorkSharePayload,
  createShareLink,
  createWorkShareLink,
} from '../../core/share.js';
import { formatBytes, t } from '../../i18n/index.js';
import { getCategoryById, state } from '../../state.js';
import { escapeHtml, openModal, showToast, triggerDownload } from '../dom.js';
import { icons } from '../icons.js';

export function openShareModal(params: {
  review: Review;
  work: Work;
  season?: Season | null;
  chapter?: Chapter | null;
}): void {
  const { review, work, season = null, chapter = null } = params;
  const category = getCategoryById(work.categoryId);

  const modal = openModal({ title: t('shareModalTitle'), size: 'md' });

  let stripLinks = state.settings.disableExternalLinksGlobally;
  let includeCover = Boolean(work.shareCoverUrl || chapter?.shareCoverUrl);
  let includeAvatar = Boolean(state.profile.shareAvatarUrl);
  let latestSvg = '';

  async function rebuild(): Promise<void> {
    const payload = buildSharePayload({
      review,
      work,
      category,
      profile: state.profile,
      seasons: state.seasons,
      chapters: state.chapters,
      reviews: state.reviews,
      season,
      chapter,
      uiLang: state.settings.language,
      options: {
        stripLinks,
        includeShareCoverUrl: includeCover,
        includeShareAvatarUrl: includeAvatar,
      },
    });

    const built = await createShareLink(payload);
    const qr = generateQrCode(built.url);
    latestSvg = qr ? renderQrToSvg(qr, 4) : '';

    const savingsPct =
      built.rawJsonBytes > 0
        ? Math.max(
            0,
            Math.round(((built.rawJsonBytes - built.compressedBytes) / built.rawJsonBytes) * 100)
          )
        : 0;

    let qrStatusHtml = '';
    if (!qr) {
      qrStatusHtml = `<span class="badge badge-danger">${escapeHtml(
        t('shareQrTooLarge', { bytes: built.urlLength })
      )}</span>`;
    } else if (built.urlLength > QR_SAFE_SCAN_BYTES) {
      qrStatusHtml = `<span class="badge badge-warning">${escapeHtml(
        t('shareQrDenseWarn', { bytes: built.urlLength })
      )}</span>`;
    } else {
      qrStatusHtml = `<span class="badge badge-success">${escapeHtml(
        t('shareQrScanningOk', { bytes: built.compressedBytes })
      )}</span>`;
    }

    const capPct = Math.min(100, Math.round((built.urlLength / QR_MAX_BYTES) * 100));

    modal.body.innerHTML = `
      <div class="share-qr-box">
        ${
          qr
            ? `<div class="share-qr-frame">${latestSvg}</div>`
            : `<div style="padding:20px;text-align:center;color:var(--ink-muted);max-width:340px;">
                ${icons.qr(36)}
                <p style="margin:8px 0 0;font-size:12.5px;">${escapeHtml(
                  t('shareQrTooLarge', { bytes: built.urlLength })
                )}</p>
              </div>`
        }
        ${qrStatusHtml}
        <div style="width:100%;max-width:360px;">
          <div class="meter-bar">
            <div class="meter-fill ${
              !qr ? 'is-danger' : built.urlLength > QR_SAFE_SCAN_BYTES ? 'is-warn' : 'is-success'
            }" style="width:${Math.max(4, capPct)}%"></div>
          </div>
          <div class="muted" style="font-size:11.5px;text-align:center;">
            ${escapeHtml(
              t('shareCompressionSummary', {
                raw: formatBytes(built.rawJsonBytes),
                comp: formatBytes(built.compressedBytes),
                pct: savingsPct,
                lang: payload.l.toUpperCase(),
              })
            )}
          </div>
        </div>
      </div>

      <div class="field">
        <label>${escapeHtml(t('shareUrlLabel'))}</label>
        <div class="share-link-row">
          <input class="input share-link-input" type="text" readonly value="${escapeHtml(built.url)}" data-share-url />
          <button type="button" class="btn btn-primary" data-copy-link>
            ${icons.copy(14)} ${escapeHtml(t('copy'))}
          </button>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:8px;margin-top:12px;">
        <label style="display:flex;align-items:center;gap:8px;font-size:12.5px;cursor:pointer;">
          <input type="checkbox" data-opt-strip ${stripLinks ? 'checked' : ''} />
          <span>${escapeHtml(t('shareStripLinksOpt'))}</span>
        </label>
        ${
          work.shareCoverUrl || chapter?.shareCoverUrl
            ? `<label style="display:flex;align-items:center;gap:8px;font-size:12.5px;cursor:pointer;">
                <input type="checkbox" data-opt-cover ${includeCover ? 'checked' : ''} />
                <span>${escapeHtml(t('shareIncludeCoverOpt'))}</span>
              </label>`
            : ''
        }
        ${
          state.profile.shareAvatarUrl
            ? `<label style="display:flex;align-items:center;gap:8px;font-size:12.5px;cursor:pointer;">
                <input type="checkbox" data-opt-avatar ${includeAvatar ? 'checked' : ''} />
                <span>${escapeHtml(t('shareIncludeAvatarOpt'))}</span>
              </label>`
            : ''
        }
      </div>

      <div class="share-security-note">
        ${escapeHtml(t('sharePrivacyNote'))}
      </div>

      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;">
        <button type="button" class="btn btn-sm" data-dl-png>
          ${icons.image(14)} ${escapeHtml(t('shareDownloadPng'))}
        </button>
        ${
          qr
            ? `<button type="button" class="btn btn-sm" data-dl-qr>
                ${icons.download(14)} ${escapeHtml(t('shareDownloadQr'))}
              </button>`
            : ''
        }
      </div>
    `;

    modal.body.querySelector('[data-copy-link]')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(built.url);
        showToast(t('copied'));
      } catch {
        const inp = modal.body.querySelector('[data-share-url]') as HTMLInputElement;
        inp.select();
        document.execCommand('copy');
        showToast(t('copied'));
      }
    });

    modal.body.querySelector('[data-opt-strip]')?.addEventListener('change', (e) => {
      stripLinks = (e.target as HTMLInputElement).checked;
      rebuild();
    });
    modal.body.querySelector('[data-opt-cover]')?.addEventListener('change', (e) => {
      includeCover = (e.target as HTMLInputElement).checked;
      rebuild();
    });
    modal.body.querySelector('[data-opt-avatar]')?.addEventListener('change', (e) => {
      includeAvatar = (e.target as HTMLInputElement).checked;
      rebuild();
    });

    modal.body.querySelector('[data-dl-qr]')?.addEventListener('click', () => {
      if (!latestSvg) return;
      const slug = work.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'review';
      triggerDownload(new Blob([latestSvg], { type: 'image/svg+xml' }), `qticize-qr-${slug}.svg`);
    });

    modal.body.querySelector('[data-dl-png]')?.addEventListener('click', async () => {
      const coverId = chapter?.localCoverId || work.localCoverId;
      const imgRec = coverId ? await getImage(coverId) : undefined;
      const pngBlob = await exportReviewCardPng(
        built.payload,
        state.settings.theme,
        state.settings.language,
        imgRec?.blob ?? null
      );
      const slug = work.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'review';
      triggerDownload(pngBlob, `qticize-card-${slug}.png`);
    });
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn';
  closeBtn.textContent = t('close');
  closeBtn.addEventListener('click', modal.close);
  modal.footer.appendChild(closeBtn);

  rebuild();
}

export function openWorkShareModal(work: Work): void {
  const category = getCategoryById(work.categoryId);
  const workSeasons = state.seasons.filter((s) => s.workId === work.id);
  const workChapters = state.chapters.filter((c) => c.workId === work.id);

  const modal = openModal({ title: t('shareWorkModalTitle'), size: 'md' });

  const hasAnyCoverUrl = Boolean(
    work.shareCoverUrl || workChapters.some((c) => Boolean(c.shareCoverUrl))
  );
  const hasAnyChDesc = workChapters.some((c) => Boolean(c.description.trim()));

  let includeCovers = hasAnyCoverUrl;
  let includeAvatar = Boolean(state.profile.shareAvatarUrl);
  let includeChDesc = hasAnyChDesc;
  let latestSvg = '';

  async function rebuild(): Promise<void> {
    const payload = buildWorkSharePayload({
      work,
      category,
      profile: state.profile,
      seasons: state.seasons,
      chapters: state.chapters,
      uiLang: state.settings.language,
      options: {
        includeShareCoverUrls: includeCovers,
        includeShareAvatarUrl: includeAvatar,
        includeChapterDescriptions: includeChDesc,
      },
    });

    const built = await createWorkShareLink(payload);
    const qr = generateQrCode(built.url);
    latestSvg = qr ? renderQrToSvg(qr, 4) : '';

    const savingsPct =
      built.rawJsonBytes > 0
        ? Math.max(
            0,
            Math.round(((built.rawJsonBytes - built.compressedBytes) / built.rawJsonBytes) * 100)
          )
        : 0;

    let qrStatusHtml = '';
    if (!qr) {
      qrStatusHtml = `<span class="badge badge-danger">${escapeHtml(
        t('shareQrTooLarge', { bytes: built.urlLength })
      )}</span>`;
    } else if (built.urlLength > QR_SAFE_SCAN_BYTES) {
      qrStatusHtml = `<span class="badge badge-warning">${escapeHtml(
        t('shareQrDenseWarn', { bytes: built.urlLength })
      )}</span>`;
    } else {
      qrStatusHtml = `<span class="badge badge-success">${escapeHtml(
        t('shareQrScanningOk', { bytes: built.compressedBytes })
      )}</span>`;
    }

    const capPct = Math.min(100, Math.round((built.urlLength / QR_MAX_BYTES) * 100));

    modal.body.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:12px;">
        <span class="badge badge-accent">${escapeHtml(
          t('shareWorkSummary', {
            seasons: workSeasons.length,
            chapters: workChapters.length,
          })
        )}</span>
        <span class="badge mono" style="font-size:10.5px;" title="${escapeHtml(t('shareWorkUuidLabel'))}">
          UUID: ${escapeHtml(work.uuid.slice(0, 8))}…
        </span>
      </div>

      <div class="share-qr-box">
        ${
          qr
            ? `<div class="share-qr-frame">${latestSvg}</div>`
            : `<div style="padding:20px;text-align:center;color:var(--ink-muted);max-width:340px;">
                ${icons.qr(36)}
                <p style="margin:8px 0 0;font-size:12.5px;">${escapeHtml(
                  t('shareQrTooLarge', { bytes: built.urlLength })
                )}</p>
              </div>`
        }
        ${qrStatusHtml}
        <div style="width:100%;max-width:360px;">
          <div class="meter-bar">
            <div class="meter-fill ${
              !qr ? 'is-danger' : built.urlLength > QR_SAFE_SCAN_BYTES ? 'is-warn' : 'is-success'
            }" style="width:${Math.max(4, capPct)}%"></div>
          </div>
          <div class="muted" style="font-size:11.5px;text-align:center;">
            ${escapeHtml(
              t('shareCompressionSummary', {
                raw: formatBytes(built.rawJsonBytes),
                comp: formatBytes(built.compressedBytes),
                pct: savingsPct,
                lang: payload.l.toUpperCase(),
              })
            )}
          </div>
        </div>
      </div>

      <div class="field">
        <label>${escapeHtml(t('shareUrlLabel'))}</label>
        <div class="share-link-row">
          <input class="input share-link-input" type="text" readonly value="${escapeHtml(built.url)}" data-wshare-url />
          <button type="button" class="btn btn-primary" data-wcopy-link>
            ${icons.copy(14)} ${escapeHtml(t('copy'))}
          </button>
        </div>
      </div>

      <div style="display:flex;flex-direction:column;gap:8px;margin-top:12px;">
        ${
          hasAnyCoverUrl
            ? `<label style="display:flex;align-items:center;gap:8px;font-size:12.5px;cursor:pointer;">
                <input type="checkbox" data-wopt-covers ${includeCovers ? 'checked' : ''} />
                <span>${escapeHtml(t('shareWorkIncludeCoversOpt'))}</span>
              </label>`
            : ''
        }
        ${
          hasAnyChDesc
            ? `<label style="display:flex;align-items:center;gap:8px;font-size:12.5px;cursor:pointer;">
                <input type="checkbox" data-wopt-chdesc ${includeChDesc ? 'checked' : ''} />
                <span>${escapeHtml(t('shareWorkIncludeChDescOpt'))}</span>
              </label>`
            : ''
        }
        ${
          state.profile.shareAvatarUrl
            ? `<label style="display:flex;align-items:center;gap:8px;font-size:12.5px;cursor:pointer;">
                <input type="checkbox" data-wopt-avatar ${includeAvatar ? 'checked' : ''} />
                <span>${escapeHtml(t('shareIncludeAvatarOpt'))}</span>
              </label>`
            : ''
        }
      </div>

      <div class="share-security-note">
        ${escapeHtml(t('shareWorkPrivacyNote'))}
      </div>

      ${
        qr
          ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px;">
              <button type="button" class="btn btn-sm" data-wdl-qr>
                ${icons.download(14)} ${escapeHtml(t('shareDownloadQr'))}
              </button>
            </div>`
          : ''
      }
    `;

    modal.body.querySelector('[data-wcopy-link]')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(built.url);
        showToast(t('copied'));
      } catch {
        const inp = modal.body.querySelector('[data-wshare-url]') as HTMLInputElement;
        inp.select();
        document.execCommand('copy');
        showToast(t('copied'));
      }
    });

    modal.body.querySelector('[data-wopt-covers]')?.addEventListener('change', (e) => {
      includeCovers = (e.target as HTMLInputElement).checked;
      rebuild();
    });
    modal.body.querySelector('[data-wopt-chdesc]')?.addEventListener('change', (e) => {
      includeChDesc = (e.target as HTMLInputElement).checked;
      rebuild();
    });
    modal.body.querySelector('[data-wopt-avatar]')?.addEventListener('change', (e) => {
      includeAvatar = (e.target as HTMLInputElement).checked;
      rebuild();
    });

    modal.body.querySelector('[data-wdl-qr]')?.addEventListener('click', () => {
      if (!latestSvg) return;
      const slug = work.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32) || 'work';
      triggerDownload(new Blob([latestSvg], { type: 'image/svg+xml' }), `qticize-work-qr-${slug}.svg`);
    });
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn';
  closeBtn.textContent = t('close');
  closeBtn.addEventListener('click', modal.close);
  modal.footer.appendChild(closeBtn);

  rebuild();
}
