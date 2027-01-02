'use client';
import { useEffect, useState } from 'react';
import { FaCheckCircle, FaCloud, FaExternalLinkAlt, FaGoogleDrive, FaImages, FaPlug, FaServer, FaUnlink } from 'react-icons/fa';
import { apiSecure, apiError } from '@/lib/api-client';
import { cn } from '@/lib/utils';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Alert from '@/components/ui/Alert';
import { FormSkeleton } from '@/components/loading/PageSkeletons';

const inputClass =
  'w-full rounded-lg border border-line/20 bg-surface px-3 py-2 text-sm text-ink placeholder-faint focus:border-primary-500 focus:outline-none disabled:opacity-60';

const PROVIDERS = [
  {
    value: 'cloudinary',
    label: 'Cloudinary',
    icon: FaCloud,
    blurb: 'Images are saved in your Cloudinary account and served from its CDN. Best while the site is on Vercel.',
  },
  {
    value: 'drive',
    label: 'Google Drive',
    icon: FaGoogleDrive,
    blurb: 'Images are saved in the club’s Google Drive folder and shown on the site from there.',
  },
  {
    value: 'cpanel',
    label: 'cPanel hosting',
    icon: FaServer,
    blurb: 'Images are saved in the upload folder on the cPanel server itself.',
  },
];

// Dashboard → Settings → Image Storage: one default destination for every image upload.
// The Cloudinary account entered here replaces the old one for new uploads; images already uploaded
// to the previous account keep their addresses and stay there.
export default function ImageStorageSettings() {
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState({ type: '', message: '' });

  useEffect(() => {
    apiSecure
      .get('/image-storage')
      .then((res) => {
        setData(res.data.data);
        setForm({
          defaultProvider: res.data.data.defaultProvider,
          cloudName: res.data.data.providers.cloudinary.cloudName || '',
          apiKey: res.data.data.providers.cloudinary.apiKey || '',
          apiSecret: '',
          folder: res.data.data.providers.cloudinary.folder || 'usacc',
        });
      })
      .catch((err) => setStatus({ type: 'error', message: apiError(err, 'Could not load the image storage settings.') }));
  }, []);

  const save = async (extra = {}) => {
    setSaving(true);
    setStatus({ type: '', message: '' });
    try {
      const res = await apiSecure.put('/image-storage', {
        defaultProvider: form.defaultProvider,
        cloudinary: {
          cloudName: form.cloudName.trim(),
          apiKey: form.apiKey.trim(),
          apiSecret: form.apiSecret.trim(),
          folder: form.folder.trim(),
        },
        ...extra,
      });
      setData(res.data.data);
      setForm((f) => ({ ...f, defaultProvider: res.data.data.defaultProvider, apiSecret: '' }));
      setStatus({ type: 'success', message: res.data.message || 'Image storage saved.' });
    } catch (err) {
      setStatus({ type: 'error', message: apiError(err, 'Could not save the image storage settings.') });
    } finally {
      setSaving(false);
    }
  };

  const providers = data?.providers;
  const cloudinary = providers?.cloudinary;
  const drive = providers?.drive;
  const cpanel = providers?.cpanel;
  const unavailable = (value) =>
    (value === 'cpanel' && !cpanel?.available) || (value === 'drive' && !drive?.connected) || (value === 'cloudinary' && !cloudinary?.configured && !form?.cloudName);

  return (
    <div id="image-storage" className="scroll-mt-24">
      <Card className="p-0">
        <div className="flex items-start gap-3 border-b border-line/10 px-5 py-4">
          <span className="rounded-lg bg-primary-50 p-2.5 text-primary-600 dark:bg-primary-500/15 dark:text-primary-300">
            <FaImages />
          </span>
          <div>
            <h2 className="text-base">Image Storage</h2>
            <p className="mt-0.5 text-sm text-subtle">
              Where every uploaded image is saved. Pick one default — it applies to news, gallery, executives, alumni and profile photos, and you can change it anytime.
            </p>
          </div>
        </div>

        <div className="space-y-6 px-5 py-5">
          {!data || !form ? (
            status.message ? (
              <Alert type="error">{status.message}</Alert>
            ) : (
              <FormSkeleton cards={1} />
            )
          ) : (
            <>
              <div>
                <p className="mb-2 text-sm font-medium text-body">Default storage for new images</p>
                <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Default image storage">
                  {PROVIDERS.map(({ value, label, icon: Icon, blurb }) => {
                    const off = value === 'cpanel' && !cpanel.available;
                    const selected = form.defaultProvider === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        disabled={saving || off}
                        onClick={() => setForm((f) => ({ ...f, defaultProvider: value }))}
                        className={cn(
                          'rounded-xl border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60',
                          selected ? 'border-primary-500 bg-primary-50 ring-1 ring-primary-500/40 dark:bg-primary-500/10' : 'border-line/15 bg-canvas hover:border-primary-500/60'
                        )}
                      >
                        <span className="flex items-center gap-2 font-semibold text-ink">
                          <Icon aria-hidden className={value === 'drive' ? 'text-green-600 dark:text-green-400' : 'text-primary-600 dark:text-primary-400'} />
                          {label}
                          {selected && <FaCheckCircle aria-hidden className="ml-auto text-primary-600 dark:text-primary-400" />}
                        </span>
                        <span className="mt-1.5 block text-xs leading-relaxed text-subtle">{blurb}</span>
                        {value === 'cloudinary' && (
                          <span className="mt-2 block text-xs font-medium text-body">
                            {cloudinary.configured
                              ? cloudinary.source === 'settings'
                                ? `Your account: ${cloudinary.cloudName}`
                                : 'Old account from server settings (fallback)'
                              : 'Not set up yet — enter your account below'}
                          </span>
                        )}
                        {value === 'drive' && (
                          <span className="mt-2 block text-xs font-medium text-body">
                            {drive.connected ? `Connected${drive.accountEmail ? ` — ${drive.accountEmail}` : ''}` : 'Not connected yet'}
                          </span>
                        )}
                        {value === 'cpanel' && (
                          <span className="mt-2 block text-xs font-medium text-body">
                            {cpanel.available ? 'Available on this server' : 'Unavailable on Vercel — works after moving to cPanel'}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
                {unavailable(form.defaultProvider) && form.defaultProvider === 'drive' && (
                  <p className="mt-2 text-xs text-amber-700 dark:text-amber-300">Connect Google Drive below first, then save.</p>
                )}
                {!cpanel.available && <p className="mt-2 text-xs text-subtle">{cpanel.reason}</p>}
              </div>

              <div className="rounded-xl border border-line/10 bg-canvas p-4">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <FaCloud aria-hidden className="text-primary-600 dark:text-primary-400" /> Your Cloudinary account
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-subtle">
                  From <a href="https://cloudinary.com/console" target="_blank" rel="noopener noreferrer" className="text-primary-600 hover:underline dark:text-primary-400">cloudinary.com → Dashboard</a>:
                  copy the Cloud name, API Key and API Secret. The secret is stored encrypted and never shown again.
                  {cloudinary.envConfigured && cloudinary.source !== 'settings' && (
                    <> Right now uploads still use the old account from the server settings — saving your account here replaces it for new uploads.</>
                  )}{' '}
                  Images already uploaded to the previous account stay there and keep showing, so don’t delete that account unless those images are migrated.
                </p>
                <div className="mt-3 grid gap-4 sm:grid-cols-2">
                  <label className="block text-sm">
                    <span className="mb-1 block font-medium text-body">Cloud name</span>
                    <input value={form.cloudName} onChange={(e) => setForm((f) => ({ ...f, cloudName: e.target.value }))} placeholder="e.g. dxxxxxxxx" className={inputClass} autoComplete="off" disabled={saving} />
                  </label>
                  <label className="block text-sm">
                    <span className="mb-1 block font-medium text-body">API Key</span>
                    <input value={form.apiKey} onChange={(e) => setForm((f) => ({ ...f, apiKey: e.target.value }))} placeholder="123456789012345" className={inputClass} autoComplete="off" disabled={saving} />
                  </label>
                  <label className="block text-sm">
                    <span className="mb-1 block font-medium text-body">API Secret</span>
                    <input
                      type="password"
                      value={form.apiSecret}
                      onChange={(e) => setForm((f) => ({ ...f, apiSecret: e.target.value }))}
                      placeholder={cloudinary.hasSecret ? 'Saved — leave empty to keep it' : 'Paste the API Secret'}
                      className={inputClass}
                      autoComplete="new-password"
                      disabled={saving}
                    />
                  </label>
                  <label className="block text-sm">
                    <span className="mb-1 block font-medium text-body">Folder (optional)</span>
                    <input value={form.folder} onChange={(e) => setForm((f) => ({ ...f, folder: e.target.value }))} placeholder="usacc" className={inputClass} autoComplete="off" disabled={saving} />
                  </label>
                </div>
                {cloudinary.source === 'settings' && (
                  <button
                    type="button"
                    onClick={() => save({ clearCloudinary: true })}
                    disabled={saving}
                    className="mt-3 text-xs text-subtle hover:text-red-600 disabled:opacity-60"
                  >
                    Remove my saved Cloudinary account{cloudinary.envConfigured ? ' (the old server account becomes the fallback again)' : ''}
                  </button>
                )}
              </div>

              <div className="rounded-xl border border-line/10 bg-canvas p-4">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
                  <FaGoogleDrive aria-hidden className="text-green-600 dark:text-green-400" /> Google Drive
                </h3>
                <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                  <p className="min-w-0 text-sm text-subtle">
                    {drive.connected ? (
                      <>
                        Connected{drive.accountEmail ? ` — ${drive.accountEmail}` : ''}. Images go into the folder “{drive.folderName || 'SACC Website'}” in this Drive.
                      </>
                    ) : drive.configured ? (
                      'Credentials saved — click Connect and allow access. That’s all; no tokens to copy.'
                    ) : (
                      'One-time setup in the Google Drive section below, then one Connect click here.'
                    )}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {drive.folderUrl && (
                      <Button size="sm" variant="secondary" href={drive.folderUrl} target="_blank" rel="noopener noreferrer">
                        <FaExternalLinkAlt /> Open folder
                      </Button>
                    )}
                    {drive.configured ? (
                      <a
                        href="/api/drive/connect"
                        className="inline-flex items-center gap-2 rounded-lg bg-primary-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-700"
                      >
                        <FaPlug aria-hidden /> {drive.connected ? 'Reconnect Google Drive' : 'Connect Google Drive'}
                      </a>
                    ) : (
                      <a href="#google-drive" className="inline-flex items-center gap-2 rounded-lg bg-primary-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-primary-700">
                        <FaUnlink aria-hidden /> Set up Google Drive
                      </a>
                    )}
                  </div>
                </div>
              </div>

              <Alert type={status.type || 'info'}>{status.message}</Alert>
            </>
          )}
        </div>

        {data && form && (
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line/10 px-5 py-3">
            <Button onClick={() => save()} disabled={saving}>
              {saving ? 'Saving…' : 'Save image storage'}
            </Button>
          </div>
        )}
      </Card>
    </div>
  );
}
