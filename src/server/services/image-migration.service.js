// Dashboard → Settings → Image Storage → "Migrate old images to my Cloudinary".
//
// Scans every MongoDB collection for stored image addresses that are NOT on the Cloudinary
// account saved in Settings, copies each picture to that account, and only then replaces the
// old address everywhere it is stored (photo/cover/src fields, news media, settings content
// and URLs embedded in article text). A mapping row (ImageMigration) is kept for every old
// address as backup/audit. Nothing is deleted from the old location.
//
// Sources recognised: a previous Cloudinary account, Google Drive proxy addresses
// (/api/drive/file/<id>), cPanel uploads (/uploads/…), site files (/news/…, /executives/…),
// gallery photos still stored as bytes in MongoDB (/api/gallery/image/<id>), and external
// image links. Videos, documents and private uploads (membership photos, signatures — kept
// as bytes, never as addresses) are not touched.
//
// Safe to re-run: the Cloudinary public_id is derived from a hash of the old address, links
// are replaced only after a successful upload, and a failed picture keeps its old link and is
// reported. Work happens in batches so a request never runs into the hosting time limit.
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import net from 'node:net';
import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import connectDB from '@/lib/db';
import ImageMigration from '@/models/ImageMigration';
import { HttpError } from '@/server/http';
import { getCloudinaryConfig } from '@/server/services/image-storage.service';
import { uploadImageBuffer } from '@/server/services/cloudinary.service';
import { openFile as openDriveFile } from '@/server/services/drive.service';
import { locateUpload } from '@/server/services/upload.service';
import { encodeImage, sniffImage } from '@/lib/image-encode';
import { isPrivateIp, parsePublicHttpUrl } from '@/lib/url-safety';

const IMAGE_EXT = /\.(?:jpe?g|png|webp|gif|avif|svg)(?:[?#].*)?$/i;
const CLOUDINARY_URL = /^https?:\/\/res\.cloudinary\.com\/([^/]+)\/(image)\/upload\/[^\s"'<>)\]]+$/i;
const DRIVE_PROXY = /^(?:https?:\/\/[^/]+)?\/api\/drive\/file\/([\w-]+)(?:[?#].*)?$/;
const GALLERY_DB = /^\/api\/gallery\/image\/([a-f0-9]{24})(?:\/\d+)?(?:[?#].*)?$/i;
const UPLOADS = /^\/uploads\/[^\s"'<>)\]]+$/;
const LOCAL_FILE = /^\/(?!api\/|_next\/|uploads\/)[^\s"'<>)\]]+$/;
const HTTP_URL = /^https?:\/\/[^\s"'<>)\]]+$/i;
// Fields whose whole value is meant to be a picture, so an extension-less link still counts.
const IMAGE_FIELDS = new Set(['photo', 'cover', 'src', 'image', 'poster', 'thumbnail', 'avatar', 'picture']);
// Collections that never hold public image addresses (logs, the Drive registry, this mapping).
const SKIP_COLLECTIONS = /^(activitylogs|loginlogs|visitorlogs|drivefiles|imagemigrations|system\..*)$/;
// Settings documents holding credentials — never scanned or rewritten.
const SKIP_SETTING_KEYS = new Set(['imageStorage', 'googleDrive', 'email']);
const MAX_DOWNLOAD_BYTES = 30 * 1024 * 1024;
const CLOUDINARY_MAX_BYTES = 10 * 1024 * 1024; // free-plan image upload limit

// One stored string → { url, source } when it is (or contains) a migratable image address.
// `field` is the last path segment the string sits in, for extension-less picture fields.
function classify(value, field, targetCloud) {
  const url = value.trim();
  if (/\.(?:mp4|m4v|mov|webm|mkv|ogv|3gp|pdf)(?:[?#].*)?$/i.test(url)) return null; // videos/documents stay put
  const cloudinary = CLOUDINARY_URL.exec(url);
  if (cloudinary) {
    return cloudinary[1].toLowerCase() === String(targetCloud || '').toLowerCase()
      ? { url, source: 'already-new' }
      : { url, source: 'cloudinary-old', cloudName: cloudinary[1] };
  }
  if (DRIVE_PROXY.test(url)) return { url, source: 'drive' };
  if (GALLERY_DB.test(url)) return { url, source: 'gallery-db' };
  if (UPLOADS.test(url) && IMAGE_EXT.test(url)) return { url, source: 'uploads' };
  if (LOCAL_FILE.test(url) && IMAGE_EXT.test(url)) return { url, source: 'local' };
  if (HTTP_URL.test(url) && (IMAGE_EXT.test(url) || IMAGE_FIELDS.has(field))) {
    if (/youtube\.com|youtu\.be|facebook\.com|instagram\.com|linkedin\.com|github\.com/i.test(url) && !IMAGE_EXT.test(url)) return null;
    return { url, source: 'external' };
  }
  return null;
}

// Image addresses embedded inside a longer string (article text, markdown, HTML).
const EMBEDDED = /(?:https?:\/\/[^\s"'<>)\]]+|\/(?:api\/drive\/file|api\/gallery\/image|uploads)\/[^\s"'<>)\]]+|\/[a-z0-9][\w/-]*\.(?:jpe?g|png|webp|gif|avif|svg)(?:\?[^\s"'<>)\]]*)?)/gi;

function collectFromString(value, field, targetCloud, found, location) {
  const whole = classify(value, field, targetCloud);
  const hits = whole ? [whole] : [];
  if (!whole || whole.url !== value.trim()) {
    for (const match of value.matchAll(EMBEDDED)) {
      const hit = classify(match[0].replace(/[.,;]+$/, ''), '', targetCloud);
      if (hit) hits.push(hit);
    }
  }
  for (const hit of hits) {
    const row = found.get(hit.url) || { ...hit, occurrences: 0, locations: new Set() };
    row.occurrences += 1;
    row.locations.add(location);
    found.set(hit.url, row);
  }
}

function collectFromValue(value, field, targetCloud, found, location, depth = 0) {
  if (depth > 12 || value == null) return;
  if (typeof value === 'string') {
    if (value.length <= 200_000) collectFromString(value, field, targetCloud, found, location);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((item) => collectFromValue(item, field, targetCloud, found, location, depth + 1));
    return;
  }
  if (typeof value === 'object') {
    if (value instanceof Date || value._bsontype) return; // dates, ObjectIds, Buffers (private bytes)
    for (const [key, item] of Object.entries(value)) {
      if (value.kind === 'video' && (key === 'src' || key === 'driveId')) continue; // video files are not migrated
      collectFromValue(item, key, targetCloud, found, `${location.split('.')[0]}.${key}`, depth + 1);
    }
  }
}

async function scannableCollections() {
  const all = await mongoose.connection.db.listCollections().toArray();
  return all.map((c) => c.name).filter((name) => !SKIP_COLLECTIONS.test(name));
}

function skipDoc(collection, doc) {
  return collection === 'settings' && SKIP_SETTING_KEYS.has(doc.key);
}

// Every image address stored in MongoDB, grouped by address. Read-only.
async function scan(targetCloud) {
  const found = new Map();
  for (const name of await scannableCollections()) {
    const cursor = mongoose.connection.db.collection(name).find({}, { projection: { 'image.data': 0, 'photo.data': 0, 'signature.data': 0 } });
    for await (const doc of cursor) {
      if (skipDoc(name, doc)) continue;
      const { _id, ...rest } = doc;
      collectFromValue(rest, '', targetCloud, found, name);
    }
  }
  // Gallery photos kept as MongoDB bytes may have no stored address at all (src is computed).
  const gallery = mongoose.connection.db.collection('galleryphotos');
  const buffered = await gallery
    .find({ 'image.contentType': { $exists: true, $ne: '' }, deletedAt: { $exists: false } }, { projection: { _id: 1, version: 1, src: 1 } })
    .toArray()
    .catch(() => []);
  for (const doc of buffered) {
    if (doc.src && classify(doc.src, 'src', targetCloud)?.source !== 'gallery-db') continue;
    const url = `/api/gallery/image/${doc._id}/${doc.version || 1}`;
    if (!found.has(url)) found.set(url, { url, source: 'gallery-db', occurrences: 1, locations: new Set(['galleryphotos.image']) });
  }
  return found;
}

function summarise(found) {
  const bySource = {};
  let occurrences = 0;
  for (const row of found.values()) {
    bySource[row.source] = (bySource[row.source] || 0) + 1;
    occurrences += row.occurrences;
  }
  return { distinct: found.size, occurrences, bySource };
}

async function targetAccount() {
  const config = await getCloudinaryConfig();
  if (!config) throw new HttpError(400, 'Enter your Cloudinary account in Image Storage first, then migrate.');
  if (config.source !== 'settings') {
    throw new HttpError(400, 'Save your own Cloudinary account in Image Storage first — migration must not copy pictures back to the old server account.');
  }
  return config;
}

// Dry run: counts by source, changes nothing.
export async function scanOldImages() {
  await connectDB();
  const config = await targetAccount();
  const found = await scan(config.cloudName);
  const summary = summarise(found);
  const oldClouds = [...new Set([...found.values()].filter((r) => r.cloudName).map((r) => r.cloudName))];
  const done = await ImageMigration.countDocuments({ status: 'done' });
  return {
    cloudName: config.cloudName,
    folder: config.folder || 'usacc',
    ...summary,
    toMigrate: summary.distinct - (summary.bySource['already-new'] || 0),
    alreadyNew: summary.bySource['already-new'] || 0,
    oldCloudNames: oldClouds,
    previouslyMigrated: done,
    samples: [...found.values()].slice(0, 20).map((r) => ({ url: r.url, source: r.source, occurrences: r.occurrences })),
  };
}

// SSRF guard: a stored image address is untrusted input (anyone who could save a
// photo link could store one). Only public http(s) URLs are fetched, the host must
// resolve exclusively to public addresses, and every redirect hop is re-checked.
// (Residual risk: DNS could answer differently between check and connect — the
// fetch itself is the second resolution. Acceptable here because migration is
// admin-only and the response must still sniff as an image before anything is kept.)
async function assertPublicHost(url) {
  const parsed = parsePublicHttpUrl(url);
  if (!parsed) throw new Error('Blocked: image address is not a public http(s) URL.');
  const host = parsed.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host)) {
    if (isPrivateIp(host)) throw new Error('Blocked: image address points to a private IP.');
    return parsed;
  }
  const records = await dns.lookup(host, { all: true }).catch(() => []);
  if (!records.length) throw new Error('Image host could not be resolved.');
  if (records.some((r) => isPrivateIp(r.address))) throw new Error('Blocked: image host resolves to a private IP.');
  return parsed;
}

async function fetchBytes(url, origin) {
  let current = String(url);
  // The site's own origin (cPanel files reachable over HTTP) is the one exception:
  // it comes from the admin's own request host, and only same-origin paths are built.
  const ownOrigin = origin && current.startsWith(`${origin}/`);
  for (let hop = 0; hop <= 3; hop += 1) {
    if (!ownOrigin || hop > 0) await assertPublicHost(current);
    const res = await fetch(current, {
      redirect: 'manual',
      signal: AbortSignal.timeout(60_000),
      headers: { 'User-Agent': 'SACC-Website-Image-Migration' },
    }).catch(() => null);
    if (res && [301, 302, 303, 307, 308].includes(res.status)) {
      const next = res.headers.get('location');
      if (!next) throw new Error('Download failed (redirect without a destination).');
      current = new URL(next, current).toString();
      continue;
    }
    if (!res?.ok) throw new Error(`Download failed (HTTP ${res?.status || 'no response'}).`);
    const length = Number(res.headers.get('content-length'));
    if (length > MAX_DOWNLOAD_BYTES) throw new Error('Picture is larger than 30 MB.');
    const data = Buffer.from(await res.arrayBuffer());
    if (data.length > MAX_DOWNLOAD_BYTES) throw new Error('Picture is larger than 30 MB.');
    return data;
  }
  throw new Error('Download failed (too many redirects).');
}

// A stored local path → absolute file inside public/, or null when it escapes
// ("/../.env", encoded variants, backslashes). Containment is checked on the
// resolved path, not on the string.
function publicFileFor(url) {
  let rel;
  try {
    rel = decodeURIComponent(String(url).split(/[?#]/)[0]);
  } catch {
    return null;
  }
  if (!rel.startsWith('/') || rel.includes('\\') || rel.includes('\0')) return null;
  const publicDir = path.resolve(process.cwd(), 'public');
  const file = path.resolve(publicDir, `.${rel}`);
  return file === publicDir || file.startsWith(publicDir + path.sep) ? file : null;
}

// Old address → image bytes, however it is stored today.
async function download(row, origin) {
  const { url, source } = row;
  if (source === 'drive') {
    const id = DRIVE_PROXY.exec(url)?.[1];
    const file = id && (await openDriveFile(id).catch(() => null));
    if (!file || !/^image\//.test(file.headers?.['Content-Type'] || '')) {
      throw new Error('Google Drive file could not be downloaded through the site (not registered, not shared, or not a photo).');
    }
    return Buffer.isBuffer(file.body) ? file.body : Buffer.from(await new Response(file.body).arrayBuffer());
  }
  if (source === 'gallery-db') {
    const id = GALLERY_DB.exec(url)?.[1];
    const doc = await mongoose.connection.db
      .collection('galleryphotos')
      .findOne({ _id: new mongoose.Types.ObjectId(id) }, { projection: { 'image.data': 1 } });
    const data = doc?.image?.data;
    if (!data) throw new Error('Gallery photo bytes are no longer in the database.');
    return Buffer.from(data.buffer ?? data);
  }
  if (source === 'uploads') {
    const located = await locateUpload(url.replace(/^\/uploads\//, '').split('/'));
    if (located) return fs.readFile(located.file);
    if (origin) return fetchBytes(`${origin}${url}`, origin); // cPanel file reachable over HTTP
    throw new Error('Upload file is not on this server.');
  }
  if (source === 'local') {
    const file = publicFileFor(url);
    if (!file) throw new Error('Blocked: local image path escapes the public folder.');
    const data = await fs.readFile(file).catch(() => null);
    if (data) return data;
    if (origin) return fetchBytes(`${origin}${url}`, origin);
    throw new Error('Site file could not be read.');
  }
  return fetchBytes(url, origin); // cloudinary-old, external
}

// Replace every mapped old address in stored documents; returns documents changed.
// Only addresses with a successful upload are in `mapping`, so failures keep working links.
async function replaceLinks(mapping) {
  if (!mapping.size) return 0;
  const pairs = [...mapping.entries()].sort((a, b) => b[0].length - a[0].length);
  const rewrite = (value) => {
    if (typeof value === 'string') {
      let out = value;
      for (const [oldUrl, next] of pairs) if (out.includes(oldUrl)) out = out.split(oldUrl).join(next.newUrl);
      return out;
    }
    if (Array.isArray(value)) return value.map(rewrite);
    if (value && typeof value === 'object' && !(value instanceof Date) && !value._bsontype) {
      const out = {};
      for (const [key, item] of Object.entries(value)) out[key] = rewrite(item);
      // Keep provider metadata truthful where a media item points at a migrated picture.
      const next = typeof out.src === 'string' && mapping.get(out.src);
      if (next && ('provider' in out || 'publicId' in out || 'driveId' in out || 'path' in out)) {
        out.provider = 'cloudinary';
        out.publicId = next.publicId;
        delete out.driveId;
        delete out.path;
      }
      return out;
    }
    return value;
  };

  let changed = 0;
  for (const name of await scannableCollections()) {
    const collection = mongoose.connection.db.collection(name);
    const cursor = collection.find({}, { projection: { 'image.data': 0, 'photo.data': 0, 'signature.data': 0 } });
    for await (const doc of cursor) {
      if (skipDoc(name, doc)) continue;
      const { _id, ...rest } = doc;
      const updated = rewrite(rest);
      const galleryNext =
        name === 'galleryphotos' ? mapping.get(doc.src) || [...mapping.values()].find((m) => m.galleryId === String(_id)) : null;
      if (!galleryNext && JSON.stringify(updated) === JSON.stringify(rest)) continue;
      const $set = {};
      const $unset = {};
      for (const [key, item] of Object.entries(updated)) {
        if (JSON.stringify(item) !== JSON.stringify(rest[key])) $set[key] = item;
      }
      if (name === 'galleryphotos') {
        const next = galleryNext;
        if (next) {
          $set.src = next.newUrl;
          $set.source = 'cloudinary';
          $set.provider = 'cloudinary';
          $set.publicId = next.publicId;
          $unset.driveId = '';
          $unset.path = '';
          $unset.image = '';
        }
      }
      if (!Object.keys($set).length && !Object.keys($unset).length) continue;
      await collection.updateOne({ _id }, { ...(Object.keys($set).length && { $set }), ...(Object.keys($unset).length && { $unset }) });
      changed += 1;
    }
  }
  return changed;
}

// One batch of the migration. Call repeatedly (the Settings button does) until remaining is 0.
export async function migrateOldImages({ origin, userId, batch = 20 } = {}) {
  await connectDB();
  const config = await targetAccount();
  const found = await scan(config.cloudName);
  const pending = [...found.values()].filter((row) => row.source !== 'already-new');
  const summary = summarise(found);
  const slice = pending.slice(0, Math.min(Math.max(Number(batch) || 20, 1), 50));

  const mapping = new Map();
  const results = [];
  for (const row of slice) {
    const hash = crypto.createHash('sha256').update(row.url).digest('hex').slice(0, 32);
    const publicId = `${(config.folder || 'usacc').replace(/^\/+|\/+$/g, '')}/migrated/${hash}`;
    try {
      const raw = await download(row, origin);
      const isSvg = /^\s*(?:<\?xml[^>]*>\s*)?<svg[\s>]/i.test(raw.subarray(0, 512).toString('utf8'));
      let data = raw;
      if (!isSvg && !sniffImage(raw)) throw new Error('Downloaded file is not a readable image.');
      if (data.length > CLOUDINARY_MAX_BYTES && !isSvg) {
        const encoded = await encodeImage(raw, { maxEdge: 2000, maxBytes: CLOUDINARY_MAX_BYTES });
        if (!encoded) throw new Error('Picture is too large and could not be re-encoded.');
        data = encoded.data;
      }
      const up = await uploadImageBuffer(data, { publicId, overwrite: true });
      const entry = { newUrl: up.url, publicId: up.publicId, galleryId: GALLERY_DB.exec(row.url)?.[1] || '' };
      mapping.set(row.url, entry);
      await ImageMigration.updateOne(
        { oldUrl: row.url },
        {
          $set: {
            newUrl: up.url, publicId: up.publicId, cloudName: config.cloudName, source: row.source,
            status: 'done', error: '', occurrences: row.occurrences, locations: [...row.locations].slice(0, 20),
            lastRunAt: new Date(), createdBy: userId,
          },
          $inc: { attempts: 1 },
        },
        { upsert: true }
      );
      results.push({ url: row.url, source: row.source, status: 'done', newUrl: up.url });
    } catch (error) {
      const message = String(error?.message || error).slice(0, 300);
      await ImageMigration.updateOne(
        { oldUrl: row.url },
        {
          $set: {
            cloudName: config.cloudName, source: row.source, status: 'failed', error: message,
            occurrences: row.occurrences, locations: [...row.locations].slice(0, 20), lastRunAt: new Date(), createdBy: userId,
          },
          $inc: { attempts: 1 },
        },
        { upsert: true }
      ).catch(() => {});
      results.push({ url: row.url, source: row.source, status: 'failed', error: message });
    }
  }

  const documentsChanged = await replaceLinks(mapping);
  const migrated = results.filter((r) => r.status === 'done').length;
  const failed = results.length - migrated;
  return {
    cloudName: config.cloudName,
    ...summary,
    alreadyNew: summary.bySource['already-new'] || 0,
    processed: results.length,
    migrated,
    failed,
    documentsChanged,
    // Failed pictures stay pending (their links still work); the button stops when a batch
    // makes no progress so it cannot loop forever on a broken source.
    remaining: pending.length - migrated,
    results,
  };
}
