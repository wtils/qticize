/**
 * Reddit-style Markdown renderer & analyzer.
 * Supports:
 * - Headings (#, ##, ###)
 * - Bold (**text**), Italic (*text*), Bold+Italic (***text***), Strikethrough (~~text~~)
 * - Spoilers (>!hidden text!<) with interactive click-to-reveal
 * - Inline code (`code`) & fenced code blocks
 * - Blockquotes (> quote)
 * - Bullet lists (- / *) and Numbered lists (1.)
 * - Horizontal rules (---)
 * - Links ([label](https://...)) with safe rendering, disable mode, and extraction/stripping
 */

export interface MarkdownRenderOptions {
  disableExternalLinks?: boolean;
  externalLinksBlockedLabel?: string;
  spoilerLabel?: string;
}

export interface WritingStats {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  readingMinutes: number;
}

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isSafeHttpUrl(url: string): boolean {
  try {
    const u = new URL(url.trim());
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function extractMarkdownLinks(md: string): string[] {
  const urls = new Set<string>();
  const linkRe = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/gi;
  let m: RegExpExecArray | null;
  while ((m = linkRe.exec(md)) !== null) {
    if (isSafeHttpUrl(m[2])) urls.add(m[2]);
  }
  // Also bare http/https URLs outside markdown link syntax
  const stripped = md.replace(linkRe, ' ');
  const bareRe = /\bhttps?:\/\/[^\s<>()]+/gi;
  while ((m = bareRe.exec(stripped)) !== null) {
    const clean = m[0].replace(/[.,;:!?]+$/, '');
    if (isSafeHttpUrl(clean)) urls.add(clean);
  }
  return Array.from(urls);
}

export function stripExternalLinksFromMarkdown(md: string): string {
  // Replace [label](url) with just label
  let out = md.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/gi, '$1');
  // Replace bare URLs with [link removido] / domain text
  out = out.replace(/\bhttps?:\/\/[^\s<>()]+/gi, (match) => {
    try {
      const host = new URL(match).hostname;
      return `[${host}]`;
    } catch {
      return '';
    }
  });
  return out;
}

export function computeWritingStats(text: string): WritingStats {
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).filter(Boolean).length : 0;
  const characters = text.length;
  const charactersNoSpaces = text.replace(/\s/g, '').length;
  const readingMinutes = words === 0 ? 0 : Math.max(1, Math.ceil(words / 200));
  return { words, characters, charactersNoSpaces, readingMinutes };
}

function renderInline(raw: string, opts: MarkdownRenderOptions): string {
  // Placeholders to protect code spans and links from further formatting
  const placeholders: string[] = [];
  const hold = (html: string): string => {
    const idx = placeholders.length;
    placeholders.push(html);
    return `\u0000PH${idx}\u0000`;
  };

  let text = escapeHtml(raw);

  // Inline code `...`
  text = text.replace(/`([^`\n]+)`/g, (_m, code) => hold(`<code>${code}</code>`));

  // Spoilers: >!text!< (note: > and < are escaped to &gt; and &lt;)
  const spoilerTitle = escapeHtml(opts.spoilerLabel || 'Spoiler');
  text = text.replace(/&gt;!([\s\S]+?)!&lt;/g, (_m, inner) => {
    const innerHtml = formatSimpleInline(inner);
    return hold(
      `<span class="md-spoiler" role="button" tabindex="0" title="${spoilerTitle}" data-spoiler="hidden">${innerHtml}</span>`
    );
  });

  // Markdown links: [label](url)
  const blockedNote = escapeHtml(opts.externalLinksBlockedLabel || 'link disabled');
  text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/gi, (_m, label, url) => {
    const rawUrl = url.replace(/&amp;/g, '&');
    if (!isSafeHttpUrl(rawUrl)) return label;
    if (opts.disableExternalLinks) {
      return hold(
        `<span class="md-link-disabled" title="${escapeHtml(rawUrl)}">${formatSimpleInline(label)} <small>(${blockedNote})</small></span>`
      );
    }
    return hold(
      `<a class="md-link" href="${escapeHtml(rawUrl)}" target="_blank" rel="noopener noreferrer nofollow" referrerpolicy="no-referrer">${formatSimpleInline(label)}</a>`
    );
  });

  // Bare URLs
  text = text.replace(/(^|\s)(https?:\/\/[^\s<]+)/gi, (_m, lead, url) => {
    const clean = url.replace(/[.,;:!?]+$/, '');
    const trailing = url.slice(clean.length);
    const rawUrl = clean.replace(/&amp;/g, '&');
    if (!isSafeHttpUrl(rawUrl)) return `${lead}${url}`;
    if (opts.disableExternalLinks) {
      return `${lead}${hold(
        `<span class="md-link-disabled" title="${escapeHtml(rawUrl)}">${escapeHtml(rawUrl)} <small>(${blockedNote})</small></span>`
      )}${trailing}`;
    }
    return `${lead}${hold(
      `<a class="md-link" href="${escapeHtml(rawUrl)}" target="_blank" rel="noopener noreferrer nofollow" referrerpolicy="no-referrer">${escapeHtml(rawUrl)}</a>`
    )}${trailing}`;
  });

  text = formatSimpleInline(text);

  // Restore placeholders
  return text.replace(/\u0000PH(\d+)\u0000/g, (_m, idx) => placeholders[Number(idx)] ?? '');
}

function formatSimpleInline(text: string): string {
  // Bold + Italic ***text***
  text = text.replace(/\*\*\*([^*\n]+)\*\*\*/g, '<strong><em>$1</em></strong>');
  // Bold **text** or __text__
  text = text.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/__([^_\n]+)__/g, '<strong>$1</strong>');
  // Italic *text* or _text_
  text = text.replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g, '<em>$1</em>');
  text = text.replace(/(?<![\w_])_([^_\n]+)_(?![\w_])/g, '<em>$1</em>');
  // Strikethrough ~~text~~
  text = text.replace(/~~([^~\n]+)~~/g, '<del>$1</del>');
  return text;
}

export function renderMarkdown(md: string, opts: MarkdownRenderOptions = {}): string {
  if (!md || !md.trim()) return '';
  const lines = md.replace(/\r\n/g, '\n').split('\n');
  const html: string[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (/^```/.test(line.trim())) {
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i].trim())) {
        codeLines.push(lines[i]);
        i++;
      }
      i++; // skip closing ```
      html.push(`<pre class="md-pre"><code>${escapeHtml(codeLines.join('\n'))}</code></pre>`);
      continue;
    }

    // Blank line
    if (!line.trim()) {
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(\s*[-*_]\s*){3,}$/.test(line)) {
      html.push('<hr class="md-hr" />');
      i++;
      continue;
    }

    // Heading
    const hMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (hMatch) {
      const level = hMatch[1].length + 1; // h2..h4 inside review body
      html.push(`<h${level} class="md-h md-h${hMatch[1].length}">${renderInline(hMatch[2], opts)}</h${level}>`);
      i++;
      continue;
    }

    // Blockquote (> text, but NOT spoiler >!text!<)
    if (/^>(?!!)\s?/.test(line)) {
      const qLines: string[] = [];
      while (i < lines.length && /^>(?!!)\s?/.test(lines[i])) {
        qLines.push(lines[i].replace(/^>\s?/, ''));
        i++;
      }
      html.push(`<blockquote class="md-quote">${renderMarkdown(qLines.join('\n'), opts)}</blockquote>`);
      continue;
    }

    // Unordered list
    if (/^\s*[-*+]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
        items.push(`<li>${renderInline(lines[i].replace(/^\s*[-*+]\s+/, ''), opts)}</li>`);
        i++;
      }
      html.push(`<ul class="md-ul">${items.join('')}</ul>`);
      continue;
    }

    // Ordered list
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(`<li>${renderInline(lines[i].replace(/^\s*\d+\.\s+/, ''), opts)}</li>`);
        i++;
      }
      html.push(`<ol class="md-ol">${items.join('')}</ol>`);
      continue;
    }

    // Paragraph (collect consecutive text lines)
    const pLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^```/.test(lines[i].trim()) &&
      !/^(#{1,3})\s+/.test(lines[i]) &&
      !/^>(?!!)\s?/.test(lines[i]) &&
      !/^\s*[-*+]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i]) &&
      !/^(\s*[-*_]\s*){3,}$/.test(lines[i])
    ) {
      pLines.push(renderInline(lines[i], opts));
      i++;
    }
    html.push(`<p class="md-p">${pLines.join('<br />')}</p>`);
  }

  return html.join('\n');
}

export function bindSpoilerInteractions(container: HTMLElement): void {
  const toggle = (el: HTMLElement) => {
    const state = el.dataset.spoiler === 'revealed' ? 'hidden' : 'revealed';
    el.dataset.spoiler = state;
    el.classList.toggle('is-revealed', state === 'revealed');
  };
  container.querySelectorAll<HTMLElement>('.md-spoiler').forEach((el) => {
    el.addEventListener('click', () => toggle(el));
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        toggle(el);
      }
    });
  });
}
