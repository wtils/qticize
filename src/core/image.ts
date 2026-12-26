/**
 * Client-side image optimization (resize + WebP/JPEG compression via Canvas)
 * so local covers stored in IndexedDB stay sharp yet lightweight.
 */

export interface OptimizedImage {
  blob: Blob;
  mimeType: string;
  width: number;
  height: number;
  bytes: number;
}

const blobUrlCache = new Map<string, string>();

export function getCachedObjectUrl(id: string, blob: Blob): string {
  const existing = blobUrlCache.get(id);
  if (existing) return existing;
  const url = URL.createObjectURL(blob);
  blobUrlCache.set(id, url);
  return url;
}

export function revokeCachedObjectUrl(id: string): void {
  const existing = blobUrlCache.get(id);
  if (existing) {
    URL.revokeObjectURL(existing);
    blobUrlCache.delete(id);
  }
}

export function revokeAllObjectUrls(): void {
  for (const url of blobUrlCache.values()) {
    URL.revokeObjectURL(url);
  }
  blobUrlCache.clear();
}

async function loadDrawableImage(
  blob: Blob
): Promise<{ source: CanvasImageSource; width: number; height: number; release: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(blob);
      return {
        source: bmp,
        width: bmp.width,
        height: bmp.height,
        release: () => bmp.close(),
      };
    } catch {
      // Fallback for older iOS Safari / Android WebViews
    }
  }
  const url = URL.createObjectURL(blob);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to decode image'));
    el.src = url;
  });
  return {
    source: img,
    width: img.naturalWidth || img.width,
    height: img.naturalHeight || img.height,
    release: () => URL.revokeObjectURL(url),
  };
}

export async function optimizeImageFile(
  file: File,
  maxDimension = 960,
  quality = 0.82
): Promise<OptimizedImage> {
  const decoded = await loadDrawableImage(file);
  try {
    let { width, height } = decoded;
    if (width > maxDimension || height > maxDimension) {
      const ratio = Math.min(maxDimension / width, maxDimension / height);
      width = Math.max(1, Math.round(width * ratio));
      height = Math.max(1, Math.round(height * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        blob: file,
        mimeType: file.type || 'image/jpeg',
        width,
        height,
        bytes: file.size,
      };
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(decoded.source, 0, 0, width, height);

    // Prefer WebP if supported, fallback to JPEG
    const blob = await new Promise<Blob>((resolve) => {
      canvas.toBlob(
        (b) => {
          if (b) {
            resolve(b);
          } else {
            canvas.toBlob(
              (jb) => resolve(jb || file),
              'image/jpeg',
              quality
            );
          }
        },
        'image/webp',
        quality
      );
    });

    return {
      blob,
      mimeType: blob.type || 'image/webp',
      width,
      height,
      bytes: blob.size,
    };
  } finally {
    decoded.release();
  }
}

export async function blobToBase64(blob: Blob): Promise<string> {
  const buf = await blob.arrayBuffer();
  const bytes = new Uint8Array(buf);
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, Math.min(i + chunk, bytes.length)));
  }
  return btoa(bin);
}

export function base64ToBlob(base64: string, mimeType: string): Blob {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}
