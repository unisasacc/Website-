'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FaAlignCenter, FaAlignJustify, FaAlignLeft, FaAlignRight, FaBold, FaEraser, FaHighlighter,
  FaImage, FaItalic, FaLink, FaListOl, FaListUl, FaMinus, FaQuoteRight, FaRedo,
  FaStrikethrough, FaTable, FaTrash, FaUnderline, FaUndo, FaVideo,
} from 'react-icons/fa';
import { apiError } from '@/lib/api-client';
import { uploadImageData } from '@/components/forms/ImageField';
import { escapeHtml, htmlToPlainText, sanitizeRichHtml, videoEmbedUrl } from '@/lib/rich-html';
import { cn } from '@/lib/utils';
import Modal from '@/components/ui/Modal';
import Button from '@/components/ui/Button';

const TEXT_COLORS = ['#111827', '#dc2626', '#ea580c', '#d97706', '#16a34a', '#0284c7', '#2563eb', '#7c3aed', '#db2777', '#6b7280'];
const HIGHLIGHTS = ['#fef08a', '#bbf7d0', '#bfdbfe', '#fbcfe8', '#fed7aa', '#e5e7eb'];
const FONT_SIZES = [
  { label: 'Small', value: '0.875em' }, { label: 'Normal', value: '1em' },
  { label: 'Large', value: '1.25em' }, { label: 'Extra large', value: '1.5em' },
];

function ToolButton({ title, onClick, active, disabled, children }) {
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn(
        'flex h-10 min-w-10 items-center justify-center rounded-md px-2 text-[13px] text-body transition hover:bg-line/10 disabled:opacity-40',
        active && 'bg-orange-500/15 text-orange-700 dark:text-orange-300'
      )}
    >
      {children}
    </button>
  );
}

const Divider = () => <span className="mx-1 h-6 w-px shrink-0 bg-line/15" aria-hidden />;

// Word-like rich text editor: formatted text, inline photos (default image storage),
// video embeds, tables, colours and alignment. Value in/out is sanitized HTML.
export default function RichEditor({
  label, value = '', onChange, disabled = false, folder = 'news',
  placeholder = 'Write here… Use the toolbar for headings, colours, photos and videos.',
  onBusyChange,
}) {
  const editorRef = useRef(null);
  const fileRef = useRef(null);
  const savedRange = useRef(null);
  const lastEmitted = useRef(value);
  const [words, setWords] = useState(0);
  const [uploading, setUploading] = useState('');
  const [error, setError] = useState('');
  const [dragging, setDragging] = useState(false);
  const [selected, setSelected] = useState(null); // selected figure element (image/video)
  const [colorPanel, setColorPanel] = useState(''); // 'text' | 'highlight' | ''
  // Insert dialogs (link / video / table / caption) — replaces window.prompt()
  const [dialog, setDialog] = useState(null); // { kind, value, rows, cols, error }

  const cleanForSave = useCallback(() => {
    const el = editorRef.current;
    if (!el) return '';
    const clone = el.cloneNode(true);
    clone.querySelectorAll('[data-editor-ui]').forEach((n) => n.remove());
    clone.querySelectorAll('*').forEach((n) => {
      n.removeAttribute('contenteditable');
      n.classList?.remove('rich-selected');
      if (n.classList && !n.className) n.removeAttribute('class');
    });
    return sanitizeRichHtml(clone.innerHTML);
  }, []);

  const emit = useCallback(() => {
    const html = cleanForSave();
    lastEmitted.current = html;
    setWords(htmlToPlainText(html).split(/\s+/).filter(Boolean).length);
    onChange?.(html);
  }, [cleanForSave, onChange]);

  // Initial / externally-changed value (e.g. post loaded from the API)
  useEffect(() => {
    const el = editorRef.current;
    if (!el || value === lastEmitted.current) return;
    el.innerHTML = sanitizeRichHtml(value) || '<p><br></p>';
    lastEmitted.current = value;
    setWords(htmlToPlainText(value).split(/\s+/).filter(Boolean).length);
    setSelected(null);
  }, [value]);

  useEffect(() => { onBusyChange?.(Boolean(uploading)); }, [uploading, onBusyChange]);

  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel?.rangeCount && editorRef.current?.contains(sel.anchorNode)) {
      savedRange.current = sel.getRangeAt(0).cloneRange();
    }
  };
  const restoreSelection = () => {
    editorRef.current?.focus();
    const sel = window.getSelection();
    if (savedRange.current && sel) {
      sel.removeAllRanges();
      sel.addRange(savedRange.current);
    }
  };

  const exec = (command, arg = null) => {
    if (disabled) return;
    restoreSelection();
    document.execCommand('styleWithCSS', false, true);
    document.execCommand(command, false, arg);
    saveSelection();
    emit();
  };

  const insertHtml = (html) => {
    restoreSelection();
    document.execCommand('insertHTML', false, html);
    saveSelection();
    emit();
  };

  const applyFontSize = (size) => {
    if (!size) return;
    restoreSelection();
    const sel = window.getSelection();
    if (!sel?.rangeCount || sel.isCollapsed) return;
    const range = sel.getRangeAt(0);
    const span = document.createElement('span');
    span.style.fontSize = size;
    try {
      range.surroundContents(span);
    } catch {
      span.appendChild(range.extractContents());
      range.insertNode(span);
    }
    sel.removeAllRanges();
    const next = document.createRange();
    next.selectNodeContents(span);
    sel.addRange(next);
    saveSelection();
    emit();
  };

  const insertImages = async (files) => {
    const images = [...files].filter((f) => f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name));
    if (!images.length) return;
    setError('');
    let done = 0;
    for (const file of images) {
      setUploading(`Uploading photo ${done + 1} of ${images.length}…`);
      try {
        const data = await uploadImageData(file, folder); // → Settings default image storage
        // No file-name captions/alt text: the author writes the caption in the figure
        // (it becomes the image's alt text for screen readers when the post is saved).
        insertHtml(
          `<figure class="rich-image align-center size-large" contenteditable="false">` +
          `<img src="${escapeHtml(data.url)}" alt="">` +
          `<figcaption contenteditable="true" data-placeholder="Write a caption…"></figcaption></figure><p><br></p>`
        );
        done++;
      } catch (err) {
        setError(apiError(err, 'Photo upload failed. Please try again.'));
      }
    }
    setUploading('');
  };

  const openDialog = (kind, extra = {}) => {
    saveSelection(); // the modal takes focus; restore the caret on insert
    setDialog({ kind, value: '', rows: 3, cols: 3, error: '', ...extra });
  };
  const insertVideo = () => openDialog('video');
  const insertLink = () => openDialog('link');
  const insertTable = () => openDialog('table');

  const submitDialog = (e) => {
    e.preventDefault();
    if (!dialog) return;
    const fail = (error) => setDialog((d) => ({ ...d, error }));
    const value = String(dialog.value || '').trim();

    if (dialog.kind === 'video') {
      const embed = videoEmbedUrl(value);
      if (!embed) return fail('That link is not a recognised YouTube, Vimeo or Facebook video.');
      setDialog(null);
      setError('');
      insertHtml(
        `<figure class="rich-video align-center size-large" contenteditable="false">` +
        `<iframe src="${escapeHtml(embed)}" title="Embedded video" allowfullscreen="allowfullscreen"></iframe>` +
        `<figcaption contenteditable="true"></figcaption></figure><p><br></p>`
      );
    } else if (dialog.kind === 'link') {
      if (!/^(https?:\/\/|mailto:|tel:|\/(?!\/)|#)/i.test(value)) {
        return fail('Links must start with https:// (or / for a page on this site).');
      }
      setDialog(null);
      setError('');
      restoreSelection();
      const sel = window.getSelection();
      if (sel?.isCollapsed) insertHtml(`<a href="${escapeHtml(value)}">${escapeHtml(value)}</a>&nbsp;`);
      else exec('createLink', value);
    } else if (dialog.kind === 'table') {
      const rows = Math.min(12, Math.max(1, parseInt(dialog.rows, 10) || 0));
      const cols = Math.min(12, Math.max(1, parseInt(dialog.cols, 10) || 0));
      if (!rows || !cols) return fail('Rows and columns must be between 1 and 12.');
      setDialog(null);
      const head = `<tr>${'<th>Heading</th>'.repeat(cols)}</tr>`;
      const body = `<tr>${'<td>Text</td>'.repeat(cols)}</tr>`.repeat(Math.max(0, rows - 1));
      insertHtml(`<figure class="rich-table"><table><thead>${head}</thead><tbody>${body}</tbody></table><figcaption></figcaption></figure><p><br></p>`);
    } else if (dialog.kind === 'caption') {
      if (!selected) return setDialog(null);
      let caption = selected.querySelector('figcaption');
      if (!caption) {
        caption = document.createElement('figcaption');
        selected.appendChild(caption);
      }
      caption.textContent = value;
      setDialog(null);
      emit();
    }
    return undefined;
  };

  const onPaste = (e) => {
    if (disabled) return;
    const files = [...(e.clipboardData?.files || [])];
    if (files.some((f) => f.type.startsWith('image/'))) {
      e.preventDefault();
      insertImages(files);
      return;
    }
    const text = e.clipboardData?.getData('text/plain')?.trim() || '';
    const embed = text && !/\s/.test(text) ? videoEmbedUrl(text) : '';
    if (embed) {
      e.preventDefault();
      insertHtml(`<figure class="rich-video align-center size-large" contenteditable="false"><iframe src="${escapeHtml(embed)}" title="Embedded video" allowfullscreen="allowfullscreen"></iframe><figcaption contenteditable="true"></figcaption></figure><p><br></p>`);
      return;
    }
    const html = e.clipboardData?.getData('text/html');
    if (html) {
      // Paste from Word / Google Docs, cleaned to the allowed formatting only
      e.preventDefault();
      insertHtml(sanitizeRichHtml(html));
    }
  };

  const onEditorClick = (e) => {
    const figure = e.target.closest?.('figure.rich-image, figure.rich-video');
    editorRef.current?.querySelectorAll('.rich-selected').forEach((n) => n.classList.remove('rich-selected'));
    if (figure && editorRef.current.contains(figure)) {
      figure.classList.add('rich-selected');
      setSelected(figure);
    } else setSelected(null);
  };

  const setFigureClass = (group, value) => {
    if (!selected) return;
    selected.className = selected.className
      .split(/\s+/)
      .filter((c) => c && !c.startsWith(`${group}-`))
      .concat(value)
      .join(' ');
    emit();
  };

  const editCaption = () => {
    if (!selected) return;
    openDialog('caption', { value: selected.querySelector('figcaption')?.textContent || '' });
  };

  const colorSwatches = (kind, colors, command) => (
    <div className="absolute left-0 top-full z-20 mt-1 flex w-56 max-w-[80vw] flex-wrap gap-1.5 rounded-lg border border-line/15 bg-surface p-2 shadow-lg">
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          title={c}
          aria-label={`${kind} colour ${c}`}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => { exec(command, c); setColorPanel(''); }}
          className="h-10 w-10 rounded-md border border-line/20"
          style={{ backgroundColor: c }}
        />
      ))}
      <label className="mt-1 flex w-full cursor-pointer items-center gap-2 text-xs text-muted">
        Custom
        <input
          type="color"
          className="h-10 w-12 cursor-pointer rounded-md border border-line/20 bg-transparent"
          onChange={(e) => { exec(command, e.target.value); setColorPanel(''); }}
        />
      </label>
      {kind === 'Highlight' && (
        <button type="button" className="min-h-10 w-full text-left text-xs text-muted hover:text-ink" onMouseDown={(e) => e.preventDefault()}
          onClick={() => { exec('hiliteColor', 'transparent'); setColorPanel(''); }}>
          Remove highlight
        </button>
      )}
    </div>
  );

  const selectCls = 'h-10 rounded-md border border-line/15 bg-surface px-2 text-[13px] text-body disabled:opacity-40';

  return (
    <div>
      {label && <span className="mb-1 block text-sm font-medium text-body">{label}</span>}
      <div className={cn('overflow-hidden rounded-xl border bg-surface', dragging ? 'border-orange-500' : 'border-line/15')}>
        {/* Toolbar */}
        <div className="sticky top-0 z-10 flex flex-wrap items-center gap-0.5 border-b border-line/10 bg-surface-2/80 px-2 py-1.5 backdrop-blur">
          <select aria-label="Paragraph style" className={selectCls} disabled={disabled} defaultValue="p"
            onChange={(e) => exec('formatBlock', e.target.value)}>
            <option value="p">Paragraph</option>
            <option value="h2">Heading</option>
            <option value="h3">Sub-heading</option>
            <option value="blockquote">Quote</option>
            <option value="pre">Code</option>
          </select>
          <select aria-label="Font size" className={selectCls} disabled={disabled} defaultValue=""
            onChange={(e) => { applyFontSize(e.target.value); e.target.value = ''; }}>
            <option value="">Size</option>
            {FONT_SIZES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
          <Divider />
          <ToolButton title="Bold (Ctrl+B)" disabled={disabled} onClick={() => exec('bold')}><FaBold /></ToolButton>
          <ToolButton title="Italic (Ctrl+I)" disabled={disabled} onClick={() => exec('italic')}><FaItalic /></ToolButton>
          <ToolButton title="Underline (Ctrl+U)" disabled={disabled} onClick={() => exec('underline')}><FaUnderline /></ToolButton>
          <ToolButton title="Strikethrough" disabled={disabled} onClick={() => exec('strikeThrough')}><FaStrikethrough /></ToolButton>
          <span className="relative">
            <ToolButton title="Text colour" disabled={disabled} onClick={() => setColorPanel(colorPanel === 'text' ? '' : 'text')}>
              <span className="font-bold leading-none">A<span className="mt-0.5 block h-1 rounded bg-red-500" /></span>
            </ToolButton>
            {colorPanel === 'text' && colorSwatches('Text', TEXT_COLORS, 'foreColor')}
          </span>
          <span className="relative">
            <ToolButton title="Highlight colour" disabled={disabled} onClick={() => setColorPanel(colorPanel === 'highlight' ? '' : 'highlight')}><FaHighlighter /></ToolButton>
            {colorPanel === 'highlight' && colorSwatches('Highlight', HIGHLIGHTS, 'hiliteColor')}
          </span>
          <Divider />
          <ToolButton title="Align left" disabled={disabled} onClick={() => exec('justifyLeft')}><FaAlignLeft /></ToolButton>
          <ToolButton title="Align centre" disabled={disabled} onClick={() => exec('justifyCenter')}><FaAlignCenter /></ToolButton>
          <ToolButton title="Align right" disabled={disabled} onClick={() => exec('justifyRight')}><FaAlignRight /></ToolButton>
          <ToolButton title="Justify" disabled={disabled} onClick={() => exec('justifyFull')}><FaAlignJustify /></ToolButton>
          <Divider />
          <ToolButton title="Bullet list" disabled={disabled} onClick={() => exec('insertUnorderedList')}><FaListUl /></ToolButton>
          <ToolButton title="Numbered list" disabled={disabled} onClick={() => exec('insertOrderedList')}><FaListOl /></ToolButton>
          <ToolButton title="Quote" disabled={disabled} onClick={() => exec('formatBlock', 'blockquote')}><FaQuoteRight /></ToolButton>
          <ToolButton title="Divider line" disabled={disabled} onClick={() => insertHtml('<hr><p><br></p>')}><FaMinus /></ToolButton>
          <Divider />
          <ToolButton title="Insert photo (uploads to default image storage)" disabled={disabled || Boolean(uploading)}
            onClick={() => { saveSelection(); fileRef.current?.click(); }}><FaImage /></ToolButton>
          <ToolButton title="Embed video (YouTube / Vimeo / Facebook)" disabled={disabled} onClick={insertVideo}><FaVideo /></ToolButton>
          <ToolButton title="Insert link (Ctrl+K)" disabled={disabled} onClick={insertLink}><FaLink /></ToolButton>
          <ToolButton title="Insert table" disabled={disabled} onClick={insertTable}><FaTable /></ToolButton>
          <Divider />
          <ToolButton title="Undo" disabled={disabled} onClick={() => exec('undo')}><FaUndo /></ToolButton>
          <ToolButton title="Redo" disabled={disabled} onClick={() => exec('redo')}><FaRedo /></ToolButton>
          <ToolButton title="Clear formatting" disabled={disabled} onClick={() => exec('removeFormat')}><FaEraser /></ToolButton>
          <input ref={fileRef} type="file" accept="image/*,.heic,.heif" multiple hidden
            onChange={(e) => { const files = [...e.target.files]; e.target.value = ''; insertImages(files); }} />
        </div>

        {/* Selected photo/video controls */}
        {selected && !disabled && (
          <div className="flex flex-wrap items-center gap-1.5 border-b border-line/10 bg-orange-500/5 px-3 py-2 text-xs text-muted">
            <span className="font-medium text-body">{selected.classList.contains('rich-video') ? 'Video:' : 'Photo:'}</span>
            {[['size-small', 'Small'], ['size-medium', 'Medium'], ['size-large', 'Large'], ['size-full', 'Full width']].map(([v, l]) => (
              <button key={v} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setFigureClass('size', v)}
                className="inline-flex min-h-10 items-center rounded-md border border-line/15 bg-surface px-3 py-1 hover:bg-line/10">{l}</button>
            ))}
            {[['align-left', 'Left'], ['align-center', 'Centre'], ['align-right', 'Right']].map(([v, l]) => (
              <button key={v} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setFigureClass('align', v)}
                className="inline-flex min-h-10 items-center rounded-md border border-line/15 bg-surface px-3 py-1 hover:bg-line/10">{l}</button>
            ))}
            <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={editCaption}
              className="inline-flex min-h-10 items-center rounded-md border border-line/15 bg-surface px-3 py-1 hover:bg-line/10">Caption</button>
            <button type="button" title="Remove" onMouseDown={(e) => e.preventDefault()}
              onClick={() => { selected.remove(); setSelected(null); emit(); }}
              className="flex min-h-10 items-center gap-1 rounded-md border border-red-500/30 bg-surface px-3 py-1 text-red-600 hover:bg-red-500/10 dark:text-red-400">
              <FaTrash /> Remove
            </button>
          </div>
        )}

        {/* Writing area */}
        <div
          ref={editorRef}
          role="textbox"
          aria-multiline="true"
          aria-label={label || 'Post body'}
          contentEditable={!disabled}
          suppressContentEditableWarning
          data-placeholder={placeholder}
          className="rich-html rich-editor min-h-[380px] px-5 py-4 text-[15px] leading-7 text-body outline-none md:px-7"
          onInput={emit}
          onBlur={() => { saveSelection(); emit(); }}
          onKeyUp={saveSelection}
          onMouseUp={saveSelection}
          onClick={onEditorClick}
          onPaste={onPaste}
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (e.dataTransfer?.files?.length) insertImages(e.dataTransfer.files);
          }}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
              e.preventDefault();
              insertLink();
            }
          }}
        />

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-line/10 px-4 py-2 text-xs text-subtle">
          <span>{words} word{words === 1 ? '' : 's'}</span>
          <span>Tip: drag photos in, paste a photo, or paste a YouTube link to embed it.</span>
          {uploading && <span className="font-medium text-orange-700 dark:text-orange-400">{uploading}</span>}
          {error && <span className="font-medium text-red-600 dark:text-red-400">{error}</span>}
        </div>
      </div>

      <Modal
        open={Boolean(dialog)}
        onClose={() => setDialog(null)}
        title={{ link: 'Insert link', video: 'Embed video', table: 'Insert table', caption: 'Caption' }[dialog?.kind] || ''}
        footer={
          <>
            <Button variant="secondary" onClick={() => setDialog(null)}>Cancel</Button>
            <Button type="submit" form="rich-editor-dialog">
              {dialog?.kind === 'caption' ? 'Save caption' : 'Insert'}
            </Button>
          </>
        }
      >
        {dialog && (
          <form id="rich-editor-dialog" onSubmit={submitDialog} noValidate>
            {dialog.kind === 'table' ? (
              <div className="grid grid-cols-2 gap-3">
                {[
                  ['rows', 'Rows (1–12)'],
                  ['cols', 'Columns (1–12)'],
                ].map(([key, label]) => (
                  <label key={key} className="block text-sm font-medium text-body">
                    {label}
                    <input
                      type="number"
                      min="1"
                      max="12"
                      inputMode="numeric"
                      value={dialog[key]}
                      autoFocus={key === 'rows'}
                      onChange={(e) => setDialog((d) => ({ ...d, [key]: e.target.value, error: '' }))}
                      className="mt-1 h-11 w-full rounded-lg border border-line/20 bg-surface px-3 text-sm text-ink focus:border-orange-500 focus:outline-none"
                    />
                  </label>
                ))}
              </div>
            ) : (
              <label className="block text-sm font-medium text-body">
                {dialog.kind === 'link' && 'Link address'}
                {dialog.kind === 'video' && 'YouTube, Vimeo or Facebook video link'}
                {dialog.kind === 'caption' && 'Caption (leave empty for none)'}
                <input
                  type="text"
                  inputMode={dialog.kind === 'caption' ? 'text' : 'url'}
                  autoFocus
                  value={dialog.value}
                  placeholder={dialog.kind === 'link' ? 'https://… or /news/…' : dialog.kind === 'video' ? 'https://www.youtube.com/watch?v=…' : 'Write a caption…'}
                  aria-invalid={Boolean(dialog.error)}
                  onChange={(e) => setDialog((d) => ({ ...d, value: e.target.value, error: '' }))}
                  className="mt-1 h-11 w-full rounded-lg border border-line/20 bg-surface px-3 text-sm text-ink placeholder:text-faint focus:border-orange-500 focus:outline-none"
                />
              </label>
            )}
            {dialog.error && (
              <p role="alert" className="mt-2 text-sm font-medium text-red-600 dark:text-red-400">{dialog.error}</p>
            )}
          </form>
        )}
      </Modal>
    </div>
  );
}
