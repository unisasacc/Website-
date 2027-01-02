// Cloudinary image storage. The account comes from Dashboard → Settings → Image Storage (the club's own
// account, secret encrypted in MongoDB) and takes precedence over the CLOUDINARY_URL env fallback
// (cloudinary://<api_key>:<api_secret>@<cloud_name>) — see image-storage.service.js.
// Uploaded photos are stored under <folder>/<section> in the media library and the page keeps the
// https://res.cloudinary.com/… address. Images uploaded to a previous account keep their old addresses.
// The SDK is loaded lazily so the site still runs where the package is missing.
import { HttpError } from '@/server/http';
import { getCloudinaryConfig } from '@/server/services/image-storage.service';

let sdkPromise;
async function sdk() {
  if (!sdkPromise) sdkPromise = import('cloudinary').then(({ v2 }) => v2);
  return sdkPromise;
}

// A client configured for the current account. Configured per call (not cached) so changing the
// account in Settings takes effect immediately, without a restart or redeploy.
async function client() {
  const config = await getCloudinaryConfig();
  if (!config) {
    throw new HttpError(400, 'Cloudinary is not set up yet. Enter your Cloudinary account in Dashboard → Settings → Image Storage.');
  }
  const cloudinary = await sdk();
  cloudinary.config({ cloud_name: config.cloudName, api_key: config.apiKey, api_secret: config.apiSecret, secure: true });
  return { cloudinary, folder: (config.folder || 'usacc').replace(/^\/+|\/+$/g, '') };
}

export async function cloudinaryEnabled() {
  return Boolean(await getCloudinaryConfig());
}

// Image bytes → { url, publicId, width, height, size }
// With `publicId` (image migration) the picture lands at exactly that address and may
// overwrite itself, so re-running a migration never creates duplicates.
export async function uploadImageBuffer(buffer, { folder = 'general', publicId = '', overwrite = false } = {}) {
  const { cloudinary, folder: rootFolder } = await client();
  const result = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      publicId
        ? { public_id: publicId, resource_type: 'image', unique_filename: false, overwrite, invalidate: overwrite }
        : { folder: `${rootFolder}/${folder}`, resource_type: 'image', unique_filename: true, overwrite: false },
      (error, res) => (error ? reject(error) : resolve(res))
    );
    stream.end(buffer);
  });
  return { url: result.secure_url, publicId: result.public_id, width: result.width, height: result.height, size: result.bytes };
}

// Remove an uploaded image by its public id (best effort). Note: this uses the currently configured
// account, so images uploaded to a previous account are not deleted here.
export async function deleteImage(publicId) {
  if (!publicId) return false;
  try {
    const { cloudinary } = await client();
    const res = await cloudinary.uploader.destroy(publicId, { resource_type: 'image' }).catch(() => null);
    return res?.result === 'ok';
  } catch {
    return false;
  }
}
