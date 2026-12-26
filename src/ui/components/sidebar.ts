import type { Folder } from '../../types.js';
import { deleteFolderCascade, saveFolder, uid } from '../../core/db.js';
import { categoryName, t } from '../../i18n/index.js';
import {
  getFolderDescendantIds,
  loadAllState,
  notify,
  state,
} from '../../state.js';
import { confirmDialog, escapeHtml, openModal, showToast } from '../dom.js';
import { icons } from '../icons.js';

export function openFolderModal(parentId: string | null, existing?: Folder): void {
  const modal = openModal({
    title: existing
      ? t('edit')
      : parentId
        ? t('newSubfolder')
        : t('newFolder'),
    size: 'sm',
  });

  modal.body.innerHTML = `
    <div class="field">
      <label for="folder-name-input">${escapeHtml(t('directories'))}</label>
      <input id="folder-name-input" class="input" type="text" value="${escapeHtml(existing?.name || '')}" maxlength="60" autofocus />
    </div>
  `;

  const input = modal.body.querySelector('#folder-name-input') as HTMLInputElement;
  setTimeout(() => input.focus(), 20);

  const submit = async () => {
    const name = input.value.trim();
    if (!name) return;
    const now = new Date().toISOString();
    await saveFolder({
      id: existing ? existing.id : uid('fld'),
      name,
      parentId: existing ? existing.parentId : parentId,
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
    });
    modal.close();
    await loadAllState();
  };

  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submit();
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
  saveBtn.addEventListener('click', submit);

  modal.footer.append(cancelBtn, saveBtn);
}

export function renderSidebar(): HTMLElement {
  const aside = document.createElement('aside');
  aside.className = `sidebar${state.mobileSidebarOpen ? ' is-open' : ''}`;

  // Mobile drawer top header with close button
  const mobileHeader = document.createElement('div');
  mobileHeader.className = 'sidebar-mobile-header';
  mobileHeader.innerHTML = `
    <span style="display:inline-flex;align-items:center;gap:8px;">
      <span class="brand-mark">q</span>
      <span class="brand-name">qticize</span>
    </span>
  `;
  const closeDrawerBtn = document.createElement('button');
  closeDrawerBtn.type = 'button';
  closeDrawerBtn.className = 'btn btn-ghost btn-icon';
  closeDrawerBtn.setAttribute('aria-label', t('close'));
  closeDrawerBtn.innerHTML = icons.x(18);
  closeDrawerBtn.addEventListener('click', () => {
    state.mobileSidebarOpen = false;
    notify();
  });
  mobileHeader.appendChild(closeDrawerBtn);
  aside.appendChild(mobileHeader);

  // Top Library Links
  const libSection = document.createElement('div');
  const allBtn = document.createElement('button');
  allBtn.type = 'button';
  allBtn.className = `nav-item${!state.activeWorkId && state.selectedFolderId === null && state.selectedCategoryId === 'all' ? ' is-active' : ''}`;
  allBtn.innerHTML = `
    <span class="nav-item-main">
      ${icons.library(15)}
      <span class="nav-item-label">${escapeHtml(t('allWorks'))}</span>
    </span>
    <span class="nav-count">${state.works.length}</span>
  `;
  allBtn.addEventListener('click', () => {
    state.activeWorkId = null;
    state.selectedFolderId = null;
    state.selectedCategoryId = 'all';
    state.mobileSidebarOpen = false;
    notify();
  });

  const uncatCount = state.works.filter((w) => !w.folderId).length;
  const uncatBtn = document.createElement('button');
  uncatBtn.type = 'button';
  uncatBtn.className = `nav-item${!state.activeWorkId && state.selectedFolderId === '__none__' ? ' is-active' : ''}`;
  uncatBtn.innerHTML = `
    <span class="nav-item-main">
      ${icons.folder(15)}
      <span class="nav-item-label">${escapeHtml(t('uncategorizedFolder'))}</span>
    </span>
    <span class="nav-count">${uncatCount}</span>
  `;
  uncatBtn.addEventListener('click', () => {
    state.activeWorkId = null;
    state.selectedFolderId = '__none__';
    state.mobileSidebarOpen = false;
    notify();
  });

  libSection.append(allBtn, uncatBtn);

  // Directories Tree Section
  const dirSection = document.createElement('div');
  const dirHead = document.createElement('div');
  dirHead.className = 'sidebar-section-head';
  dirHead.innerHTML = `<span class="sidebar-section-title">${escapeHtml(t('directories'))}</span>`;
  const addRootFolderBtn = document.createElement('button');
  addRootFolderBtn.type = 'button';
  addRootFolderBtn.className = 'btn btn-ghost btn-icon btn-sm';
  addRootFolderBtn.title = t('newFolder');
  addRootFolderBtn.innerHTML = icons.folderPlus(14);
  addRootFolderBtn.addEventListener('click', () => openFolderModal(null));
  dirHead.appendChild(addRootFolderBtn);
  dirSection.appendChild(dirHead);

  function renderFolderBranch(parentId: string | null): HTMLElement {
    const container = document.createElement('div');
    if (parentId !== null) container.className = 'folder-children';

    const children = state.folders.filter((f) => f.parentId === parentId);
    for (const folder of children) {
      const descIds = getFolderDescendantIds(folder.id);
      const count = state.works.filter((w) => w.folderId && descIds.has(w.folderId)).length;

      const row = document.createElement('div');
      row.className = 'folder-row';

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `nav-item${!state.activeWorkId && state.selectedFolderId === folder.id ? ' is-active' : ''}`;
      btn.innerHTML = `
        <span class="nav-item-main">
          ${icons.folder(14)}
          <span class="nav-item-label">${escapeHtml(folder.name)}</span>
        </span>
        <span class="nav-count">${count}</span>
      `;
      btn.addEventListener('click', () => {
        state.activeWorkId = null;
        state.selectedFolderId = folder.id;
        state.mobileSidebarOpen = false;
        notify();
      });

      const actions = document.createElement('div');
      actions.className = 'folder-actions';

      const subBtn = document.createElement('button');
      subBtn.type = 'button';
      subBtn.className = 'btn btn-ghost btn-icon btn-sm';
      subBtn.title = t('newSubfolder');
      subBtn.innerHTML = icons.plus(12);
      subBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openFolderModal(folder.id);
      });

      const editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'btn btn-ghost btn-icon btn-sm';
      editBtn.title = t('edit');
      editBtn.innerHTML = icons.edit(12);
      editBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        openFolderModal(folder.parentId, folder);
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-ghost btn-icon btn-sm';
      delBtn.title = t('delete');
      delBtn.innerHTML = icons.trash(12);
      delBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const ok = await confirmDialog(folder.name, t('confirmDeleteFolder'), t('delete'));
        if (!ok) return;
        await deleteFolderCascade(folder.id);
        if (state.selectedFolderId === folder.id) state.selectedFolderId = null;
        showToast(t('delete'));
        await loadAllState();
      });

      actions.append(subBtn, editBtn, delBtn);
      row.append(btn, actions);
      container.appendChild(row);

      if (state.folders.some((c) => c.parentId === folder.id)) {
        container.appendChild(renderFolderBranch(folder.id));
      }
    }
    return container;
  }

  dirSection.appendChild(renderFolderBranch(null));

  // Categories Quick Filter Section
  const catSection = document.createElement('div');
  const catHead = document.createElement('div');
  catHead.className = 'sidebar-section-head';
  catHead.innerHTML = `<span class="sidebar-section-title">${escapeHtml(t('categories'))}</span>`;
  catSection.appendChild(catHead);

  for (const cat of state.categories) {
    const count = state.works.filter((w) => w.categoryId === cat.id).length;
    if (count === 0 && !cat.isCustom && state.selectedCategoryId !== cat.id) {
      // Still show main categories so user sees the scope, or keep clean list
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `nav-item${!state.activeWorkId && state.selectedCategoryId === cat.id ? ' is-active' : ''}`;
    btn.innerHTML = `
      <span class="nav-item-main">
        ${icons.tag(13)}
        <span class="nav-item-label">${escapeHtml(categoryName(cat))}</span>
      </span>
      <span class="nav-count">${count}</span>
    `;
    btn.addEventListener('click', () => {
      state.activeWorkId = null;
      state.selectedCategoryId = state.selectedCategoryId === cat.id ? 'all' : cat.id;
      state.mobileSidebarOpen = false;
      notify();
    });
    catSection.appendChild(btn);
  }

  aside.append(libSection, dirSection, catSection);
  return aside;
}
