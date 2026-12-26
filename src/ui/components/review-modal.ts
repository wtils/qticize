import type { Chapter, Language, Review, Season, Work } from '../../types.js';
import { saveReview, uid } from '../../core/db.js';
import { t } from '../../i18n/index.js';
import { loadAllState, state } from '../../state.js';
import { escapeHtml, openModal } from '../dom.js';
import { createRichEditor } from './editor.js';
import { createStarPicker } from './star-picker.js';

export function openReviewModal(params: {
  work: Work;
  season?: Season | null;
  chapter?: Chapter | null;
  existing?: Review;
}): void {
  const { work, season = null, chapter = null, existing } = params;

  const contextStr = [work.title, season?.title, chapter?.title]
    .filter(Boolean)
    .join(' · ');

  const modal = openModal({
    title: existing ? t('reviewModalEdit') : t('reviewModalCreate'),
    size: 'lg',
  });

  const initialLang: Language = existing?.lang || state.settings.language;

  modal.body.innerHTML = `
    <div style="margin-bottom:14px;">
      <span class="badge badge-accent">${escapeHtml(contextStr)}</span>
    </div>

    <div class="form-grid-2">
      <div class="field">
        <label>${escapeHtml(t('reviewRating'))}</label>
        <div data-rev-rating-slot></div>
      </div>

      <div class="field">
        <label for="rev-lang">${escapeHtml(t('reviewLang'))}</label>
        <select id="rev-lang" class="select">
          <option value="pt" ${initialLang === 'pt' ? 'selected' : ''}>Português (PT-BR)</option>
          <option value="en" ${initialLang === 'en' ? 'selected' : ''}>English (EN)</option>
        </select>
      </div>
    </div>

    <div class="field">
      <label for="rev-title">${escapeHtml(t('reviewTitle'))}</label>
      <input id="rev-title" class="input" type="text" maxlength="140" value="${escapeHtml(existing?.title || '')}" placeholder="${escapeHtml(t('reviewTitlePlaceholder'))}" />
    </div>

    <div class="field">
      <label>${escapeHtml(t('reviewBody'))}</label>
      <div data-editor-slot></div>
    </div>
  `;

  const ratingPicker = createStarPicker({
    initial: existing?.rating ?? 4.0,
    allowNull: false,
  });
  modal.body.querySelector('[data-rev-rating-slot]')?.appendChild(ratingPicker.element);

  const editor = createRichEditor({
    initialValue: existing?.body || '',
    lang: initialLang,
    spellcheckMode: state.settings.spellcheckMode,
    disableExternalLinks: state.settings.disableExternalLinksGlobally,
  });
  modal.body.querySelector('[data-editor-slot]')?.appendChild(editor.element);

  const langSelect = modal.body.querySelector('#rev-lang') as HTMLSelectElement;
  langSelect.addEventListener('change', () => {
    editor.setLanguage(langSelect.value as Language);
  });

  setTimeout(() => editor.focus(), 30);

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
    const body = editor.getValue().trim();
    if (!body) {
      editor.focus();
      return;
    }

    const now = new Date().toISOString();
    const review: Review = {
      id: existing ? existing.id : uid('rev'),
      workId: work.id,
      seasonId: chapter ? chapter.seasonId : season?.id ?? null,
      chapterId: chapter ? chapter.id : null,
      title: (modal.body.querySelector('#rev-title') as HTMLInputElement).value.trim(),
      rating: ratingPicker.getValue() ?? 3.0,
      body,
      lang: langSelect.value as Language,
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
    };

    await saveReview(review);
    modal.close();
    await loadAllState();
  });

  modal.footer.append(cancelBtn, saveBtn);
}
