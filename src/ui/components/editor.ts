import type { Language, SpellcheckMode } from '../../types.js';
import {
  bindSpoilerInteractions,
  computeWritingStats,
  escapeHtml,
  renderMarkdown,
} from '../../core/markdown.js';
import {
  addWordToUserDictionary,
  checkSpelling,
  type Misspelling,
} from '../../core/spellcheck.js';
import { t } from '../../i18n/index.js';
import { icons } from '../icons.js';
import { showToast } from '../dom.js';

export interface RichEditorController {
  element: HTMLElement;
  getValue: () => string;
  setLanguage: (lang: Language) => void;
  setSpellcheckMode: (mode: SpellcheckMode) => void;
  focus: () => void;
}

export function createRichEditor(options: {
  initialValue: string;
  lang: Language;
  spellcheckMode: SpellcheckMode;
  disableExternalLinks: boolean;
  onChange?: (val: string) => void;
}): RichEditorController {
  let currentLang: Language = options.lang;
  let spellMode: SpellcheckMode = options.spellcheckMode;
  let previewMode = false;
  let misspellings: Misspelling[] = [];
  let selectedMisspelling: Misspelling | null = null;
  let checking = false;

  const shell = document.createElement('div');
  shell.className = 'editor-shell';

  const toolbar = document.createElement('div');
  toolbar.className = 'editor-toolbar';

  const toolsLeft = document.createElement('div');
  toolsLeft.className = 'editor-tools-group';

  const toolsRight = document.createElement('div');
  toolsRight.className = 'editor-tools-group';

  const textarea = document.createElement('textarea');
  textarea.className = 'editor-textarea';
  textarea.value = options.initialValue;
  textarea.placeholder = t('reviewBodyPlaceholder');
  textarea.spellcheck = spellMode === 'native';
  textarea.lang = currentLang === 'pt' ? 'pt-BR' : 'en';

  const previewEl = document.createElement('div');
  previewEl.className = 'editor-preview md-content';
  previewEl.style.display = 'none';

  const spellPanel = document.createElement('div');
  spellPanel.className = 'spellcheck-panel';
  spellPanel.style.display = 'none';

  const statusBar = document.createElement('div');
  statusBar.className = 'editor-statusbar';

  function wrapSelection(prefix: string, suffix: string, fallbackText: string): void {
    if (previewMode) switchMode(false);
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const val = textarea.value;
    const selected = val.slice(start, end) || fallbackText;
    const next = val.slice(0, start) + prefix + selected + suffix + val.slice(end);
    textarea.value = next;
    textarea.focus();
    textarea.setSelectionRange(start + prefix.length, start + prefix.length + selected.length);
    handleTextChange();
  }

  function prefixLine(prefix: string): void {
    if (previewMode) switchMode(false);
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const val = textarea.value;
    const lineStart = val.lastIndexOf('\n', start - 1) + 1;
    const chunk = val.slice(lineStart, end);
    const updated = chunk
      .split('\n')
      .map((l) => `${prefix}${l}`)
      .join('\n');
    textarea.value = val.slice(0, lineStart) + updated + val.slice(end);
    textarea.focus();
    handleTextChange();
  }

  function insertLink(): void {
    if (previewMode) switchMode(false);
    const start = textarea.selectionStart;
    const end = textarea.selectionEnd;
    const selected = textarea.value.slice(start, end);
    const url = window.prompt(t('promptLinkUrl'), 'https://');
    if (!url || !url.trim()) return;
    const label = selected || window.prompt(t('promptLinkText'), 'link') || url.trim();
    const md = `[${label}](${url.trim()})`;
    textarea.value = textarea.value.slice(0, start) + md + textarea.value.slice(end);
    textarea.focus();
    handleTextChange();
  }

  const formatButtons: Array<{
    label: string;
    title: string;
    action: () => void;
    sepAfter?: boolean;
  }> = [
    { label: 'B', title: t('editorBold'), action: () => wrapSelection('**', '**', 'texto') },
    { label: 'I', title: t('editorItalic'), action: () => wrapSelection('*', '*', 'texto') },
    { label: 'S', title: t('editorStrike'), action: () => wrapSelection('~~', '~~', 'texto') },
    { label: 'H', title: t('editorHeading'), action: () => prefixLine('## '), sepAfter: true },
    { label: '“ ”', title: t('editorQuote'), action: () => prefixLine('> ') },
    { label: '•', title: t('editorListUl'), action: () => prefixLine('- ') },
    { label: '1.', title: t('editorListOl'), action: () => prefixLine('1. '), sepAfter: true },
    { label: '</>', title: t('editorCode'), action: () => wrapSelection('`', '`', 'code') },
    { label: '—', title: t('editorHr'), action: () => wrapSelection('\n---\n', '', '') },
    { label: icons.link(13), title: t('editorLink'), action: insertLink },
    {
      label: `${icons.eyeOff(13)} Spoiler`,
      title: t('editorSpoiler'),
      action: () => wrapSelection('>!', '!<', 'spoiler'),
    },
  ];

  for (const b of formatButtons) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'editor-tool-btn';
    btn.title = b.title;
    btn.innerHTML = b.label;
    btn.addEventListener('click', b.action);
    toolsLeft.appendChild(btn);
    if (b.sepAfter) {
      const sep = document.createElement('span');
      sep.className = 'editor-tool-sep';
      toolsLeft.appendChild(sep);
    }
  }

  const writeTab = document.createElement('button');
  writeTab.type = 'button';
  writeTab.className = 'editor-tool-btn is-active';
  writeTab.textContent = t('editorWrite');
  writeTab.addEventListener('click', () => switchMode(false));

  const previewTab = document.createElement('button');
  previewTab.type = 'button';
  previewTab.className = 'editor-tool-btn';
  previewTab.textContent = t('editorPreview');
  previewTab.addEventListener('click', () => switchMode(true));

  const checkSpellBtn = document.createElement('button');
  checkSpellBtn.type = 'button';
  checkSpellBtn.className = 'editor-tool-btn';
  checkSpellBtn.innerHTML = `${icons.spellcheck(13)} ${escapeHtml(t('editorCheckSpelling'))}`;
  checkSpellBtn.addEventListener('click', () => runCustomSpellcheck());

  toolsRight.append(checkSpellBtn, writeTab, previewTab);
  toolbar.append(toolsLeft, toolsRight);

  function switchMode(isPreview: boolean): void {
    previewMode = isPreview;
    writeTab.classList.toggle('is-active', !isPreview);
    previewTab.classList.toggle('is-active', isPreview);
    textarea.style.display = isPreview ? 'none' : 'block';
    previewEl.style.display = isPreview ? 'block' : 'none';
    if (isPreview) {
      previewEl.innerHTML = renderMarkdown(textarea.value, {
        disableExternalLinks: options.disableExternalLinks,
        externalLinksBlockedLabel: t('linkDisabledLabel'),
        spoilerLabel: t('spoilerRevealHint'),
      });
      bindSpoilerInteractions(previewEl);
    }
  }

  function updateStatusBar(): void {
    const stats = computeWritingStats(textarea.value);
    const modeLabel =
      spellMode === 'custom'
        ? t('editorSpellCustomBadge')
        : t('editorSpellNativeBadge');
    statusBar.innerHTML = `
      <div class="editor-stats">
        <span>${escapeHtml(t('editorWords', { n: stats.words }))}</span>
        <span>${escapeHtml(t('editorChars', { n: stats.characters }))}</span>
        <span>${escapeHtml(t('editorReadTime', { n: stats.readingMinutes }))}</span>
      </div>
      <div>
        <span class="badge">${escapeHtml(modeLabel)} · ${currentLang.toUpperCase()}</span>
      </div>
    `;
    checkSpellBtn.style.display = spellMode === 'custom' ? 'inline-flex' : 'none';
  }

  async function runCustomSpellcheck(): Promise<void> {
    if (checking) return;
    checking = true;
    selectedMisspelling = null;
    spellPanel.style.display = 'block';
    spellPanel.innerHTML = `<div class="spellcheck-head"><span>${escapeHtml(t('editorChecking'))}</span></div>`;
    try {
      misspellings = await checkSpelling(textarea.value, currentLang);
      renderSpellPanel();
    } catch (err) {
      spellPanel.innerHTML = `<div class="spellcheck-head"><span style="color:var(--danger);">${escapeHtml(String(err))}</span></div>`;
    } finally {
      checking = false;
    }
  }

  function renderSpellPanel(): void {
    if (spellMode !== 'custom') {
      spellPanel.style.display = 'none';
      return;
    }
    spellPanel.style.display = 'block';
    if (misspellings.length === 0) {
      spellPanel.innerHTML = `
        <div class="spellcheck-head">
          <span style="color:var(--success);">${escapeHtml(t('editorSpellClean'))}</span>
          <button type="button" class="btn btn-ghost btn-sm" data-close-spell>${escapeHtml(t('close'))}</button>
        </div>
      `;
      spellPanel.querySelector('[data-close-spell]')?.addEventListener('click', () => {
        spellPanel.style.display = 'none';
      });
      return;
    }

    // Deduplicate chips by normalized word while keeping first occurrence for quick replacement
    const unique: Misspelling[] = [];
    const seen = new Set<string>();
    for (const m of misspellings) {
      if (!seen.has(m.normalized)) {
        seen.add(m.normalized);
        unique.push(m);
      }
    }

    spellPanel.innerHTML = `
      <div class="spellcheck-head">
        <span>${escapeHtml(t('editorSpellFound', { n: unique.length }))}</span>
        <button type="button" class="btn btn-ghost btn-sm" data-close-spell>${escapeHtml(t('close'))}</button>
      </div>
      <div class="spellcheck-chips"></div>
      <div class="spell-popover-slot"></div>
    `;
    spellPanel.querySelector('[data-close-spell]')?.addEventListener('click', () => {
      spellPanel.style.display = 'none';
    });

    const chipsBox = spellPanel.querySelector('.spellcheck-chips') as HTMLElement;
    const popSlot = spellPanel.querySelector('.spell-popover-slot') as HTMLElement;

    for (const item of unique) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'spell-chip';
      chip.innerHTML = `<span class="spell-chip-word">${escapeHtml(item.word)}</span>`;
      chip.addEventListener('click', () => {
        selectedMisspelling = item;
        renderSpellPopover(popSlot);
      });
      chipsBox.appendChild(chip);
    }

    if (selectedMisspelling) {
      renderSpellPopover(popSlot);
    }
  }

  function renderSpellPopover(slot: HTMLElement): void {
    const item = selectedMisspelling;
    if (!item) {
      slot.innerHTML = '';
      return;
    }

    const pop = document.createElement('div');
    pop.className = 'spell-popover';
    pop.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;">
        <strong>“${escapeHtml(item.word)}”</strong>
        <button type="button" class="btn btn-sm" data-add-dict>
          ${icons.plus(13)} ${escapeHtml(t('editorAddDict'))}
        </button>
      </div>
      <div class="spell-suggestions"></div>
    `;

    const sugBox = pop.querySelector('.spell-suggestions') as HTMLElement;
    if (item.suggestions.length === 0) {
      sugBox.innerHTML = `<span class="muted" style="font-size:12px;">${escapeHtml(t('editorNoSuggestions'))}</span>`;
    } else {
      for (const s of item.suggestions) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-sm';
        btn.textContent = s;
        btn.addEventListener('click', () => {
          // Replace exact occurrence while preserving capitalization
          const replacement =
            item.word[0] === item.word[0].toUpperCase()
              ? s[0].toUpperCase() + s.slice(1)
              : s;
          const escaped = item.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          textarea.value = textarea.value.replace(new RegExp(`\\b${escaped}\\b`, 'g'), replacement);
          handleTextChange();
          selectedMisspelling = null;
          runCustomSpellcheck();
        });
        sugBox.appendChild(btn);
      }
    }

    pop.querySelector('[data-add-dict]')?.addEventListener('click', async () => {
      await addWordToUserDictionary(item.normalized);
      showToast(`"${item.normalized}" — ${t('editorAddDict')}`);
      selectedMisspelling = null;
      runCustomSpellcheck();
    });

    slot.innerHTML = '';
    slot.appendChild(pop);
  }

  function handleTextChange(): void {
    updateStatusBar();
    options.onChange?.(textarea.value);
  }

  textarea.addEventListener('input', handleTextChange);

  shell.append(toolbar, textarea, previewEl, spellPanel, statusBar);
  updateStatusBar();

  return {
    element: shell,
    getValue: () => textarea.value,
    setLanguage: (lang) => {
      currentLang = lang;
      textarea.lang = lang === 'pt' ? 'pt-BR' : 'en';
      updateStatusBar();
    },
    setSpellcheckMode: (mode) => {
      spellMode = mode;
      textarea.spellcheck = mode === 'native';
      if (mode === 'native') spellPanel.style.display = 'none';
      updateStatusBar();
    },
    focus: () => textarea.focus(),
  };
}
