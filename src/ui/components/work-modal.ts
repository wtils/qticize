import type { Folder, Work, WorkStatus } from '../../types.js';
import { deleteImage, generateUuid, saveImage, saveWork, uid } from '../../core/db.js';
import { optimizeImageFile } from '../../core/image.js';
import { categoryName, t } from '../../i18n/index.js';
import { loadAllState, resolveImageUrl, state } from '../../state.js';
import { escapeHtml, openModal } from '../dom.js';
import { icons } from '../icons.js';
import { createStarPicker } from './star-picker.js';

function buildFolderOptions(
  folders: Folder[],
  parentId: string | null = null,
  depth = 0
): Array<{ id: string; label: string }> {
  const out: Array<{ id: string; label: string }> = [];
  for (const f of folders.filter((x) => x.parentId === parentId)) {
    out.push({ id: f.id, label: `${'— '.repeat(depth)}${f.name}` });
    out.push(...buildFolderOptions(folders, f.id, depth + 1));
  }
  return out;
}

export function openWorkModal(existing?: Work): void {
  const modal = openModal({
    title: existing ? t('workModalEdit') : t('workModalCreate'),
    size: 'md',
  });

  const defaultFolderId =
    existing !== undefined
      ? existing.folderId
      : state.selectedFolderId && state.selectedFolderId !== '__none__'
        ? state.selectedFolderId
        : null;

  const folderOpts = buildFolderOptions(state.folders);
  const statuses: WorkStatus[] = ['completed', 'in_progress', 'paused', 'dropped', 'planned'];

  let pendingCoverFile: File | null = null;
  let removeCover = false;

  modal.body.innerHTML = `
    <div class="field">
      <label for="w-title">${escapeHtml(t('workTitle'))}</label>
      <input id="w-title" class="input" type="text" required maxlength="140" value="${escapeHtml(existing?.title || '')}" />
    </div>

    <div class="form-grid-2">
      <div class="field">
        <label for="w-cat">${escapeHtml(t('workCategory'))}</label>
        <select id="w-cat" class="select">
          ${state.categories
            .map(
              (c) =>
                `<option value="${escapeHtml(c.id)}" ${
                  (existing?.categoryId || (state.selectedCategoryId !== 'all' ? state.selectedCategoryId : 'movie')) === c.id
                    ? 'selected'
                    : ''
                }>${escapeHtml(categoryName(c))}</option>`
            )
            .join('')}
        </select>
      </div>

      <div class="field">
        <label for="w-folder">${escapeHtml(t('workFolder'))}</label>
        <select id="w-folder" class="select">
          <option value="">${escapeHtml(t('uncategorizedFolder'))}</option>
          ${folderOpts
            .map(
              (o) =>
                `<option value="${escapeHtml(o.id)}" ${defaultFolderId === o.id ? 'selected' : ''}>${escapeHtml(o.label)}</option>`
            )
            .join('')}
        </select>
      </div>

      <div class="field">
        <label for="w-status">${escapeHtml(t('workStatus'))}</label>
        <select id="w-status" class="select">
          ${statuses
            .map(
              (s) =>
                `<option value="${s}" ${(existing?.status || 'in_progress') === s ? 'selected' : ''}>${escapeHtml(
                  t(`status_${s}`)
                )}</option>`
            )
            .join('')}
        </select>
      </div>

      <div class="field">
        <label for="w-year">${escapeHtml(t('workYear'))}</label>
        <input id="w-year" class="input" type="text" maxlength="16" value="${escapeHtml(existing?.year || '')}" placeholder="2026" />
      </div>
    </div>

    <div class="field">
      <label for="w-creator">${escapeHtml(t('workCreator'))}</label>
      <input id="w-creator" class="input" type="text" maxlength="100" value="${escapeHtml(existing?.creator || '')}" />
    </div>

    <div class="field">
      <label>${escapeHtml(t('workManualRatingLabel'))}</label>
      <div data-manual-rating-slot></div>
      <span class="field-hint">${escapeHtml(t('workManualRatingHint'))}</span>
    </div>

    <div class="field">
      <label for="w-desc">${escapeHtml(t('workDescription'))}</label>
      <textarea id="w-desc" class="textarea" rows="3">${escapeHtml(existing?.description || '')}</textarea>
    </div>

    <div class="field">
      <label>${escapeHtml(t('workLocalCover'))}</label>
      <div class="image-upload-row">
        <div class="image-upload-thumb" data-cover-preview>${icons.image(20)}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <label class="btn btn-sm" style="cursor:pointer;">
            ${icons.upload(14)} ${escapeHtml(t('chooseImage'))}
            <input type="file" accept="image/*" style="display:none;" data-cover-input />
          </label>
          <button type="button" class="btn btn-ghost btn-sm" data-cover-remove>${escapeHtml(t('removeImage'))}</button>
        </div>
      </div>
    </div>

    <div class="field">
      <label for="w-share-url">${escapeHtml(t('workShareCoverUrl'))}</label>
      <input id="w-share-url" class="input" type="url" value="${escapeHtml(existing?.shareCoverUrl || '')}" placeholder="https://..." />
      <span class="field-hint">${escapeHtml(t('workShareCoverHint'))}</span>
    </div>
  `;

  const ratingPicker = createStarPicker({
    initial: existing?.manualRating ?? null,
    allowNull: true,
  });
  modal.body.querySelector('[data-manual-rating-slot]')?.appendChild(ratingPicker.element);

  const preview = modal.body.querySelector('[data-cover-preview]') as HTMLElement;
  const fileInput = modal.body.querySelector('[data-cover-input]') as HTMLInputElement;

  if (existing?.localCoverId) {
    resolveImageUrl(existing.localCoverId).then((url) => {
      if (url && !pendingCoverFile && !removeCover) {
        preview.innerHTML = `<img src="${url}" alt="" />`;
      }
    });
  }

  fileInput.addEventListener('change', () => {
    const f = fileInput.files?.[0];
    if (!f) return;
    pendingCoverFile = f;
    removeCover = false;
    preview.innerHTML = `<img src="${URL.createObjectURL(f)}" alt="" />`;
  });

  modal.body.querySelector('[data-cover-remove]')?.addEventListener('click', () => {
    pendingCoverFile = null;
    removeCover = true;
    preview.innerHTML = icons.image(20);
  });

  const titleInput = modal.body.querySelector('#w-title') as HTMLInputElement;
  setTimeout(() => titleInput.focus(), 20);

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
    const title = titleInput.value.trim();
    if (!title) {
      titleInput.focus();
      return;
    }

    const workId = existing ? existing.id : uid('wrk');
    const now = new Date().toISOString();
    let localCoverId = existing?.localCoverId ?? null;

    if (removeCover && localCoverId) {
      await deleteImage(localCoverId);
      localCoverId = null;
    }
    if (pendingCoverFile) {
      if (localCoverId) await deleteImage(localCoverId);
      const opt = await optimizeImageFile(pendingCoverFile, 900, 0.82);
      const imgId = uid('img');
      await saveImage({
        id: imgId,
        kind: 'work_cover',
        ownerId: workId,
        mimeType: opt.mimeType,
        blob: opt.blob,
        bytes: opt.bytes,
        width: opt.width,
        height: opt.height,
        createdAt: now,
      });
      localCoverId = imgId;
    }

    const work: Work = {
      id: workId,
      uuid: existing?.uuid || generateUuid(),
      title,
      categoryId: (modal.body.querySelector('#w-cat') as HTMLSelectElement).value,
      folderId: (modal.body.querySelector('#w-folder') as HTMLSelectElement).value || null,
      status: (modal.body.querySelector('#w-status') as HTMLSelectElement).value as WorkStatus,
      year: (modal.body.querySelector('#w-year') as HTMLInputElement).value.trim(),
      creator: (modal.body.querySelector('#w-creator') as HTMLInputElement).value.trim(),
      description: (modal.body.querySelector('#w-desc') as HTMLTextAreaElement).value.trim(),
      localCoverId,
      shareCoverUrl: (modal.body.querySelector('#w-share-url') as HTMLInputElement).value.trim(),
      manualRating: ratingPicker.getValue(),
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
    };

    await saveWork(work, state.settings.language);
    modal.close();
    if (!existing) {
      state.activeWorkId = workId;
    }
    await loadAllState();
  });

  modal.footer.append(cancelBtn, saveBtn);
}
