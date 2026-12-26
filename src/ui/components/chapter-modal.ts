import type { Chapter, Season, Work } from '../../types.js';
import {
  deleteImage,
  generateUuid,
  saveChapter,
  saveImage,
  saveSeason,
  uid,
} from '../../core/db.js';
import { optimizeImageFile } from '../../core/image.js';
import {
  categoryGroupLabel,
  categoryItemLabel,
  t,
} from '../../i18n/index.js';
import {
  getCategoryById,
  loadAllState,
  resolveImageUrl,
  state,
} from '../../state.js';
import { escapeHtml, openModal } from '../dom.js';
import { icons } from '../icons.js';
import { createStarPicker } from './star-picker.js';

export function openSeasonModal(work: Work, existing?: Season): void {
  const cat = getCategoryById(work.categoryId);
  const groupLabel = categoryGroupLabel(cat);
  const workSeasons = state.seasons.filter((s) => s.workId === work.id);
  const nextNum = existing ? existing.number : workSeasons.length + 1;

  const modal = openModal({
    title: existing
      ? `${t('edit')} — ${groupLabel}`
      : `${t('add')} — ${groupLabel}`,
    size: 'sm',
  });

  modal.body.innerHTML = `
    <div class="form-grid-2">
      <div class="field">
        <label for="s-num">${escapeHtml(t('seasonNumber'))}</label>
        <input id="s-num" class="input" type="number" min="0" value="${nextNum}" />
      </div>
      <div class="field">
        <label for="s-title">${escapeHtml(t('seasonTitle'))}</label>
        <input id="s-title" class="input" type="text" maxlength="90" value="${escapeHtml(
          existing?.title || `${groupLabel} ${nextNum}`
        )}" />
      </div>
    </div>
    <div class="field">
      <label>${escapeHtml(t('seasonManualRatingLabel'))}</label>
      <div data-season-rating></div>
    </div>
  `;

  const ratingPicker = createStarPicker({
    initial: existing?.manualRating ?? null,
    allowNull: true,
  });
  modal.body.querySelector('[data-season-rating]')?.appendChild(ratingPicker.element);

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn';
  cancelBtn.textContent = t('cancel');
  cancelBtn.addEventListener('click', modal.close);

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'btn btn-primary';
  saveBtn.textContent = t('save');
  saveBtn.addEventListener('click', async () => {
    const num = Number((modal.body.querySelector('#s-num') as HTMLInputElement).value) || 1;
    const title =
      (modal.body.querySelector('#s-title') as HTMLInputElement).value.trim() ||
      `${groupLabel} ${num}`;
    const now = new Date().toISOString();

    await saveSeason({
      id: existing ? existing.id : uid('sea'),
      uuid: existing?.uuid || generateUuid(),
      workId: work.id,
      number: num,
      title,
      manualRating: ratingPicker.getValue(),
      order: existing ? existing.order : workSeasons.length,
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
    });
    modal.close();
    await loadAllState();
  });

  modal.footer.append(cancelBtn, saveBtn);
}

export function openChapterModal(
  work: Work,
  defaultSeasonId: string | null,
  existing?: Chapter
): void {
  const cat = getCategoryById(work.categoryId);
  const itemLabel = categoryItemLabel(cat);
  const workSeasons = state.seasons.filter((s) => s.workId === work.id);
  const existingSeasonId = existing ? existing.seasonId : defaultSeasonId;
  const siblingChapters = state.chapters.filter(
    (c) => c.workId === work.id && c.seasonId === existingSeasonId
  );
  const nextNum = existing ? existing.number : siblingChapters.length + 1;

  const modal = openModal({
    title: existing
      ? `${t('edit')} — ${itemLabel}`
      : `${t('add')} — ${itemLabel}`,
    size: 'md',
  });

  let pendingFile: File | null = null;
  let removeCover = false;

  modal.body.innerHTML = `
    <div class="form-grid-2">
      <div class="field">
        <label for="c-season">${escapeHtml(t('chapterSeason'))}</label>
        <select id="c-season" class="select">
          <option value="">${escapeHtml(t('chapterNoSeason'))}</option>
          ${workSeasons
            .map(
              (s) =>
                `<option value="${escapeHtml(s.id)}" ${existingSeasonId === s.id ? 'selected' : ''}>${escapeHtml(s.title)}</option>`
            )
            .join('')}
        </select>
      </div>
      <div class="field">
        <label for="c-num">${escapeHtml(t('chapterNumber'))}</label>
        <input id="c-num" class="input" type="number" min="0" value="${nextNum}" />
      </div>
    </div>

    <div class="field">
      <label for="c-title">${escapeHtml(t('chapterTitle'))}</label>
      <input id="c-title" class="input" type="text" maxlength="120" value="${escapeHtml(
        existing?.title || `${itemLabel} ${nextNum}`
      )}" />
    </div>

    <div class="field">
      <label for="c-desc">${escapeHtml(t('chapterDescription'))}</label>
      <textarea id="c-desc" class="textarea" rows="3">${escapeHtml(existing?.description || '')}</textarea>
    </div>

    <div class="field">
      <label>${escapeHtml(t('chapterLocalCover'))}</label>
      <div class="image-upload-row">
        <div class="image-upload-thumb is-wide" data-ch-preview>${icons.image(20)}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <label class="btn btn-sm" style="cursor:pointer;">
            ${icons.upload(14)} ${escapeHtml(t('chooseImage'))}
            <input type="file" accept="image/*" style="display:none;" data-ch-input />
          </label>
          <button type="button" class="btn btn-ghost btn-sm" data-ch-remove>${escapeHtml(t('removeImage'))}</button>
        </div>
      </div>
    </div>

    <div class="field">
      <label for="c-share-url">${escapeHtml(t('chapterShareCoverUrl'))}</label>
      <input id="c-share-url" class="input" type="url" value="${escapeHtml(existing?.shareCoverUrl || '')}" placeholder="https://..." />
      <span class="field-hint">${escapeHtml(t('workShareCoverHint'))}</span>
    </div>
  `;

  const preview = modal.body.querySelector('[data-ch-preview]') as HTMLElement;
  const fileInput = modal.body.querySelector('[data-ch-input]') as HTMLInputElement;

  if (existing?.localCoverId) {
    resolveImageUrl(existing.localCoverId).then((url) => {
      if (url && !pendingFile && !removeCover) {
        preview.innerHTML = `<img src="${url}" alt="" />`;
      }
    });
  }

  fileInput.addEventListener('change', () => {
    const f = fileInput.files?.[0];
    if (!f) return;
    pendingFile = f;
    removeCover = false;
    preview.innerHTML = `<img src="${URL.createObjectURL(f)}" alt="" />`;
  });

  modal.body.querySelector('[data-ch-remove]')?.addEventListener('click', () => {
    pendingFile = null;
    removeCover = true;
    preview.innerHTML = icons.image(20);
  });

  const cancelBtn = document.createElement('button');
  cancelBtn.type = 'button';
  cancelBtn.className = 'btn';
  cancelBtn.textContent = t('cancel');
  cancelBtn.addEventListener('click', modal.close);

  const saveBtn = document.createElement('button');
  saveBtn.type = 'button';
  saveBtn.className = 'btn btn-primary';
  saveBtn.textContent = t('save');
  saveBtn.addEventListener('click', async () => {
    const chId = existing ? existing.id : uid('chp');
    const now = new Date().toISOString();
    const seasonId = (modal.body.querySelector('#c-season') as HTMLSelectElement).value || null;
    const num = Number((modal.body.querySelector('#c-num') as HTMLInputElement).value) || 1;
    const title =
      (modal.body.querySelector('#c-title') as HTMLInputElement).value.trim() ||
      `${itemLabel} ${num}`;
    const description = (modal.body.querySelector('#c-desc') as HTMLTextAreaElement).value.trim();
    const shareCoverUrl = (modal.body.querySelector('#c-share-url') as HTMLInputElement).value.trim();

    let localCoverId = existing?.localCoverId ?? null;
    if (removeCover && localCoverId) {
      await deleteImage(localCoverId);
      localCoverId = null;
    }
    if (pendingFile) {
      if (localCoverId) await deleteImage(localCoverId);
      const opt = await optimizeImageFile(pendingFile, 960, 0.8);
      const imgId = uid('img');
      await saveImage({
        id: imgId,
        kind: 'chapter_cover',
        ownerId: chId,
        mimeType: opt.mimeType,
        blob: opt.blob,
        bytes: opt.bytes,
        width: opt.width,
        height: opt.height,
        createdAt: now,
      });
      localCoverId = imgId;
    }

    await saveChapter(
      {
        id: chId,
        uuid: existing?.uuid || generateUuid(),
        workId: work.id,
        seasonId,
        number: num,
        title,
        description,
        localCoverId,
        shareCoverUrl,
        order: existing ? existing.order : siblingChapters.length,
        createdAt: existing ? existing.createdAt : now,
        updatedAt: now,
      },
      state.settings.language
    );

    modal.close();
    await loadAllState();
  });

  modal.footer.append(cancelBtn, saveBtn);
}
