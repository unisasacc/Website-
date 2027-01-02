// Client-safe image URL helpers (no server imports).
// Cloudinary delivery URLs get a resize/format/quality transform so card
// grids download a thumbnail instead of the full upload:
//   …/image/upload/v123/usacc/photo.jpg
//   → …/image/upload/w_800,c_limit,f_auto,q_auto/v123/usacc/photo.jpg
// Non-Cloudinary URLs (local files, Drive, pasted links) pass through.
const CLOUDINARY_UPLOAD = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/i;

export function cloudinaryThumb(src, width = 800) {
  if (typeof src !== 'string') return src;
  const match = CLOUDINARY_UPLOAD.exec(src);
  if (!match) return src;
  const [, prefix, rest] = match;
  const firstSegment = rest.split('/')[0];
  // Already transformed (a segment like "w_400,c_fill" before the version/id):
  // leave it alone rather than stacking a second width.
  if (firstSegment.includes('_') && !/^v\d+$/.test(firstSegment)) return src;
  return `${prefix}w_${width},c_limit,f_auto,q_auto/${rest}`;
}
