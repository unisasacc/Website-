// Image storage settings (Dashboard → Settings → Image Storage).
// One default destination for every image upload: Cloudinary, Google Drive, or the cPanel server folder.
// Stored in MongoDB (Setting key `imageStorage`) so it can be changed anytime without a redeploy and
// travels with the database when the site moves from Vercel to cPanel.
// The Cloudinary API secret entered in the dashboard is encrypted (src/lib/secret-box.js) and never
// returned to the browser. An account saved here takes precedence over the CLOUDINARY_URL env fallback.
import connectDB from '@/lib/db';
import Setting from '@/models/Setting';
import { HttpError } from '@/server/http';
import { str } from '@/server/validate';
import { decryptSecret, encryptSecret } from '@/lib/secret-box';
import { isConnected as driveIsConnected, status as driveStatus } from '@/server/services/drive.service';

export const IMAGE_PROVIDERS = ['cloudinary', 'drive', 'cpanel'];
export const IMAGE_PROVIDER_LABELS = { cloudinary: 'Cloudinary', drive: 'Google Drive', cpanel: 'cPanel hosting' };
const SETTING_KEY = 'imageStorage';

// cPanel storage writes to this server's upload folder, which only exists as a persistent disk on
// cPanel-style hosting. On Vercel the filesystem is ephemeral, so the option is unavailable there.
export const cpanelAvailable = () => !process.env.VERCEL;
export const CPANEL_UNAVAILABLE_MESSAGE =
  'cPanel storage is not available while the website runs on Vercel. Choose Cloudinary or Google Drive for now — cPanel storage will work after the website moves to cPanel hosting.';

async function stored() {
  await connectDB();
  const doc = await Setting.findOne({ key: SETTING_KEY }).lean();
  return doc?.value && typeof doc.value === 'object' ? doc.value : {};
}

// CLOUDINARY_URL=cloudinary://<api_key>:<api_secret>@<cloud_name> → { cloudName, apiKey, apiSecret } or null
function envCloudinary() {
  const match = /^cloudinary:\/\/([^:]+):([^@]+)@(.+)$/.exec(process.env.CLOUDINARY_URL || '');
  if (!match) return null;
  return { apiKey: match[1], apiSecret: match[2], cloudName: match[3].replace(/\/+$/, '') };
}

// The Cloudinary account uploads should use: the dashboard-saved account first, then the env fallback.
// Returns { cloudName, apiKey, apiSecret, folder, source: 'settings' | 'env' } or null when neither is set.
export async function getCloudinaryConfig() {
  const value = await stored();
  const saved = value.cloudinary || {};
  const apiSecret = decryptSecret(saved.apiSecretEnc);
  if (saved.cloudName && saved.apiKey && apiSecret) {
    return {
      cloudName: saved.cloudName,
      apiKey: saved.apiKey,
      apiSecret,
      folder: saved.folder || process.env.CLOUDINARY_FOLDER || 'usacc',
      source: 'settings',
    };
  }
  const env = envCloudinary();
  if (env) return { ...env, folder: saved.folder || process.env.CLOUDINARY_FOLDER || 'usacc', source: 'env' };
  return null;
}

function fallbackProvider(cloudinaryConfigured) {
  if (cloudinaryConfigured) return 'cloudinary';
  return cpanelAvailable() ? 'cpanel' : 'cloudinary';
}

// The provider new image uploads go to. An explicit valid `target` (internal callers only) wins;
// otherwise the dashboard default; otherwise the previous behaviour (Cloudinary when configured,
// else this server's folder) so nothing changes before an admin saves the new settings.
export async function resolveImageProvider(target) {
  if (IMAGE_PROVIDERS.includes(target)) return target;
  const value = await stored();
  if (IMAGE_PROVIDERS.includes(value.defaultProvider)) return value.defaultProvider;
  return fallbackProvider(Boolean(await getCloudinaryConfig()));
}

async function providerStates(value) {
  const cloudinary = await getCloudinaryConfig();
  const driveConnected = await driveIsConnected();
  return {
    cloudinary: {
      configured: Boolean(cloudinary),
      source: cloudinary?.source || null,
      cloudName: cloudinary?.cloudName || value.cloudinary?.cloudName || '',
      apiKey: value.cloudinary?.apiKey || '',
      hasSecret: Boolean(decryptSecret(value.cloudinary?.apiSecretEnc)),
      folder: value.cloudinary?.folder || process.env.CLOUDINARY_FOLDER || 'usacc',
      envConfigured: Boolean(envCloudinary()),
    },
    drive: { connected: driveConnected },
    cpanel: { available: cpanelAvailable(), reason: cpanelAvailable() ? '' : CPANEL_UNAVAILABLE_MESSAGE },
  };
}

// Signed-in users (upload fields): just where images will go — no credentials or account details.
export async function imageStorageStatus() {
  const value = await stored();
  const providers = await providerStates(value);
  const defaultProvider = IMAGE_PROVIDERS.includes(value.defaultProvider)
    ? value.defaultProvider
    : fallbackProvider(providers.cloudinary.configured);
  const available =
    defaultProvider === 'cloudinary'
      ? providers.cloudinary.configured
      : defaultProvider === 'drive'
        ? providers.drive.connected
        : providers.cpanel.available;
  return { defaultProvider, label: IMAGE_PROVIDER_LABELS[defaultProvider], available };
}

// Admins (Settings page): the full picture, with the API secret reduced to a yes/no.
export async function getImageStorageSettings({ origin } = {}) {
  const value = await stored();
  const providers = await providerStates(value);
  const drive = await driveStatus({ origin }).catch(() => ({ configured: false, connected: providers.drive.connected }));
  return {
    defaultProvider: IMAGE_PROVIDERS.includes(value.defaultProvider)
      ? value.defaultProvider
      : fallbackProvider(providers.cloudinary.configured),
    saved: IMAGE_PROVIDERS.includes(value.defaultProvider),
    providers: {
      ...providers,
      drive: {
        connected: drive.connected,
        configured: drive.configured,
        accountEmail: drive.account?.email || '',
        folderName: drive.folderName || '',
        folderUrl: drive.folderUrl || '',
      },
    },
  };
}

const CLOUD_NAME = /^[a-z0-9][a-z0-9_-]*$/i;
const FOLDER_PATH = /^[a-z0-9][a-z0-9/_-]*$/i;

// PUT /api/image-storage (admin): { defaultProvider, cloudinary: { cloudName, apiKey, apiSecret?, folder },
// clearCloudinary? }. An empty apiSecret keeps the saved one; clearCloudinary removes the saved account
// (the CLOUDINARY_URL env fallback, if any, then applies again).
export async function saveImageStorageSettings(input = {}, { userId, origin } = {}) {
  const current = await stored();
  const defaultProvider = str(input.defaultProvider, 20);
  if (!IMAGE_PROVIDERS.includes(defaultProvider)) {
    throw new HttpError(400, 'Choose where images are saved: Cloudinary, Google Drive or cPanel hosting.');
  }
  if (defaultProvider === 'cpanel' && !cpanelAvailable()) throw new HttpError(400, CPANEL_UNAVAILABLE_MESSAGE);

  const incoming = input.cloudinary && typeof input.cloudinary === 'object' ? input.cloudinary : {};
  let cloudinary = current.cloudinary || {};
  if (input.clearCloudinary) {
    cloudinary = {};
  } else if (incoming.cloudName !== undefined || incoming.apiKey !== undefined || incoming.apiSecret || incoming.folder !== undefined) {
    const cloudName = str(incoming.cloudName, 100);
    const apiKey = str(incoming.apiKey, 100);
    const folder = str(incoming.folder, 120).replace(/^\/+|\/+$/g, '');
    if (cloudName && !CLOUD_NAME.test(cloudName)) throw new HttpError(400, 'The Cloudinary Cloud name looks wrong — copy it from cloudinary.com → Dashboard.');
    if (folder && !FOLDER_PATH.test(folder)) throw new HttpError(400, 'The Cloudinary folder may only contain letters, numbers, dashes, underscores and slashes.');
    const apiSecret = typeof incoming.apiSecret === 'string' ? incoming.apiSecret.trim() : '';
    cloudinary = {
      cloudName,
      apiKey,
      folder,
      apiSecretEnc: apiSecret ? encryptSecret(apiSecret) : cloudinary.apiSecretEnc || '',
    };
    const started = Boolean(cloudName || apiKey || apiSecret || cloudinary.apiSecretEnc);
    const complete = Boolean(cloudName && apiKey && decryptSecret(cloudinary.apiSecretEnc));
    if (started && !complete) {
      throw new HttpError(400, 'For your Cloudinary account, enter the Cloud name, API Key and API Secret (all three are on cloudinary.com → Dashboard).');
    }
  }

  const value = { defaultProvider, cloudinary };
  // The chosen default must actually work, so uploads never silently land nowhere.
  if (defaultProvider === 'cloudinary') {
    const savedSecret = decryptSecret(cloudinary.apiSecretEnc);
    const configured = Boolean((cloudinary.cloudName && cloudinary.apiKey && savedSecret) || envCloudinary());
    if (!configured) throw new HttpError(400, 'Enter your Cloudinary account details first, then choose Cloudinary as the default.');
  }
  if (defaultProvider === 'drive' && !(await driveIsConnected())) {
    throw new HttpError(400, 'Connect Google Drive first (Settings → Google Drive), then choose it as the default.');
  }

  await Setting.updateOne({ key: SETTING_KEY }, { $set: { value, updatedBy: userId } }, { upsert: true });
  return getImageStorageSettings({ origin });
}
