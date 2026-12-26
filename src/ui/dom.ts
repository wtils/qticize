import { escapeHtml } from '../core/markdown.js';
import { t } from '../i18n/index.js';
import { icons } from './icons.js';

export { escapeHtml };

export function showToast(message: string, durationMs = 3000): void {
  const root = document.getElementById('toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  root.appendChild(el);
  window.setTimeout(() => {
    el.remove();
  }, durationMs);
}

export interface ModalHandle {
  backdrop: HTMLElement;
  body: HTMLElement;
  footer: HTMLElement;
  close: () => void;
}

export function openModal(options: {
  title: string;
  size?: 'sm' | 'md' | 'lg';
  onClose?: () => void;
}): ModalHandle {
  const root = document.getElementById('modal-root')!;
  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';

  const sizeClass =
    options.size === 'lg' ? 'modal-lg' : options.size === 'sm' ? 'modal-sm' : '';

  backdrop.innerHTML = `
    <div class="modal-panel ${sizeClass}" role="dialog" aria-modal="true">
      <div class="modal-header">
        <h2 class="modal-title">${escapeHtml(options.title)}</h2>
        <button type="button" class="btn btn-ghost btn-icon" data-modal-close aria-label="${escapeHtml(t('close'))}">
          ${icons.x(17)}
        </button>
      </div>
      <div class="modal-body"></div>
      <div class="modal-footer"></div>
    </div>
  `;

  const close = () => {
    document.removeEventListener('keydown', onKey);
    backdrop.remove();
    if (root.children.length === 0) {
      document.body.classList.remove('scroll-locked');
    }
    options.onClose?.();
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close();
  };
  document.addEventListener('keydown', onKey);

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) close();
  });
  backdrop.querySelector('[data-modal-close]')?.addEventListener('click', close);

  root.appendChild(backdrop);
  document.body.classList.add('scroll-locked');

  return {
    backdrop,
    body: backdrop.querySelector('.modal-body') as HTMLElement,
    footer: backdrop.querySelector('.modal-footer') as HTMLElement,
    close,
  };
}

export function confirmDialog(
  title: string,
  message: string,
  confirmLabel?: string,
  danger = true
): Promise<boolean> {
  return new Promise((resolve) => {
    let settled = false;
    const modal = openModal({
      title,
      size: 'sm',
      onClose: () => {
        if (!settled) {
          settled = true;
          resolve(false);
        }
      },
    });
    modal.body.innerHTML = `<p style="margin:0;color:var(--ink-secondary);line-height:1.6;">${escapeHtml(message)}</p>`;

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'btn';
    cancelBtn.textContent = t('cancel');
    cancelBtn.addEventListener('click', () => {
      settled = true;
      modal.close();
      resolve(false);
    });

    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = danger ? 'btn btn-danger' : 'btn btn-primary';
    okBtn.textContent = confirmLabel || t('confirm');
    okBtn.addEventListener('click', () => {
      settled = true;
      modal.close();
      resolve(true);
    });

    modal.footer.append(cancelBtn, okBtn);
  });
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
