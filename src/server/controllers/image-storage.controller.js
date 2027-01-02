import { ok, readJson } from '@/server/http';
import { siteOrigin } from '@/server/services/drive.service';
import * as imageStorage from '@/server/services/image-storage.service';
import { migrateOldImages, scanOldImages } from '@/server/services/image-migration.service';

// GET /api/image-storage — imageStorage.view gets the full settings (secret never included);
// other signed-in users only learn where their uploads will go.
export async function show({ req, session }) {
  if (session?.can?.('imageStorage.view')) return ok(await imageStorage.getImageStorageSettings({ origin: siteOrigin(req) }));
  return ok(await imageStorage.imageStorageStatus());
}

// PUT /api/image-storage (imageStorage.edit) — default destination + the club's own Cloudinary account
export async function update({ req, session }) {
  const saved = await imageStorage.saveImageStorageSettings(await readJson(req), { userId: session._id, origin: siteOrigin(req) });
  return ok(saved, 'Image storage saved.');
}

// POST /api/image-storage/migrate (imageStorage.migrate) — { mode: 'scan' } reports old-image counts by
// source and changes nothing; { mode: 'run', batch } copies one batch to the saved
// Cloudinary account and replaces the stored links. Repeat until remaining is 0.
export async function migrate({ req, session }) {
  const body = await readJson(req).catch(() => ({}));
  if (body.mode === 'scan') return ok(await scanOldImages(), 'Scan complete — nothing was changed.');
  const result = await migrateOldImages({ origin: siteOrigin(req), userId: session._id, batch: body.batch });
  return ok(result, result.remaining ? 'Batch done — keep going.' : 'Migration complete.');
}
