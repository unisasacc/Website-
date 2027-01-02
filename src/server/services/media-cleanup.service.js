// Orphan cleanup: when a gallery photo or news image is deleted/replaced, remove
// the stored file too (Cloudinary / Google Drive / cPanel uploads) using the
// metadata saved with it (publicId / driveId / path), falling back to parsing
// those out of the stored address for older records (news covers carry only a URL).
//
// Best-effort by design: cleanup failure never blocks or rolls back the main
// operation — it is logged and the file simply stays orphaned, as before.
// Safety rails:
//  - Drive files are deleted only when the site uploaded them itself
//    (DriveFile.owned) — a file someone shared by link is never touched.
//  - Cloudinary files only on the currently configured account.
//  - cPanel files only inside the uploads folder (locateUpload containment).
//  - Public site files (/news/…, /gallery/…), external links and MongoDB-byte
//    gallery photos have nothing external to delete.
// Callers must check the address is not still referenced elsewhere first.
import fs from 'node:fs/promises';
import { deleteImage as deleteCloudinaryImage } from '@/server/services/cloudinary.service';
import { getCloudinaryConfig } from '@/server/services/image-storage.service';
import { deleteDriveFile } from '@/server/services/drive.service';
import { locateUpload } from '@/server/services/upload.service';
import { driveIdFromSrc } from '@/lib/drive-link';

// https://res.cloudinary.com/<cloud>/image/upload/[transforms/][v123/]<publicId>.<ext>
export function cloudinaryRefFromUrl(src) {
  const m = /^https:\/\/res\.cloudinary\.com\/([^/]+)\/image\/upload\/(.+)$/i.exec(String(src || ''));
  if (!m) return null;
  const parts = m[2].split('/').filter(Boolean);
  // Drop transformation segments (w_800,c_fill…) and the version segment
  while (parts.length > 1 && (parts[0].includes(',') || /^[a-z]{1,3}_[^/]+$/.test(parts[0]) || /^v\d+$/.test(parts[0]))) parts.shift();
  const publicId = parts.join('/').replace(/\.[a-z0-9]+$/i, '');
  return publicId ? { cloudName: m[1], publicId } : null;
}

// One stored image { provider?, publicId?, driveId?, path?, src? } → true when the
// file was deleted (or there was nothing external to delete). Never throws.
export async function deleteStoredImage(item = {}) {
  const src = item.src || item.url || '';
  try {
    const cloudinary = item.publicId
      ? { publicId: item.publicId, cloudName: cloudinaryRefFromUrl(src)?.cloudName }
      : cloudinaryRefFromUrl(src);
    if (item.provider === 'cloudinary' || (!item.provider && cloudinary)) {
      if (!cloudinary?.publicId) return true;
      const config = await getCloudinaryConfig().catch(() => null);
      if (cloudinary.cloudName && config?.cloudName && cloudinary.cloudName.toLowerCase() !== config.cloudName.toLowerCase()) {
        console.info(`Orphan cleanup skipped: ${src} is on a previous Cloudinary account.`);
        return false;
      }
      const done = await deleteCloudinaryImage(cloudinary.publicId);
      if (!done) console.warn(`Orphan cleanup: Cloudinary delete failed for ${cloudinary.publicId}.`);
      return done;
    }
    const driveId = item.driveId || driveIdFromSrc(src);
    if (item.provider === 'drive' || (!item.provider && driveId)) {
      if (!driveId) return true;
      const done = await deleteDriveFile(driveId);
      if (!done) console.warn(`Orphan cleanup: Drive delete skipped/failed for file ${driveId} (not site-owned or not connected).`);
      return done;
    }
    const uploadPath = item.path || (src.startsWith('/uploads/') ? src : '');
    if (item.provider === 'cpanel' || (!item.provider && uploadPath)) {
      if (!uploadPath) return true;
      const located = await locateUpload(uploadPath.replace(/^\/uploads\//, '').split('/'));
      if (!located) return true; // already gone, or not a servable upload path
      await fs.unlink(located.file);
      return true;
    }
    return true; // folder / news / link / local public file — nothing external
  } catch (error) {
    console.warn('Orphan cleanup failed:', error.message);
    return false;
  }
}

export async function deleteStoredImages(items = []) {
  const seen = new Set();
  for (const item of items) {
    const key = item?.publicId || item?.driveId || item?.path || item?.src || '';
    if (!key || seen.has(key)) continue;
    seen.add(key);
    await deleteStoredImage(item);
  }
}
