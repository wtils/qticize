import { formatRating } from '../../core/ratings.js';
import { t } from '../../i18n/index.js';
import { starSvg } from '../icons.js';

export function renderStarsHtml(rating: number | null, size = 15): string {
  if (rating === null) {
    return `<span class="stars-display" aria-label="${t('ratingUnset')}">${Array.from({ length: 5 }, () => starSvg('empty', size)).join('')}</span>`;
  }
  const roundedHalf = Math.round(rating * 2) / 2;
  const parts: string[] = [];
  for (let i = 1; i <= 5; i++) {
    if (roundedHalf >= i) parts.push(starSvg('full', size));
    else if (roundedHalf >= i - 0.5) parts.push(starSvg('half', size));
    else parts.push(starSvg('empty', size));
  }
  return `<span class="stars-display" aria-label="${formatRating(rating)} / 5">${parts.join('')}</span>`;
}

export interface StarPickerController {
  element: HTMLElement;
  getValue: () => number | null;
  setValue: (v: number | null) => void;
}

export function createStarPicker(options: {
  initial: number | null;
  allowNull?: boolean;
  onChange?: (value: number | null) => void;
}): StarPickerController {
  let value: number | null = options.initial;
  let hoverVal: number | null = null;

  const wrap = document.createElement('div');
  wrap.className = 'star-picker';

  const row = document.createElement('div');
  row.className = 'star-picker-row';
  row.setAttribute('role', 'radiogroup');
  row.addEventListener('pointerleave', () => {
    hoverVal = null;
    paint();
  });

  const readout = document.createElement('span');
  readout.className = 'star-picker-readout';

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'btn btn-ghost btn-sm';
  clearBtn.textContent = t('clear');
  clearBtn.addEventListener('click', () => {
    hoverVal = null;
    value = null;
    options.onChange?.(value);
    paint();
  });

  // Build the 5 star cells ONCE so DOM buttons are never destroyed mid-click/tap
  const iconSlots: HTMLElement[] = [];

  const selectValue = (next: number) => {
    hoverVal = null;
    value = next;
    options.onChange?.(value);
    paint();
  };

  for (let i = 1; i <= 5; i++) {
    const halfVal = i - 0.5;
    const fullVal = i;

    const cell = document.createElement('span');
    cell.className = 'star-cell';

    const iconSlot = document.createElement('span');
    iconSlot.className = 'star-cell-icon';
    iconSlots.push(iconSlot);

    const leftBtn = document.createElement('button');
    leftBtn.type = 'button';
    leftBtn.className = 'star-half-btn left';
    leftBtn.title = `${halfVal.toFixed(1)}`;
    leftBtn.setAttribute('aria-label', `${halfVal.toFixed(1)} / 5`);
    leftBtn.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return;
      hoverVal = halfVal;
      paint();
    });
    leftBtn.addEventListener('click', (e) => {
      e.preventDefault();
      selectValue(halfVal);
    });

    const rightBtn = document.createElement('button');
    rightBtn.type = 'button';
    rightBtn.className = 'star-half-btn right';
    rightBtn.title = `${fullVal.toFixed(1)}`;
    rightBtn.setAttribute('aria-label', `${fullVal.toFixed(1)} / 5`);
    rightBtn.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse') return;
      hoverVal = fullVal;
      paint();
    });
    rightBtn.addEventListener('click', (e) => {
      e.preventDefault();
      selectValue(fullVal);
    });

    cell.append(iconSlot, leftBtn, rightBtn);
    row.appendChild(cell);
  }

  // Also support sliding finger across stars on touchscreens
  const pickFromClientX = (clientX: number): number | null => {
    const rect = row.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const step = Math.ceil(ratio * 10) / 2;
    return Math.max(0.5, Math.min(5.0, step));
  };

  let draggingTouch = false;
  row.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1) return;
    draggingTouch = true;
    const picked = pickFromClientX(e.touches[0].clientX);
    if (picked !== null) selectValue(picked);
  }, { passive: true });

  row.addEventListener('touchmove', (e) => {
    if (!draggingTouch || e.touches.length !== 1) return;
    const picked = pickFromClientX(e.touches[0].clientX);
    if (picked !== null && picked !== value) selectValue(picked);
  }, { passive: true });

  row.addEventListener('touchend', () => {
    draggingTouch = false;
  }, { passive: true });

  function paint(): void {
    const shown = hoverVal ?? value;
    for (let i = 1; i <= 5; i++) {
      let fill: 'full' | 'half' | 'empty' = 'empty';
      if (shown !== null) {
        if (shown >= i) fill = 'full';
        else if (shown >= i - 0.5) fill = 'half';
      }
      iconSlots[i - 1].innerHTML = starSvg(fill, 24);
    }

    readout.textContent = shown !== null ? `${shown.toFixed(1)} / 5` : t('ratingUnset');
    clearBtn.style.display = options.allowNull && value !== null ? 'inline-flex' : 'none';
  }

  wrap.append(row, readout);
  if (options.allowNull) wrap.appendChild(clearBtn);
  paint();

  return {
    element: wrap,
    getValue: () => value,
    setValue: (v) => {
      hoverVal = null;
      value = v;
      paint();
    },
  };
}
