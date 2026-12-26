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
  row.addEventListener('mouseleave', () => {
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
    value = null;
    options.onChange?.(value);
    paint();
  });

  function paint(): void {
    const shown = hoverVal ?? value;
    row.innerHTML = '';

    for (let i = 1; i <= 5; i++) {
      const cell = document.createElement('span');
      cell.className = 'star-cell';

      let fill: 'full' | 'half' | 'empty' = 'empty';
      if (shown !== null) {
        if (shown >= i) fill = 'full';
        else if (shown >= i - 0.5) fill = 'half';
      }
      cell.innerHTML = starSvg(fill, 24);

      const leftBtn = document.createElement('button');
      leftBtn.type = 'button';
      leftBtn.className = 'star-half-btn left';
      leftBtn.title = `${(i - 0.5).toFixed(1)}`;
      leftBtn.setAttribute('aria-label', `${(i - 0.5).toFixed(1)} / 5`);
      leftBtn.addEventListener('pointerenter', (e) => {
        if (e.pointerType !== 'mouse') return;
        hoverVal = i - 0.5;
        paint();
      });
      leftBtn.addEventListener('click', () => {
        hoverVal = null;
        value = i - 0.5;
        options.onChange?.(value);
        paint();
      });

      const rightBtn = document.createElement('button');
      rightBtn.type = 'button';
      rightBtn.className = 'star-half-btn right';
      rightBtn.title = `${i.toFixed(1)}`;
      rightBtn.setAttribute('aria-label', `${i.toFixed(1)} / 5`);
      rightBtn.addEventListener('pointerenter', (e) => {
        if (e.pointerType !== 'mouse') return;
        hoverVal = i;
        paint();
      });
      rightBtn.addEventListener('click', () => {
        hoverVal = null;
        value = i;
        options.onChange?.(value);
        paint();
      });

      cell.append(leftBtn, rightBtn);
      row.appendChild(cell);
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
      value = v;
      paint();
    },
  };
}
