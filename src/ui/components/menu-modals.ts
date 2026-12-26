import type { BackupData, Category } from '../../types.js';
import { algLabel } from '../../core/compression.js';
import {
  addCustomDictionaryWord,
  BUILTIN_CATEGORIES,
  cleanOrphanImages,
  clearAllData,
  deleteCustomCategory,
  deleteImage,
  exportBackup,
  getCustomDictionary,
  getStorageAnalytics,
  importBackup,
  removeCustomDictionaryWord,
  reoptimizeAllCompression,
  saveCustomCategory,
  saveImage,
  saveProfile,
  saveSettings,
  uid,
} from '../../core/db.js';
import { optimizeImageFile } from '../../core/image.js';
import { refreshCustomDictionary } from '../../core/spellcheck.js';
import {
  categoryName,
  formatBytes,
  formatDateTime,
  t,
} from '../../i18n/index.js';
import { loadAllState, resolveImageUrl, state } from '../../state.js';
import {
  confirmDialog,
  escapeHtml,
  openModal,
  showToast,
  triggerDownload,
} from '../dom.js';
import { icons } from '../icons.js';

// 1. Local Profile Modal
export function openProfileModal(): void {
  const modal = openModal({ title: t('profileTitle'), size: 'md' });
  let pendingAvatarFile: File | null = null;
  let removeLocalAvatar = false;

  modal.body.innerHTML = `
    <div class="field">
      <label for="prof-name">${escapeHtml(t('profileName'))}</label>
      <input id="prof-name" class="input" type="text" maxlength="64" value="${escapeHtml(state.profile.displayName)}" placeholder="${escapeHtml(t('profileNamePlaceholder'))}" />
    </div>
    <div class="field">
      <label for="prof-bio">${escapeHtml(t('profileBio'))}</label>
      <textarea id="prof-bio" class="textarea" rows="3" maxlength="280">${escapeHtml(state.profile.bio)}</textarea>
    </div>
    <div class="field">
      <label>${escapeHtml(t('profileLocalAvatar'))}</label>
      <div class="image-upload-row">
        <div class="image-upload-thumb is-round" data-avatar-preview>${icons.user(22)}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <label class="btn btn-sm" style="cursor:pointer;">
            ${icons.upload(14)} ${escapeHtml(t('chooseImage'))}
            <input type="file" accept="image/*" style="display:none;" data-avatar-input />
          </label>
          <button type="button" class="btn btn-ghost btn-sm" data-avatar-remove>${escapeHtml(t('removeImage'))}</button>
        </div>
      </div>
    </div>
    <div class="field">
      <label for="prof-share-url">${escapeHtml(t('profileShareAvatarUrl'))}</label>
      <input id="prof-share-url" class="input" type="url" value="${escapeHtml(state.profile.shareAvatarUrl)}" placeholder="https://..." />
      <div class="share-security-note">${escapeHtml(t('profileShareNotice'))}</div>
    </div>
  `;

  const preview = modal.body.querySelector('[data-avatar-preview]') as HTMLElement;
  const fileInput = modal.body.querySelector('[data-avatar-input]') as HTMLInputElement;

  if (state.profile.localAvatarId) {
    resolveImageUrl(state.profile.localAvatarId).then((url) => {
      if (url && !pendingAvatarFile && !removeLocalAvatar) {
        preview.innerHTML = `<img src="${url}" alt="" />`;
      }
    });
  }

  fileInput.addEventListener('change', () => {
    const f = fileInput.files?.[0];
    if (!f) return;
    pendingAvatarFile = f;
    removeLocalAvatar = false;
    const url = URL.createObjectURL(f);
    preview.innerHTML = `<img src="${url}" alt="" />`;
  });

  modal.body.querySelector('[data-avatar-remove]')?.addEventListener('click', () => {
    pendingAvatarFile = null;
    removeLocalAvatar = true;
    preview.innerHTML = icons.user(22);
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
    const name = (modal.body.querySelector('#prof-name') as HTMLInputElement).value.trim();
    const bio = (modal.body.querySelector('#prof-bio') as HTMLTextAreaElement).value.trim();
    const shareAvatarUrl = (modal.body.querySelector('#prof-share-url') as HTMLInputElement).value.trim();

    let localAvatarId = state.profile.localAvatarId;
    if (removeLocalAvatar && localAvatarId) {
      await deleteImage(localAvatarId);
      localAvatarId = null;
    }
    if (pendingAvatarFile) {
      if (localAvatarId) await deleteImage(localAvatarId);
      const opt = await optimizeImageFile(pendingAvatarFile, 400, 0.85);
      const newId = uid('img');
      await saveImage({
        id: newId,
        kind: 'avatar',
        ownerId: 'profile',
        mimeType: opt.mimeType,
        blob: opt.blob,
        bytes: opt.bytes,
        width: opt.width,
        height: opt.height,
        createdAt: new Date().toISOString(),
      });
      localAvatarId = newId;
    }

    await saveProfile({
      displayName: name,
      bio,
      localAvatarId,
      shareAvatarUrl,
    });
    modal.close();
    showToast(t('profileSaved'));
    await loadAllState();
  });

  modal.footer.append(cancelBtn, saveBtn);
}

// 2. Spellcheck & Custom Dictionary Modal
export function openSpellcheckModal(): void {
  const modal = openModal({ title: t('spellModalTitle'), size: 'md' });

  async function render(): Promise<void> {
    const words = await getCustomDictionary();
    const isCustom = state.settings.spellcheckMode === 'custom';

    modal.body.innerHTML = `
      <div class="toggle-row">
        <div>
          <div class="toggle-title">${escapeHtml(t('spellModeCustomTitle'))}</div>
          <div class="toggle-desc">${escapeHtml(t('spellModeCustomDesc'))}</div>
        </div>
        <label class="switch">
          <input type="checkbox" data-spell-toggle ${isCustom ? 'checked' : ''} />
          <span class="switch-slider"></span>
        </label>
      </div>

      <div class="field" style="margin-top:16px;">
        <label>${escapeHtml(t('spellDictWordsCount', { n: words.length }))}</label>
        <div style="display:flex;gap:8px;">
          <input class="input" type="text" data-dict-input placeholder="${escapeHtml(t('spellDictAddPlaceholder'))}" />
          <button type="button" class="btn btn-primary" data-dict-add>${icons.plus(14)} ${escapeHtml(t('add'))}</button>
        </div>
      </div>

      <div data-dict-list style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;"></div>
    `;

    const toggle = modal.body.querySelector('[data-spell-toggle]') as HTMLInputElement;
    toggle.addEventListener('change', async () => {
      state.settings = {
        ...state.settings,
        spellcheckMode: toggle.checked ? 'custom' : 'native',
        updatedAt: new Date().toISOString(),
      };
      await saveSettings(state.settings);
      await loadAllState();
    });

    const input = modal.body.querySelector('[data-dict-input]') as HTMLInputElement;
    const addWord = async () => {
      const w = input.value.trim();
      if (!w) return;
      await addCustomDictionaryWord(w);
      await refreshCustomDictionary();
      input.value = '';
      await render();
    };
    modal.body.querySelector('[data-dict-add]')?.addEventListener('click', addWord);
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') addWord();
    });

    const listBox = modal.body.querySelector('[data-dict-list]') as HTMLElement;
    if (words.length === 0) {
      listBox.innerHTML = `<span class="muted" style="font-size:13px;">${escapeHtml(t('spellDictEmpty'))}</span>`;
    } else {
      for (const word of words) {
        const chip = document.createElement('span');
        chip.className = 'badge';
        chip.style.padding = '4px 10px';
        chip.innerHTML = `<span>${escapeHtml(word)}</span>`;
        const del = document.createElement('button');
        del.type = 'button';
        del.style.cssText = 'border:none;background:none;padding:0 0 0 4px;display:inline-flex;color:var(--ink-muted);';
        del.innerHTML = icons.x(12);
        del.addEventListener('click', async () => {
          await removeCustomDictionaryWord(word);
          await refreshCustomDictionary();
          await render();
        });
        chip.appendChild(del);
        listBox.appendChild(chip);
      }
    }
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn';
  closeBtn.textContent = t('close');
  closeBtn.addEventListener('click', modal.close);
  modal.footer.appendChild(closeBtn);

  render();
}

// 3. Privacy & Global External Links Security Modal
export function openSecurityModal(): void {
  const modal = openModal({ title: t('securityModalTitle'), size: 'md' });

  modal.body.innerHTML = `
    <div class="toggle-row">
      <div>
        <div class="toggle-title">${escapeHtml(t('securityDisableLinksTitle'))}</div>
        <div class="toggle-desc">${escapeHtml(t('securityDisableLinksDesc'))}</div>
      </div>
      <label class="switch">
        <input type="checkbox" data-global-disable ${state.settings.disableExternalLinksGlobally ? 'checked' : ''} />
        <span class="switch-slider"></span>
      </label>
    </div>
  `;

  const toggle = modal.body.querySelector('[data-global-disable]') as HTMLInputElement;
  toggle.addEventListener('change', async () => {
    state.settings = {
      ...state.settings,
      disableExternalLinksGlobally: toggle.checked,
      externalLinksUserOverride: true,
      updatedAt: new Date().toISOString(),
    };
    await saveSettings(state.settings);
    showToast(t('securitySaved'));
    await loadAllState();
  });

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn';
  closeBtn.textContent = t('close');
  closeBtn.addEventListener('click', modal.close);
  modal.footer.appendChild(closeBtn);
}

// 4. Device Storage & DB Compression Analytics Modal
export function openStorageModal(): void {
  const modal = openModal({ title: t('storageModalTitle'), size: 'lg' });

  async function render(): Promise<void> {
    modal.body.innerHTML = '<p class="muted">...</p>';
    const a = await getStorageAnalytics();
    const totalMediaBytes = a.workCoversBytes + a.chapterCoversBytes + a.avatarBytes;
    const quotaPct =
      a.quotaBytes && a.usageBytes
        ? Math.min(100, Math.round((a.usageBytes / a.quotaBytes) * 1000) / 10)
        : 0;

    modal.body.innerHTML = `
      <div class="stat-cards-grid">
        <div class="stat-card">
          <div class="stat-card-label">${escapeHtml(t('allWorks'))}</div>
          <div class="stat-card-value">${a.worksCount}</div>
          <div class="stat-card-sub">${a.seasonsCount} / ${a.chaptersCount}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-label">Reviews</div>
          <div class="stat-card-value">${a.reviewsCount}</div>
          <div class="stat-card-sub">PT: ${a.reviewsByLang.pt} · EN: ${a.reviewsByLang.en}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-label">${escapeHtml(t('storageSavedPercent'))}</div>
          <div class="stat-card-value" style="color:var(--success);">${a.savingsPercent}%</div>
          <div class="stat-card-sub">${formatBytes(a.rawTextBytes)} → ${formatBytes(a.compressedTextBytes)}</div>
        </div>
        <div class="stat-card">
          <div class="stat-card-label">${escapeHtml(t('storageMediaTitle'))}</div>
          <div class="stat-card-value">${formatBytes(totalMediaBytes)}</div>
          <div class="stat-card-sub">${a.workCoversCount + a.chapterCoversCount} img(s)</div>
        </div>
      </div>

      ${
        a.quotaBytes
          ? `<div class="analytics-section">
              <h4>${escapeHtml(t('storageQuota'))}</h4>
              <div class="analytics-row">
                <span>${formatBytes(a.usageBytes ?? 0)} / ${formatBytes(a.quotaBytes)}</span>
                <span class="mono">${quotaPct}%</span>
              </div>
              <div class="meter-bar">
                <div class="meter-fill ${quotaPct > 80 ? 'is-danger' : quotaPct > 55 ? 'is-warn' : ''}" style="width:${Math.max(2, quotaPct)}%"></div>
              </div>
            </div>`
          : ''
      }

      <div class="analytics-section">
        <h4>${escapeHtml(t('storageCompressionTitle'))}</h4>
        <div class="analytics-row">
          <span>${escapeHtml(t('storageRawSize'))}</span>
          <strong class="mono">${formatBytes(a.rawTextBytes)}</strong>
        </div>
        <div class="analytics-row">
          <span>${escapeHtml(t('storageCompressedSize'))}</span>
          <strong class="mono">${formatBytes(a.compressedTextBytes)}</strong>
        </div>
        ${[3, 2, 1, 0]
          .filter((alg) => (a.algBreakdown[alg] || 0) > 0)
          .map(
            (alg) => `<div class="analytics-row">
              <span class="muted">${escapeHtml(algLabel(alg, state.settings.language))}</span>
              <span class="mono">${a.algBreakdown[alg]}</span>
            </div>`
          )
          .join('')}
        <div style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-sm" data-reopt>${escapeHtml(t('storageReoptimize'))}</button>
          ${
            a.orphanImagesCount > 0
              ? `<button type="button" class="btn btn-sm" data-clean-orphans>${escapeHtml(
                  t('storageCleanOrphans', { n: a.orphanImagesCount })
                )}</button>`
              : ''
          }
        </div>
      </div>

      <div class="analytics-section">
        <h4>${escapeHtml(t('storageMediaTitle'))}</h4>
        <div class="analytics-row">
          <span>${escapeHtml(t('storageWorkCovers'))} (${a.workCoversCount})</span>
          <span class="mono">${formatBytes(a.workCoversBytes)}</span>
        </div>
        <div class="analytics-row">
          <span>${escapeHtml(t('storageChapterCovers'))} (${a.chapterCoversCount})</span>
          <span class="mono">${formatBytes(a.chapterCoversBytes)}</span>
        </div>
        <div class="analytics-row">
          <span>${escapeHtml(t('storageAvatar'))}</span>
          <span class="mono">${formatBytes(a.avatarBytes)}</span>
        </div>
        <div class="analytics-row">
          <span>${escapeHtml(t('storageOrphans'))}</span>
          <span class="mono">${a.orphanImagesCount}</span>
        </div>
      </div>

      <div class="analytics-section">
        <h4>${escapeHtml(t('storageTransitionsTitle'))}</h4>
        ${
          a.languageTransitions.length === 0
            ? `<p class="muted" style="margin:0;font-size:12.5px;">${escapeHtml(t('storageNoTransitions'))}</p>`
            : a.languageTransitions
                .slice(0, 10)
                .map(
                  (tr) => `<div class="analytics-row">
                    <span><strong>${tr.from.toUpperCase()} → ${tr.to.toUpperCase()}</strong> · ${tr.reviewsCount} reviews</span>
                    <span class="muted mono" style="font-size:11.5px;">${escapeHtml(formatDateTime(tr.timestamp))}</span>
                  </div>`
                )
                .join('')
        }
      </div>

      <div style="margin-top:18px;padding-top:14px;border-top:1px solid var(--border);display:flex;justify-content:flex-end;">
        <button type="button" class="btn btn-danger btn-sm" data-clear-all>${icons.trash(13)} ${escapeHtml(t('storageDangerClear'))}</button>
      </div>
    `;

    modal.body.querySelector('[data-reopt]')?.addEventListener('click', async () => {
      const res = await reoptimizeAllCompression(state.settings.language, false);
      showToast(t('storageReoptimizedToast', { n: res.processed }));
      await loadAllState();
      await render();
    });

    modal.body.querySelector('[data-clean-orphans]')?.addEventListener('click', async () => {
      const removed = await cleanOrphanImages();
      showToast(t('storageOrphansCleaned', { n: removed }));
      await render();
    });

    modal.body.querySelector('[data-clear-all]')?.addEventListener('click', async () => {
      const ok = await confirmDialog(
        t('storageDangerClear'),
        t('storageConfirmClear'),
        t('delete')
      );
      if (!ok) return;
      await clearAllData();
      modal.close();
      await loadAllState();
    });
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn';
  closeBtn.textContent = t('close');
  closeBtn.addEventListener('click', modal.close);
  modal.footer.appendChild(closeBtn);

  render();
}

// 5. Backup Export (Full + Light) & Import Modal
export function openBackupModal(): void {
  const modal = openModal({ title: t('backupModalTitle'), size: 'md' });

  modal.body.innerHTML = `
    <div class="analytics-section">
      <h4>Export</h4>
      <div style="display:flex;flex-direction:column;gap:10px;">
        <button type="button" class="btn btn-primary" data-exp-full>
          ${icons.download(15)} ${escapeHtml(t('backupExportFull'))}
        </button>
        <button type="button" class="btn" data-exp-light>
          ${icons.download(15)} ${escapeHtml(t('backupExportLight'))}
        </button>
      </div>
    </div>

    <div class="analytics-section">
      <h4>${escapeHtml(t('backupImportTitle'))}</h4>
      <div class="field" style="margin-bottom:10px;">
        <select class="select" data-imp-mode>
          <option value="merge">${escapeHtml(t('backupImportMerge'))}</option>
          <option value="replace">${escapeHtml(t('backupImportReplace'))}</option>
        </select>
      </div>
      <label class="btn" style="cursor:pointer;">
        ${icons.upload(15)} ${escapeHtml(t('backupImportTitle'))}
        <input type="file" accept="application/json,.json" style="display:none;" data-imp-file />
      </label>
    </div>
  `;

  const doExport = async (includeImages: boolean) => {
    const data = await exportBackup(includeImages);
    const json = JSON.stringify(data, null, 2);
    const stamp = new Date().toISOString().slice(0, 10);
    const suffix = includeImages ? 'full' : 'light';
    triggerDownload(
      new Blob([json], { type: 'application/json' }),
      `qticize-backup-${suffix}-${stamp}.json`
    );
    showToast(t('backupSuccessExport'));
  };

  modal.body.querySelector('[data-exp-full]')?.addEventListener('click', () => doExport(true));
  modal.body.querySelector('[data-exp-light]')?.addEventListener('click', () => doExport(false));

  const fileInput = modal.body.querySelector('[data-imp-file]') as HTMLInputElement;
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    if (!file) return;
    const mode = (modal.body.querySelector('[data-imp-mode]') as HTMLSelectElement)
      .value as 'merge' | 'replace';
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupData;
      await importBackup(parsed, mode);
      showToast(t('backupSuccessImport'));
      modal.close();
      await loadAllState();
    } catch {
      showToast(t('backupErrorImport'));
    }
  });

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn';
  closeBtn.textContent = t('close');
  closeBtn.addEventListener('click', modal.close);
  modal.footer.appendChild(closeBtn);
}

// 6. Custom Categories Modal
export function openCategoriesModal(): void {
  const modal = openModal({ title: t('categoriesModalTitle'), size: 'md' });

  function render(): void {
    const customCats = state.categories.filter((c) => c.isCustom);
    modal.body.innerHTML = `
      <form data-cat-form class="analytics-section">
        <div class="form-grid-2">
          <div class="field">
            <label>${escapeHtml(t('catNamePt'))}</label>
            <input class="input" name="namePt" required maxlength="40" placeholder="Ex.: Teatro, Podcast..." />
          </div>
          <div class="field">
            <label>${escapeHtml(t('catNameEn'))}</label>
            <input class="input" name="nameEn" required maxlength="40" placeholder="e.g., Theater, Podcast..." />
          </div>
          <div class="field">
            <label>${escapeHtml(t('catGroupPt'))}</label>
            <input class="input" name="groupLabelPt" value="Temporadas" maxlength="32" />
          </div>
          <div class="field">
            <label>${escapeHtml(t('catGroupEn'))}</label>
            <input class="input" name="groupLabelEn" value="Seasons" maxlength="32" />
          </div>
          <div class="field">
            <label>${escapeHtml(t('catItemPt'))}</label>
            <input class="input" name="itemLabelPt" value="Capítulos" maxlength="32" />
          </div>
          <div class="field">
            <label>${escapeHtml(t('catItemEn'))}</label>
            <input class="input" name="itemLabelEn" value="Chapters" maxlength="32" />
          </div>
        </div>
        <div class="field">
          <label>${escapeHtml(t('catAspect'))}</label>
          <select class="select" name="aspectRatio">
            <option value="poster">${escapeHtml(t('aspectPoster'))}</option>
            <option value="square">${escapeHtml(t('aspectSquare'))}</option>
          </select>
        </div>
        <button type="submit" class="btn btn-primary btn-sm">${icons.plus(14)} ${escapeHtml(t('add'))}</button>
      </form>

      <div class="analytics-section">
        <h4>${escapeHtml(t('categoriesModalTitle'))}</h4>
        <div data-custom-list></div>
      </div>

      <div class="analytics-section">
        <h4>${escapeHtml(t('catBuiltinList'))}</h4>
        <div style="display:flex;flex-wrap:wrap;gap:6px;">
          ${BUILTIN_CATEGORIES.map((c) => `<span class="badge">${escapeHtml(categoryName(c))}</span>`).join('')}
        </div>
      </div>
    `;

    const form = modal.body.querySelector('[data-cat-form]') as HTMLFormElement;
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const namePt = String(fd.get('namePt') || '').trim();
      const nameEn = String(fd.get('nameEn') || '').trim();
      if (!namePt || !nameEn) return;
      const cat: Category = {
        id: uid('cat'),
        namePt,
        nameEn,
        groupLabelPt: String(fd.get('groupLabelPt') || 'Grupos').trim(),
        groupLabelEn: String(fd.get('groupLabelEn') || 'Groups').trim(),
        itemLabelPt: String(fd.get('itemLabelPt') || 'Capítulos').trim(),
        itemLabelEn: String(fd.get('itemLabelEn') || 'Chapters').trim(),
        aspectRatio: (String(fd.get('aspectRatio')) === 'square' ? 'square' : 'poster'),
        isCustom: true,
      };
      await saveCustomCategory(cat);
      await loadAllState();
      render();
    });

    const listEl = modal.body.querySelector('[data-custom-list]') as HTMLElement;
    if (customCats.length === 0) {
      listEl.innerHTML = `<p class="muted" style="margin:0;font-size:12.5px;">${escapeHtml(t('catCustomEmpty'))}</p>`;
    } else {
      for (const c of customCats) {
        const row = document.createElement('div');
        row.className = 'analytics-row';
        row.innerHTML = `
          <div>
            <strong>${escapeHtml(c.namePt)} / ${escapeHtml(c.nameEn)}</strong>
            <div class="muted" style="font-size:11.5px;">${escapeHtml(c.groupLabelPt)} · ${escapeHtml(c.itemLabelPt)}</div>
          </div>
          <button type="button" class="btn btn-ghost btn-icon btn-sm" data-del-cat>${icons.trash(14)}</button>
        `;
        row.querySelector('[data-del-cat]')?.addEventListener('click', async () => {
          await deleteCustomCategory(c.id);
          await loadAllState();
          render();
        });
        listEl.appendChild(row);
      }
    }
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn';
  closeBtn.textContent = t('close');
  closeBtn.addEventListener('click', modal.close);
  modal.footer.appendChild(closeBtn);

  render();
}
