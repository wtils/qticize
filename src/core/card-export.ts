import type { Language, SharePayload, Theme } from '../types.js';
import { formatRating } from './ratings.js';

/**
 * Renders a refined editorial PNG review card via HTML5 Canvas (1080x1350 / auto-fitted)
 * without making any external network requests.
 */

function stripMarkdownForCard(md: string): string {
  return md
    .replace(/```[\s\S]*?```/g, '')
    .replace(/>![\s\S]*?!</g, '[spoiler]')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_~`#>]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    if (!para.trim()) {
      if (lines.length > 0 && lines[lines.length - 1] !== '') lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && current) {
        lines.push(current);
        current = word;
        if (lines.length >= maxLines) {
          lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '…');
          return lines.slice(0, maxLines);
        }
      } else {
        current = test;
      }
    }
    if (current) {
      lines.push(current);
      if (lines.length >= maxLines) {
        if (lines.length > maxLines) {
          lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, '…');
        }
        return lines.slice(0, maxLines);
      }
    }
  }
  return lines;
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

async function decodeBlobImage(
  blob: Blob
): Promise<{ source: CanvasImageSource; width: number; height: number; release: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(blob);
      return { source: bmp, width: bmp.width, height: bmp.height, release: () => bmp.close() };
    } catch {
      // Fallback below
    }
  }
  const url = URL.createObjectURL(blob);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Image decode failed'));
    el.src = url;
  });
  return {
    source: img,
    width: img.naturalWidth || img.width,
    height: img.naturalHeight || img.height,
    release: () => URL.revokeObjectURL(url),
  };
}

export async function exportReviewCardPng(
  payload: SharePayload,
  theme: Theme,
  lang: Language,
  localCoverBlob?: Blob | null
): Promise<Blob> {
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const isDark = theme === 'dark';
  const bg = isDark ? '#111214' : '#FAF9F6';
  const surface = isDark ? '#181A1E' : '#FFFFFF';
  const border = isDark ? '#2A2D34' : '#E5E2DC';
  const ink = isDark ? '#F2F0EB' : '#191918';
  const muted = isDark ? '#9B9A96' : '#66645E';
  const accent = isDark ? '#D99B38' : '#B87414';

  // Background
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Inner editorial card
  const pad = 64;
  ctx.fillStyle = surface;
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  drawRoundRect(ctx, pad, pad, width - pad * 2, height - pad * 2, 16);
  ctx.fill();
  ctx.stroke();

  const innerX = pad + 56;
  const innerW = width - (pad + 56) * 2;
  let y = pad + 64;

  // Brand + Category top bar
  ctx.fillStyle = muted;
  ctx.font = '600 22px system-ui, -apple-system, sans-serif';
  ctx.fillText('QTICIZE', innerX, y);

  ctx.textAlign = 'right';
  ctx.fillText(payload.c.toUpperCase(), innerX + innerW, y);
  ctx.textAlign = 'left';

  y += 28;
  ctx.strokeStyle = border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerX, y);
  ctx.lineTo(innerX + innerW, y);
  ctx.stroke();
  y += 46;

  // Optional local cover thumbnail (safe, 100% offline!)
  let titleX = innerX;
  let titleMaxW = innerW;
  let headerBottom = y;

  if (localCoverBlob) {
    try {
      const dec = await decodeBlobImage(localCoverBlob);
      const thumbW = 156;
      const thumbH = 220;
      ctx.save();
      drawRoundRect(ctx, innerX, y, thumbW, thumbH, 10);
      ctx.clip();
      const scale = Math.max(thumbW / dec.width, thumbH / dec.height);
      const dw = dec.width * scale;
      const dh = dec.height * scale;
      ctx.drawImage(dec.source, innerX + (thumbW - dw) / 2, y + (thumbH - dh) / 2, dw, dh);
      ctx.restore();
      dec.release();

      titleX = innerX + thumbW + 36;
      titleMaxW = innerW - thumbW - 36;
      headerBottom = y + thumbH;
    } catch {
      // fallback without cover
    }
  }

  // Work title
  ctx.fillStyle = ink;
  ctx.font = '700 44px Georgia, "Times New Roman", serif';
  const titleLines = wrapText(ctx, payload.w, titleMaxW, 2);
  let ty = y + 40;
  for (const l of titleLines) {
    ctx.fillText(l, titleX, ty);
    ty += 52;
  }

  // Season / Chapter subtitle if applicable
  if (payload.sn || payload.cn) {
    ctx.fillStyle = muted;
    ctx.font = '500 24px system-ui, -apple-system, sans-serif';
    const sub = [payload.sn, payload.cn].filter(Boolean).join(' · ');
    ctx.fillText(sub.slice(0, 56), titleX, ty + 4);
    ty += 38;
  }

  // Star rating display
  ty += 12;
  ctx.fillStyle = accent;
  ctx.font = '700 34px system-ui, -apple-system, sans-serif';
  const fullStars = Math.floor(payload.r);
  const hasHalf = payload.r - fullStars >= 0.5;
  const starStr =
    '★'.repeat(fullStars) +
    (hasHalf ? '⯪' : '') +
    '☆'.repeat(5 - fullStars - (hasHalf ? 1 : 0));
  ctx.fillText(`${starStr}  ${formatRating(payload.r)} / 5.0`, titleX, ty + 8);
  ty += 46;

  y = Math.max(ty, headerBottom) + 38;

  // Review title
  if (payload.rt) {
    ctx.fillStyle = ink;
    ctx.font = '600 30px Georgia, "Times New Roman", serif';
    const rtLines = wrapText(ctx, `“${payload.rt}”`, innerW, 2);
    for (const l of rtLines) {
      ctx.fillText(l, innerX, y);
      y += 40;
    }
    y += 14;
  }

  // Review body excerpt
  ctx.fillStyle = isDark ? '#D5D3CE' : '#2E2D2A';
  ctx.font = '400 26px system-ui, -apple-system, sans-serif';
  const footerTop = height - pad - 118;
  const availH = Math.max(120, footerTop - y);
  const maxLines = Math.max(3, Math.floor(availH / 40));
  const plainBody = stripMarkdownForCard(payload.b);
  const bodyLines = wrapText(ctx, plainBody, innerW, maxLines);

  for (const l of bodyLines) {
    ctx.fillText(l, innerX, y);
    y += 40;
  }

  // Footer
  ctx.strokeStyle = border;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerX, footerTop);
  ctx.lineTo(innerX + innerW, footerTop);
  ctx.stroke();

  const dateFmt = new Intl.DateTimeFormat(lang === 'pt' ? 'pt-BR' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(payload.ts));

  ctx.fillStyle = ink;
  ctx.font = '600 24px system-ui, -apple-system, sans-serif';
  ctx.fillText(payload.a, innerX, footerTop + 48);

  ctx.fillStyle = muted;
  ctx.font = '400 22px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(dateFmt, innerX + innerW, footerTop + 48);
  ctx.textAlign = 'left';

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to generate PNG card'));
    }, 'image/png');
  });
}
