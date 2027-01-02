// Sanitized rich-text HTML for news/event bodies (Word-like editor).
// Shared by the dashboard editor (client), the API (server, on save) and public rendering,
// so stored HTML can never carry scripts, event handlers or unsafe embeds.
//
// Allowed: paragraphs/headings, bold/italic/underline/strike, text + highlight colour,
// font size, alignment, lists, quote, divider, links, images with captions, tables and
// video embeds from YouTube / Vimeo / Facebook only.

const ALLOWED = new Set([
  'p', 'br', 'h2', 'h3', 'h4', 'strong', 'b', 'em', 'i', 'u', 's', 'strike', 'del',
  'sub', 'sup', 'span', 'a', 'ul', 'ol', 'li', 'blockquote', 'hr', 'figure', 'figcaption',
  'img', 'iframe', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'div', 'pre', 'code',
]);
const VOID = new Set(['br', 'hr', 'img']);
// Tags whose whole subtree is dropped (not just unwrapped)
const DROP_CONTENT = new Set([
  'script', 'style', 'object', 'embed', 'form', 'button', 'input', 'textarea', 'select',
  'svg', 'math', 'template', 'head', 'title', 'noscript', 'link', 'meta', 'base', 'frame',
  'frameset', 'audio', 'video', 'source', 'canvas', 'map', 'area',
]);
const CLASS_OK = /^(rich-[a-z0-9-]+|align-(left|center|right|justify)|size-(small|medium|large|full))$/;
const COLOR = /^(#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(,\s*(0|1|0?\.\d+)\s*)?\)|[a-z]{3,20})$/i;
const STYLE_RULES = {
  color: (v) => COLOR.test(v),
  'background-color': (v) => COLOR.test(v),
  'font-size': (v) => /^(0\.\d+|[1-3](\.\d+)?)(em|rem)$/.test(v) || /^([1-9]\d?|100)px$/.test(v) || /^[5-9]\d%$|^1\d\d%$|^200%$/.test(v),
  'font-weight': (v) => /^(normal|bold|bolder|lighter|[1-9]00)$/.test(v),
  'font-style': (v) => /^(normal|italic|oblique)$/.test(v),
  'text-decoration': (v) => /^(none|underline|line-through|underline line-through)$/.test(v),
  'text-align': (v) => /^(left|center|right|justify)$/.test(v),
  'line-height': (v) => /^(1(\.\d+)?|2(\.\d+)?|3)$/.test(v) || /^\d{2,3}%$/.test(v),
  'margin-left': (v) => /^\d{1,3}px$/.test(v),
};

export const escapeHtml = (s = '') =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function decodeEntities(s = '') {
  return String(s)
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => safeChar(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => safeChar(parseInt(d, 10)))
    .replace(/&quot;/gi, '"').replace(/&apos;/gi, "'").replace(/&#39;/g, "'")
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&nbsp;/gi, '\u00a0')
    .replace(/&amp;/gi, '&');
}
function safeChar(code) {
  return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : '';
}

// A link/image address we are willing to keep: https/http, mailto/tel, site-relative or #anchor.
export function safeUrl(raw = '', { image = false } = {}) {
  const url = decodeEntities(String(raw)).trim();
  if (!url || /[\s<>"'`\\]/.test(url)) return '';
  if (/^https:\/\//i.test(url) || /^http:\/\//i.test(url)) return url;
  if (!image && /^(mailto|tel):/i.test(url)) return url;
  if (/^\/(?!\/)/.test(url) || url.startsWith('#')) return url;
  return '';
}

// YouTube / Vimeo / Facebook watch links → embeddable player URL ('' when not recognised).
export function videoEmbedUrl(raw = '') {
  const url = decodeEntities(String(raw)).trim();
  let u;
  try { u = new URL(url); } catch { return ''; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return '';
  const host = u.hostname.replace(/^(www\.|m\.)/, '');
  if (host === 'youtu.be') {
    const id = u.pathname.slice(1).split('/')[0];
    return /^[\w-]{6,20}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : '';
  }
  if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const id = u.searchParams.get('v') || u.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]{6,20})/)?.[1];
    return id && /^[\w-]{6,20}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : '';
  }
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const id = u.pathname.match(/(\d{5,})/)?.[1];
    return id ? `https://player.vimeo.com/video/${id}` : '';
  }
  if (host === 'facebook.com' || host === 'fb.watch') {
    return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false`;
  }
  return '';
}

function safeIframeSrc(raw = '') {
  const url = decodeEntities(String(raw)).trim();
  if (/^https:\/\/(www\.)?youtube(-nocookie)?\.com\/embed\/[\w-]{6,20}(\?[\w=&%+-]*)?$/.test(url)) return url;
  if (/^https:\/\/player\.vimeo\.com\/video\/\d+(\?[\w=&%+-]*)?$/.test(url)) return url;
  if (/^https:\/\/(www\.)?facebook\.com\/plugins\/video\.php\?href=[^<>"'\s]+$/.test(url)) return url;
  // A pasted watch link stored as-is still becomes a proper embed.
  return videoEmbedUrl(url);
}

function cleanStyle(raw = '') {
  const out = [];
  for (const decl of decodeEntities(raw).split(';')) {
    const idx = decl.indexOf(':');
    if (idx < 0) continue;
    const prop = decl.slice(0, idx).trim().toLowerCase();
    const value = decl.slice(idx + 1).trim().toLowerCase().replace(/\s*!important$/, '');
    if (STYLE_RULES[prop]?.(value)) out.push(`${prop}: ${value}`);
  }
  return out.join('; ');
}

function cleanAttrs(tag, rawAttrs) {
  const attrs = {};
  const re = /([a-zA-Z][\w-]*)\s*(?:=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'`=<>]+)))?/g;
  for (const m of rawAttrs.matchAll(re)) attrs[m[1].toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? '';
  const out = [];
  const push = (name, value) => { if (value !== '' && value != null) out.push(`${name}="${escapeHtml(value)}"`); };

  const classes = (attrs.class || '').split(/\s+/).filter((c) => CLASS_OK.test(c));
  if (classes.length) push('class', [...new Set(classes)].join(' '));
  const style = attrs.style ? cleanStyle(attrs.style) : '';
  if (style) push('style', style);

  if (tag === 'a') {
    const href = safeUrl(attrs.href);
    if (!href) return null; // link without a safe address → unwrap, keep the text
    push('href', href);
    if (/^https?:\/\//i.test(href)) { push('target', '_blank'); push('rel', 'noopener noreferrer'); }
    if (attrs.title) push('title', decodeEntities(attrs.title).slice(0, 200));
  } else if (tag === 'img') {
    const src = safeUrl(attrs.src, { image: true });
    if (!src) return null;
    push('src', src);
    push('alt', decodeEntities(attrs.alt || '').slice(0, 300));
    if (attrs.title) push('title', decodeEntities(attrs.title).slice(0, 200));
    push('loading', 'lazy');
  } else if (tag === 'iframe') {
    const src = safeIframeSrc(attrs.src);
    if (!src) return null;
    push('src', src);
    push('title', decodeEntities(attrs.title || 'Embedded video').slice(0, 200));
    push('loading', 'lazy');
    push('allow', 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share');
    push('allowfullscreen', 'allowfullscreen');
    push('referrerpolicy', 'strict-origin-when-cross-origin');
  } else if (tag === 'td' || tag === 'th') {
    for (const k of ['colspan', 'rowspan']) {
      const n = parseInt(attrs[k], 10);
      if (n > 1 && n <= 12) push(k, String(n));
    }
  }
  return out.length ? ` ${out.join(' ')}` : '';
}

// Strict allowlist sanitizer. Unknown tags are unwrapped (text kept); dangerous
// subtrees (script/style/…) are removed entirely. Always returns balanced HTML.
export function sanitizeRichHtml(input = '', maxLength = 200000) {
  const html = String(input).slice(0, maxLength);
  const out = [];
  const stack = [];
  let dropDepth = 0;
  const token = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\/?([a-zA-Z][\w-]*)((?:\s+[a-zA-Z][\w-]*(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'`=<>]+))?)*)\s*\/?>|[^<]+|</g;
  for (const m of html.matchAll(token)) {
    const [full, rawTag, rawAttrs = ''] = m;
    if (!rawTag) {
      if (!dropDepth && !full.startsWith('<!--') && !full.startsWith('<![CDATA')) {
        out.push(escapeHtml(decodeEntities(full)));
      }
      continue;
    }
    const tag = rawTag.toLowerCase();
    const closing = full.startsWith('</');
    const selfClosing = /\/>$/.test(full) || VOID.has(tag);

    if (DROP_CONTENT.has(tag)) {
      if (closing) dropDepth = Math.max(0, dropDepth - 1);
      else if (!selfClosing) dropDepth++;
      continue;
    }
    if (dropDepth) continue;
    if (!ALLOWED.has(tag)) continue; // unwrap

    if (closing) {
      const idx = stack.lastIndexOf(tag);
      if (idx === -1) continue;
      while (stack.length > idx) out.push(`</${stack.pop()}>`);
      continue;
    }
    const attrs = cleanAttrs(tag, rawAttrs);
    if (attrs === null) {
      // Unsafe link/image/embed: drop the tag (and for img/iframe there is no inner text to keep)
      if (!VOID.has(tag) && tag !== 'iframe') stack.push(`!${tag}`);
      continue;
    }
    // A new paragraph/heading/list item implicitly closes an open one (Word paste does this a lot)
    if (['p', 'h2', 'h3', 'h4', 'li', 'blockquote', 'figure', 'table'].includes(tag)) {
      const open = stack[stack.length - 1];
      if (open === 'p' || (tag === 'li' && open === 'li')) out.push(`</${stack.pop()}>`);
    }
    out.push(`<${tag}${attrs}>`);
    if (!selfClosing) stack.push(tag);
  }
  while (stack.length) {
    const tag = stack.pop();
    if (!tag.startsWith('!')) out.push(`</${tag}>`);
  }
  return out.join('').replace(/(<p>(?:\s|&nbsp;|<br>)*<\/p>\s*){3,}/g, '<p><br></p><p><br></p>').trim();
}

export function htmlToPlainText(html = '') {
  return decodeEntities(
    String(html)
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
      .replace(/<br\s*\/?>/gi, '\n')
      .replace(/<\/(p|h2|h3|h4|li|blockquote|figure|figcaption|tr|div)>/gi, '\n')
      .replace(/<[^>]+>/g, ' ')
  ).replace(/[ \t]+/g, ' ').replace(/\n\s*\n+/g, '\n\n').trim();
}

// ---- Existing block bodies → editor HTML (so old posts open in the new editor) ----

function inlineToHtml(text = '') {
  const INLINE = /(\*\*([^*]+)\*\*|\*([^*]+)\*|`([^`]+)`|\[([^\]]+)\]\(([^)]+)\))/g;
  let out = '';
  let last = 0;
  for (const m of String(text).matchAll(INLINE)) {
    out += escapeHtml(text.slice(last, m.index));
    if (m[2]) out += `<strong>${inlineToHtml(m[2])}</strong>`;
    else if (m[3]) out += `<em>${inlineToHtml(m[3])}</em>`;
    else if (m[4]) out += `<code>${escapeHtml(m[4])}</code>`;
    else if (m[5]) {
      const href = safeUrl(m[6]);
      out += href ? `<a href="${escapeHtml(href)}">${escapeHtml(m[5])}</a>` : escapeHtml(m[5]);
    }
    last = m.index + m[0].length;
  }
  return out + escapeHtml(String(text).slice(last));
}

export function blocksToHtml(blocks = []) {
  const html = (blocks || []).map((b) => {
    switch (b?.type) {
      case 'html': return b.html || '';
      case 'h2': return `<h2>${inlineToHtml(b.text)}</h2>`;
      case 'h3': return `<h3>${inlineToHtml(b.text)}</h3>`;
      case 'quote': return `<blockquote>${inlineToHtml(b.text)}</blockquote>`;
      case 'ul':
      case 'ol': return `<${b.type}>${(b.items || []).map((i) => `<li>${inlineToHtml(i)}</li>`).join('')}</${b.type}>`;
      case 'code': return `<pre><code>${escapeHtml(b.code || '')}</code></pre>`;
      case 'image': {
        const src = safeUrl(b.src, { image: true });
        if (!src) return '';
        return `<figure class="rich-image"><img src="${escapeHtml(src)}" alt="${escapeHtml(b.caption || b.alt || '')}">${b.caption ? `<figcaption>${escapeHtml(b.caption)}</figcaption>` : ''}</figure>`;
      }
      case 'table': {
        const head = (b.headers || []).map((h) => `<th>${inlineToHtml(h)}</th>`).join('');
        const rows = (b.rows || []).map((r) => `<tr>${r.map((c) => `<td>${inlineToHtml(c)}</td>`).join('')}</tr>`).join('');
        return `<figure class="rich-table"><table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>${b.caption ? `<figcaption>${escapeHtml(b.caption)}</figcaption>` : ''}</figure>`;
      }
      default: return b?.text ? `<p>${inlineToHtml(b.text)}</p>` : '';
    }
  }).join('');
  return sanitizeRichHtml(html);
}
