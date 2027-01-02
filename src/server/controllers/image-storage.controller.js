import { ok, readJson } from '@/server/http';
import { siteOrigin } from '@/server/services/drive.service';
import * as imageStorage from '@/server/services/image-storage.service';

// GET /api/image-storage — admins get the full settings (secret never included);
// other signed-in users only learn where their uploads will go.
export async function show({ req, session }) {
  if (session?.role === 'admin') return ok(await imageStorage.getImageStorageSettings({ origin: siteOrigin(req) }));
  return ok(await imageStorage.imageStorageStatus());
}

// PUT /api/image-storage (admin) — default destination + the club's own Cloudinary account
export async function update({ req, session }) {
  const saved = await imageStorage.saveImageStorageSettings(await readJson(req), { userId: session._id, origin: siteOrigin(req) });
  return ok(saved, 'Image storage saved.');
}
