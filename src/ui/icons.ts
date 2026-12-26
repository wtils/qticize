/**
 * Crisp 1.6px linear SVG icons (Lucide-inspired, zero external CDN, zero emojis).
 */

function svg(body: string, size = 16): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

export const icons = {
  search: (s = 15) => svg('<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>', s),
  plus: (s = 15) => svg('<path d="M12 5v14M5 12h14"/>', s),
  moreVertical: (s = 17) =>
    svg('<circle cx="12" cy="5" r="1.2" fill="currentColor"/><circle cx="12" cy="12" r="1.2" fill="currentColor"/><circle cx="12" cy="19" r="1.2" fill="currentColor"/>', s),
  menu: (s = 18) => svg('<path d="M4 7h16M4 12h16M4 17h16"/>', s),
  folder: (s = 15) =>
    svg('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>', s),
  folderPlus: (s = 15) =>
    svg('<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M12 11v6M9 14h6"/>', s),
  library: (s = 15) =>
    svg('<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>', s),
  edit: (s = 14) =>
    svg('<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/>', s),
  trash: (s = 14) =>
    svg('<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"/>', s),
  share: (s = 14) =>
    svg('<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>', s),
  x: (s = 16) => svg('<path d="M18 6 6 18M6 6l12 12"/>', s),
  arrowLeft: (s = 15) => svg('<path d="m12 19-7-7 7-7M19 12H5"/>', s),
  user: (s = 15) =>
    svg('<circle cx="12" cy="8" r="4"/><path d="M4 20a8 8 0 0 1 16 0"/>', s),
  sun: (s = 15) =>
    svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>', s),
  moon: (s = 15) => svg('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/>', s),
  globe: (s = 15) =>
    svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>', s),
  database: (s = 15) =>
    svg('<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5"/><path d="M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>', s),
  shield: (s = 15) =>
    svg('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/>', s),
  shieldAlert: (s = 18) =>
    svg('<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="M12 8v4M12 16h.01"/>', s),
  spellcheck: (s = 15) =>
    svg('<path d="m6 16 6-12 6 12M8 12h8"/><path d="m16 20 2 2 4-4"/>', s),
  download: (s = 15) =>
    svg('<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>', s),
  upload: (s = 15) =>
    svg('<path d="M12 15V3M7 8l5-5 5 5M5 21h14"/>', s),
  tag: (s = 15) =>
    svg('<path d="M12 2H2v10l9.3 9.3a2 2 0 0 0 2.8 0l7.2-7.2a2 2 0 0 0 0-2.8Z"/><circle cx="7.5" cy="7.5" r="1.2" fill="currentColor"/>', s),
  copy: (s = 14) =>
    svg('<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>', s),
  image: (s = 16) =>
    svg('<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="m21 15-5-5L5 21"/>', s),
  eyeOff: (s = 14) =>
    svg('<path d="M17.9 17.9A10.1 10.1 0 0 1 12 20C5 20 2 12 2 12a18.5 18.5 0 0 1 5.1-5.9M9.9 4.2A9.1 9.1 0 0 1 12 4c7 0 10 8 10 8a18.5 18.5 0 0 1-2.2 3.2"/><path d="m2 2 20 20"/>', s),
  clock: (s = 13) =>
    svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', s),
  chevronRight: (s = 14) => svg('<path d="m9 18 6-6-6-6"/>', s),
  layers: (s = 15) =>
    svg('<path d="m12 2 10 5-10 5L2 7Z"/><path d="m2 12 10 5 10-5"/><path d="m2 17 10 5 10-5"/>', s),
  qr: (s = 15) =>
    svg('<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><path d="M14 14h3v3h-3zM19 14h2v2M14 19h2v2M19 19h2v2"/>', s),
  link: (s = 14) =>
    svg('<path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7.1-7.1l-1.1 1.1"/><path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7.1 7.1l1.1-1.1"/>', s),
  bookmarkPlus: (s = 15) =>
    svg('<path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2Z"/><path d="M12 7v6M9 10h6"/>', s),
};

export function starSvg(fill: 'full' | 'half' | 'empty', size = 16): string {
  const id = `sh_${Math.random().toString(36).slice(2, 8)}`;
  const path =
    'M12 2.4l2.9 5.88 6.49.94-4.7 4.58 1.11 6.46L12 17.2l-5.8 3.06 1.11-6.46-4.7-4.58 6.49-.94L12 2.4z';
  if (fill === 'full') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}" fill="var(--star)" stroke="var(--star)" stroke-width="1.2" stroke-linejoin="round"/></svg>`;
  }
  if (fill === 'empty') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><path d="${path}" fill="none" stroke="var(--star-empty)" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true"><defs><clipPath id="${id}"><rect x="0" y="0" width="12" height="24"/></clipPath></defs><path d="${path}" fill="none" stroke="var(--star-empty)" stroke-width="1.5" stroke-linejoin="round"/><path d="${path}" fill="var(--star)" stroke="var(--star)" stroke-width="1.2" stroke-linejoin="round" clip-path="url(#${id})"/></svg>`;
}
