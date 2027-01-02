'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FaArrowLeft, FaChevronDown, FaExternalLinkAlt } from 'react-icons/fa';
import { apiSecure, apiError } from '@/lib/api-client';
import useAuth from '@/hooks/useAuth';
import { guestsToText } from '@/lib/news-format';
import { blocksToHtml } from '@/lib/rich-html';
import { newsCategories, UPCOMING } from '@/data/news-categories';
import { slugify } from '@/lib/utils';
import EntityForm, { setPath } from '@/components/forms/EntityForm';
import MediaEditor from '@/components/forms/MediaEditor';
import RichEditor from '@/components/forms/RichEditor';
import PageTitle from '@/components/dashboard/PageTitle';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Alert from '@/components/ui/Alert';
import { FormSkeleton } from '@/components/loading/PageSkeletons';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { toast } from '@/lib/toast';

const CATEGORY_OPTIONS = newsCategories.filter((c) => c.key !== UPCOMING).map((c) => ({ value: c.key, label: c.label }));

const NEW_POST = {
  title: '', slug: '', excerpt: '', cover: '', tags: '', featured: false,
  type: 'event', status: 'published', category: CATEGORY_OPTIONS[0].value,
  date: new Date().toISOString().slice(0, 10),
  author: { name: 'University of South Asia', role: 'Official Page', verified: true },
  bodyHtml: '',
  media: [],
  event: { date: new Date().toISOString().slice(0, 10), time: '', venue: '', organizer: '', guestsText: '', participants: {}, link: {} },
};

// Stored post → editor state (body blocks become editor HTML, guests become editable text)
function toForm(post) {
  return {
    ...NEW_POST,
    ...post,
    tags: (post.tags || []).join(', '),
    bodyHtml: blocksToHtml(post.body || []),
    media: Array.isArray(post.media) ? post.media : [],
    event: { ...NEW_POST.event, ...(post.event || {}), guestsText: guestsToText(post.event?.guests || []) },
  };
}

const MAIN_FIELDS = [
  { name: 'title', label: 'Title', required: true, full: true },
  { name: 'excerpt', label: 'Summary', type: 'textarea', rows: 2, help: 'Shown on cards and as the subtitle.' },
];

const SIDE_FIELDS = [
  { name: 'status', label: 'Status', type: 'select', options: [{ value: 'published', label: 'Published' }, { value: 'draft', label: 'Draft (hidden)' }] },
  { name: 'type', label: 'Layout', type: 'select', options: [{ value: 'event', label: 'Event' }, { value: 'article', label: 'Article' }] },
  { name: 'category', label: 'Category', type: 'select', options: CATEGORY_OPTIONS, full: true },
  { name: 'date', label: 'Publish date', type: 'date', required: true },
  { name: 'slug', label: 'URL slug', placeholder: 'auto from title' },
  { name: 'cover', label: 'Cover image', type: 'image', folder: 'news', aspect: 'wide', required: true, drive: true, placeholder: '/news/photo.jpg or https://…', help: 'Upload a photo or paste a link. Wide photos (16:9) look best.' },
  { name: 'tags', label: 'Tags', type: 'list', full: true, placeholder: 'CSE, Seminar' },
  { name: 'featured', label: 'Featured at the top of /news', type: 'checkbox', full: true },
  { type: 'heading', label: 'Author' },
  { name: 'author.name', label: 'Name' },
  { name: 'author.role', label: 'Role' },
  { name: 'author.verified', label: 'Verified badge', type: 'checkbox' },
];

const EVENT_FIELDS = [
  { name: 'event.date', label: 'Event date', type: 'date', required: true },
  { name: 'event.time', label: 'Time', placeholder: '11:00 AM' },
  { name: 'event.venue', label: 'Venue', placeholder: 'University Auditorium' },
  { name: 'event.organizer', label: 'Organizer' },
  { name: 'event.participants.registered', label: 'Registered', type: 'number', help: 'Optional seats bar' },
  { name: 'event.participants.capacity', label: 'Capacity', type: 'number' },
  { name: 'event.link.label', label: 'Button label', placeholder: 'View Facebook Post' },
  { name: 'event.link.href', label: 'Button link', type: 'url', placeholder: 'https://facebook.com/…' },
  {
    name: 'event.guestsText',
    label: 'Honorable guests',
    type: 'textarea',
    rows: 5,
    placeholder: 'Chief Guest | Prof. Dr. M. A. Wadud Mondal | Vice Chancellor, University of South Asia\nSpeakers | Engr. Tania Noor | Department of ICT',
    help: 'One person per line: Group | Name | Title',
  },
];

export default function NewsEditor({ id }) {
  const router = useRouter();
  const { can } = useAuth();
  const isNew = !id;
  const [values, setValues] = useState(isNew ? NEW_POST : null);
  const [loadError, setLoadError] = useState('');
  const [status, setStatus] = useState({ type: '', message: '' });
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [uploading, setUploading] = useState(false); // photos / videos still uploading → saving waits
  const [editorBusy, setEditorBusy] = useState(false); // inline photo uploading in the editor
  const [mediaOpen, setMediaOpen] = useState(false); // Photos & videos gallery card: closed by default

  // Keep the gallery card open while uploads run inside it, so progress stays visible
  useEffect(() => { if (uploading) setMediaOpen(true); }, [uploading]);
  const setMedia = useCallback((update) => setValues((s) => ({ ...s, media: typeof update === 'function' ? update(s.media || []) : update })), []);

  useEffect(() => {
    if (isNew) return;
    apiSecure
      .get(`/news/${id}`)
      .then((res) => setValues(toForm(res.data.data)))
      .catch((err) => setLoadError(apiError(err, 'Could not load this post.')));
  }, [id, isNew]);

  if (loadError) return <Alert type="error">{loadError}</Alert>;
  if (!values) return <FormSkeleton cards={3} />;

  const onChange = (name, value) => setValues((s) => setPath(s, name, value));

  const save = async (e) => {
    e.preventDefault();
    if (uploading || editorBusy) {
      setStatus({ type: 'error', message: 'Wait until the photos and videos finish uploading, then save.' });
      return;
    }
    setSaving(true);
    setStatus({ type: '', message: '' });
    const { event, ...rest } = values;
    const payload = { ...rest, ...(values.type === 'event' && { event }) };
    try {
      if (isNew) {
        const res = await apiSecure.post('/news', payload);
        toast.success(res.data.message || 'Post created.');
        router.replace(`/dashboard/news/${res.data.data._id}`);
        return;
      }
      const res = await apiSecure.patch(`/news/${id}`, payload);
      setValues(toForm(res.data.data));
      setStatus({ type: 'success', message: res.data.message });
      toast.success(res.data.message || 'Post saved.');
    } catch (err) {
      const message = apiError(err, 'Could not save the post.');
      setStatus({ type: 'error', message });
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setSaving(true);
    try {
      await apiSecure.delete(`/news/${id}`);
      router.replace('/dashboard/news');
    } catch (err) {
      setStatus({ type: 'error', message: apiError(err, 'Could not delete the post.') });
      setConfirmDelete(false);
      setSaving(false);
    }
  };

  const publicSlug = values.slug || slugify(values.title);
  // Action gating (server enforces the same permissions): create vs edit vs publish vs delete
  const canSave = isNew ? can('news.create') : can('news.edit');
  const wantsPublish = values.status === 'published';
  const publishBlocked = wantsPublish && !can('news.publish');
  // Same image as cover + inline + gallery is usually a mistake: warn (gallery copies of the
  // cover are also dropped on save by the server; inline copies are left to the author).
  const inlineSrcs = [...String(values.bodyHtml || '').matchAll(/<img[^>]+src="([^"]+)"/g)].map((m) => m[1]);
  const mediaSrcs = (values.media || []).filter((m) => m.kind === 'image').map((m) => m.src);
  const dupImages = [...new Set([values.cover, ...mediaSrcs, ...inlineSrcs].filter((src, i, all) => src && all.indexOf(src) !== i))];

  return (
    <form onSubmit={save}>
      <Link href="/dashboard/news" className="mb-4 inline-flex items-center gap-2 text-sm text-subtle hover:text-ink-2">
        <FaArrowLeft className="text-xs" /> All posts
      </Link>
      <PageTitle
        title={isNew ? 'New post' : 'Edit post'}
        description={isNew ? 'Create an article or event for the News page.' : `/news/${values.slug}`}
        actions={
          <>
            {!isNew && values.status === 'published' && (
              <Button variant="secondary" href={`/news/${publicSlug}`} target="_blank"><FaExternalLinkAlt /> View</Button>
            )}
            {!isNew && (can('news.delete') ? <Button variant="danger" onClick={() => setConfirmDelete(true)} disabled={saving}>Delete</Button> : <Button variant="danger" disabled title="You don’t have permission for this — ask an admin (Dashboard → Roles & Permissions).">Delete</Button>)}
            <Button type="submit" disabled={saving || uploading || editorBusy || !canSave || publishBlocked} title={!canSave ? 'You don’t have permission for this — ask an admin (Dashboard → Roles & Permissions).' : publishBlocked ? 'You can save drafts, but publishing needs the news.publish permission — ask an admin.' : undefined}>{saving ? 'Saving…' : uploading || editorBusy ? 'Uploading media…' : isNew ? 'Create post' : 'Save changes'}</Button>
          </>
        }
      />
      {dupImages.length > 0 && (
        <Alert type="warning" className="mb-4">The same image is used more than once in this post (cover / article / Photos &amp; videos). Gallery copies of the cover are removed on save; remove inline copies yourself if they are not intentional.</Alert>
      )}
      {publishBlocked && (
        <Alert type="warning" className="mb-4">This post is set to Published, but your role cannot publish — change Status to Draft to save, or ask an admin to grant news.publish.</Alert>
      )}

      <Alert type={status.type || 'info'} className="mb-4">{status.message}</Alert>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_360px]">
        <div className="space-y-6">
          <Card title="Content">
            <EntityForm fields={MAIN_FIELDS} values={values} onChange={onChange} disabled={saving} />
            <div className="mt-4">
              <RichEditor
                label={values.type === 'event' ? 'About the event' : 'Article body'}
                value={values.bodyHtml}
                onChange={(html) => onChange('bodyHtml', html)}
                onBusyChange={setEditorBusy}
                folder="news"
                disabled={saving}
                placeholder={values.type === 'event'
                  ? 'Write about the event… Add photos and videos anywhere with the toolbar.'
                  : 'Write the article… Add photos and videos anywhere with the toolbar.'}
              />
            </div>
          </Card>

          <Card className="p-0">
            {(() => {
              const media = values.media || [];
              const photos = media.filter((m) => m.kind !== 'video').length;
              const videos = media.length - photos;
              const count = [photos && `${photos} photo${photos === 1 ? '' : 's'}`, videos && `${videos} video${videos === 1 ? '' : 's'}`].filter(Boolean).join(' · ');
              return (
                <>
                  <button
                    type="button"
                    aria-expanded={mediaOpen}
                    aria-controls="post-media-panel"
                    onClick={() => { if (!uploading) setMediaOpen((o) => !o); }}
                    className="flex w-full items-center gap-3 p-4 text-left sm:p-5"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-medium">Photos &amp; videos</span>
                        {count && <span className="rounded-full bg-line/10 px-2 py-0.5 text-xs text-subtle">{count}</span>}
                        {uploading && <span className="rounded-full bg-line/10 px-2 py-0.5 text-xs text-subtle">Uploading…</span>}
                      </span>
                      <span className="mt-0.5 block text-sm text-subtle">Optional gallery under the post — inline photos and videos go in the editor above.</span>
                    </span>
                    <FaChevronDown aria-hidden className={`shrink-0 text-subtle transition-transform duration-300 ${mediaOpen ? 'rotate-180' : ''}`} />
                  </button>
                  <div
                    id="post-media-panel"
                    inert={!mediaOpen}
                    className={`grid transition-[grid-template-rows] duration-300 ease-in-out ${mediaOpen ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}
                  >
                    <div className="min-h-0 overflow-hidden">
                      <div className="px-4 pb-4 sm:px-5 sm:pb-5">
                        {/* Always mounted so collapsing never cancels uploads or loses state */}
                        <MediaEditor items={media} onChange={setMedia} onBusyChange={setUploading} onSetCover={(src) => onChange('cover', src)} disabled={saving} />
                      </div>
                    </div>
                  </div>
                </>
              );
            })()}
          </Card>

          {values.type === 'event' && (
            <Card title="Event details">
              <EntityForm fields={EVENT_FIELDS} values={values} onChange={onChange} disabled={saving} />
            </Card>
          )}
        </div>

        <div className="space-y-6 lg:sticky lg:top-6">
          <Card title="Settings">
            <EntityForm fields={SIDE_FIELDS} values={values} onChange={onChange} disabled={saving} />
          </Card>
          {values.cover && (
            <Card title="Cover preview">
              {/* eslint-disable-next-line @next/next/no-img-element -- preview of any URL the admin types */}
              <img src={values.cover} alt="" className="aspect-video w-full rounded-lg object-cover" />
            </Card>
          )}
        </div>
      </div>

      {/* Sticky save bar: save/delete stay reachable in the long editor */}
      <div className="sticky bottom-0 z-30 mt-6 flex flex-wrap items-center gap-3 rounded-t-card border border-line/10 bg-surface/95 px-4 py-3 shadow-[0_-8px_30px_-12px_rgb(0_0_0/0.25)] backdrop-blur">
        <span className="mr-auto min-w-0 truncate text-sm text-muted">
          {status.message || (isNew ? 'New post — not saved yet.' : `/news/${values.slug}`)}
        </span>
        {!isNew && values.status === 'published' && (
          <Button variant="secondary" href={`/news/${publicSlug}`} target="_blank"><FaExternalLinkAlt /> View</Button>
        )}
        <Button type="submit" disabled={saving || uploading || editorBusy || !canSave || publishBlocked} title={!canSave ? 'You don’t have permission for this — ask an admin (Dashboard → Roles & Permissions).' : publishBlocked ? 'You can save drafts, but publishing needs the news.publish permission — ask an admin.' : undefined}>
          {saving ? 'Saving…' : uploading || editorBusy ? 'Uploading media…' : isNew ? 'Create post' : 'Save changes'}
        </Button>
      </div>

      <ConfirmDialog
        open={confirmDelete}
        title="Delete post?"
        message={`“${values.title}” will be removed from the site permanently.`}
        confirmLabel="Delete"
        loading={saving}
        onConfirm={remove}
        onCancel={() => setConfirmDelete(false)}
      />
    </form>
  );
}
