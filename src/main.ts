import type { SharePayload, WorkSharePayload } from './types.js';
import { decodeShareHash, decodeWorkShareHash } from './core/share.js';
import { loadAllState, notify, state, subscribe } from './state.js';
import { renderSidebar } from './ui/components/sidebar.js';
import { renderTopbar } from './ui/components/topbar.js';
import { renderLibraryView } from './ui/views/library-view.js';
import { renderSharedView } from './ui/views/shared-view.js';
import { renderSharedWorkView } from './ui/views/shared-work-view.js';
import { renderWorkDetailView } from './ui/views/work-detail.js';

let activeRouteMode: 'app' | 'share_review' | 'share_work' = 'app';
let activeSharePayload: SharePayload | null = null;
let activeWorkSharePayload: WorkSharePayload | null = null;
let lastSearchCleanup: (() => void) | null = null;

async function syncRouteFromHash(): Promise<void> {
  const hash = window.location.hash || '';
  if (hash.startsWith('#/share/')) {
    activeRouteMode = 'share_review';
    activeSharePayload = await decodeShareHash(hash);
    activeWorkSharePayload = null;
  } else if (hash.startsWith('#/work/')) {
    activeRouteMode = 'share_work';
    activeWorkSharePayload = await decodeWorkShareHash(hash);
    activeSharePayload = null;
  } else {
    activeRouteMode = 'app';
    activeSharePayload = null;
    activeWorkSharePayload = null;
  }
  renderApp();
}

function renderApp(): void {
  const root = document.getElementById('app');
  if (!root) return;

  if (lastSearchCleanup) {
    lastSearchCleanup();
    lastSearchCleanup = null;
  }

  root.innerHTML = '';

  if (activeRouteMode === 'share_review') {
    root.appendChild(renderSharedView(activeSharePayload));
    return;
  }

  if (activeRouteMode === 'share_work') {
    root.appendChild(renderSharedWorkView(activeWorkSharePayload));
    return;
  }

  const shell = document.createElement('div');
  shell.className = 'app-shell';

  const topbar = renderTopbar();
  const searchEl = topbar.querySelector('.topbar-search-wrap') as unknown as {
    _cleanup?: () => void;
  };
  if (searchEl?._cleanup) lastSearchCleanup = searchEl._cleanup;

  const layout = document.createElement('div');
  layout.className = 'workspace-layout';

  const sidebar = renderSidebar();
  layout.appendChild(sidebar);

  if (state.mobileSidebarOpen) {
    document.body.classList.add('scroll-locked');
    const backdrop = document.createElement('div');
    backdrop.className = 'sidebar-backdrop';
    backdrop.addEventListener('click', () => {
      state.mobileSidebarOpen = false;
      notify();
    });
    layout.appendChild(backdrop);
  } else {
    const modalRoot = document.getElementById('modal-root');
    if (!modalRoot || modalRoot.children.length === 0) {
      document.body.classList.remove('scroll-locked');
    }
  }

  const mainPane = document.createElement('main');
  mainPane.className = 'main-pane';

  const activeWork = state.activeWorkId
    ? state.works.find((w) => w.id === state.activeWorkId)
    : null;

  if (activeWork) {
    mainPane.appendChild(renderWorkDetailView(activeWork));
  } else {
    mainPane.appendChild(renderLibraryView());
  }

  layout.appendChild(mainPane);
  shell.append(topbar, layout);
  root.appendChild(shell);
}

async function bootstrap(): Promise<void> {
  subscribe(renderApp);
  window.addEventListener('hashchange', () => {
    syncRouteFromHash();
  });

  await loadAllState();
  await syncRouteFromHash();
}

bootstrap();
