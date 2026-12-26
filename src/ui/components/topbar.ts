import { t } from '../../i18n/index.js';
import {
  notify,
  resolveImageUrl,
  state,
  switchLanguage,
  switchTheme,
} from '../../state.js';
import { escapeHtml, showToast } from '../dom.js';
import { icons } from '../icons.js';
import {
  openBackupModal,
  openCategoriesModal,
  openProfileModal,
  openSecurityModal,
  openSpellcheckModal,
  openStorageModal,
} from './menu-modals.js';
import { createSearchBar } from './search-bar.js';
import { openWorkModal } from './work-modal.js';

export function renderTopbar(): HTMLElement {
  const header = document.createElement('header');
  header.className = 'topbar';

  // Left: Mobile menu button + Brand
  const left = document.createElement('div');
  left.className = 'topbar-left';

  const mobileBtn = document.createElement('button');
  mobileBtn.type = 'button';
  mobileBtn.className = 'btn btn-ghost btn-icon mobile-menu-btn';
  mobileBtn.setAttribute('aria-label', 'Menu');
  mobileBtn.innerHTML = icons.menu(18);
  mobileBtn.addEventListener('click', () => {
    state.mobileSidebarOpen = !state.mobileSidebarOpen;
    notify();
  });

  const brandBtn = document.createElement('button');
  brandBtn.type = 'button';
  brandBtn.className = 'brand-btn';
  brandBtn.innerHTML = `
    <span class="brand-mark">q</span>
    <span class="brand-name">qticize</span>
  `;
  brandBtn.addEventListener('click', () => {
    state.activeWorkId = null;
    state.selectedFolderId = null;
    state.selectedCategoryId = 'all';
    notify();
  });

  left.append(mobileBtn, brandBtn);

  // Center: Global Search Bar
  const searchBar = createSearchBar();

  // Right: New Work + 3-dot Menu (⋮)
  const right = document.createElement('div');
  right.className = 'topbar-right';

  const newWorkBtn = document.createElement('button');
  newWorkBtn.type = 'button';
  newWorkBtn.className = 'btn btn-primary';
  newWorkBtn.title = t('newWork');
  newWorkBtn.setAttribute('aria-label', t('newWork'));
  newWorkBtn.innerHTML = `${icons.plus(15)} <span class="topbar-new-label">${escapeHtml(t('newWork'))}</span>`;
  newWorkBtn.addEventListener('click', () => openWorkModal());

  // 3-dot menu wrapper
  const kebabWrap = document.createElement('div');
  kebabWrap.className = 'kebab-wrap';

  const kebabBtn = document.createElement('button');
  kebabBtn.type = 'button';
  kebabBtn.className = 'btn btn-icon';
  kebabBtn.setAttribute('aria-label', 'Menu');
  kebabBtn.setAttribute('aria-haspopup', 'menu');
  kebabBtn.innerHTML = icons.moreVertical(17);

  const menu = document.createElement('div');
  menu.className = 'kebab-menu';
  menu.style.display = 'none';

  const isDark = state.settings.theme === 'dark';
  const isPt = state.settings.language === 'pt';
  const displayName =
    state.profile.displayName.trim() || (isPt ? 'Perfil local' : 'Local profile');
  const initials = displayName.slice(0, 2).toUpperCase();

  menu.innerHTML = `
    <div class="kebab-profile-header">
      <div class="avatar-circle" data-kebab-avatar>${escapeHtml(initials)}</div>
      <div style="min-width:0;">
        <div style="font-weight:600;font-size:13px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(displayName)}</div>
        <div class="kebab-meta">${escapeHtml(t('brandTagline'))}</div>
      </div>
    </div>
    <button type="button" class="kebab-item" data-act="profile">
      <span class="kebab-item-left">${icons.user(15)} <span>${escapeHtml(t('menuProfile'))}</span></span>
    </button>
    <button type="button" class="kebab-item" data-act="theme">
      <span class="kebab-item-left">${isDark ? icons.sun(15) : icons.moon(15)} <span>${escapeHtml(t('menuTheme'))}</span></span>
      <span class="kebab-meta">${escapeHtml(isDark ? t('themeDark') : t('themeLight'))}</span>
    </button>
    <button type="button" class="kebab-item" data-act="lang">
      <span class="kebab-item-left">${icons.globe(15)} <span>${escapeHtml(t('menuLanguage'))}</span></span>
      <span class="kebab-meta">${isPt ? 'PT-BR → EN' : 'EN → PT-BR'}</span>
    </button>
    <div class="kebab-sep"></div>
    <button type="button" class="kebab-item" data-act="spellcheck">
      <span class="kebab-item-left">${icons.spellcheck(15)} <span>${escapeHtml(t('menuSpellcheck'))}</span></span>
      <span class="kebab-meta">${state.settings.spellcheckMode === 'custom' ? 'ON' : 'Browser'}</span>
    </button>
    <button type="button" class="kebab-item" data-act="security">
      <span class="kebab-item-left">${icons.shield(15)} <span>${escapeHtml(t('menuSecurity'))}</span></span>
      <span class="kebab-meta">${state.settings.disableExternalLinksGlobally ? 'Strict' : ''}</span>
    </button>
    <button type="button" class="kebab-item" data-act="categories">
      <span class="kebab-item-left">${icons.tag(15)} <span>${escapeHtml(t('menuCategories'))}</span></span>
    </button>
    <div class="kebab-sep"></div>
    <button type="button" class="kebab-item" data-act="storage">
      <span class="kebab-item-left">${icons.database(15)} <span>${escapeHtml(t('menuStorage'))}</span></span>
    </button>
    <button type="button" class="kebab-item" data-act="backup">
      <span class="kebab-item-left">${icons.download(15)} <span>${escapeHtml(t('menuBackup'))}</span></span>
    </button>
  `;

  if (state.profile.localAvatarId) {
    resolveImageUrl(state.profile.localAvatarId).then((url) => {
      if (!url) return;
      const box = menu.querySelector('[data-kebab-avatar]');
      if (box) box.innerHTML = `<img src="${url}" alt="" />`;
    });
  }

  const closeMenu = () => {
    menu.style.display = 'none';
  };

  kebabBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    menu.style.display = menu.style.display === 'none' ? 'block' : 'none';
  });

  document.addEventListener('click', (e) => {
    if (!kebabWrap.contains(e.target as Node)) closeMenu();
  });

  menu.addEventListener('click', async (e) => {
    const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
    if (!btn) return;
    const act = btn.dataset.act;
    closeMenu();

    switch (act) {
      case 'profile':
        openProfileModal();
        break;
      case 'theme':
        await switchTheme(state.settings.theme === 'dark' ? 'light' : 'dark');
        break;
      case 'lang': {
        const nextLang = state.settings.language === 'pt' ? 'en' : 'pt';
        await switchLanguage(nextLang);
        showToast(t('langSwitchedToast'));
        break;
      }
      case 'spellcheck':
        openSpellcheckModal();
        break;
      case 'security':
        openSecurityModal();
        break;
      case 'categories':
        openCategoriesModal();
        break;
      case 'storage':
        openStorageModal();
        break;
      case 'backup':
        openBackupModal();
        break;
    }
  });

  kebabWrap.append(kebabBtn, menu);
  right.append(newWorkBtn, kebabWrap);
  header.append(left, searchBar, right);

  return header;
}
