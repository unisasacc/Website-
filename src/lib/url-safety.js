// URL safety checks for user-supplied addresses (photo links, image migration sources).
// Blocks non-http(s) schemes, embedded credentials, localhost / internal names and
// private, loopback, link-local and reserved IP literals, so a stored link can never
// point the server (or a visitor's browser) at an internal address.
// Note: this checks the host as written; the image migration additionally resolves
// DNS and checks every returned address before fetching (see image-migration.service.js).

function ipv4Parts(host) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  return parts.every((n) => n <= 255) ? parts : null;
}

export function isPrivateIp(ip) {
  const host = String(ip || '').trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/^::ffff:/, '');
  const v4 = ipv4Parts(host);
  if (v4) {
    const [a, b] = v4;
    return (
      a === 0 || a === 10 || a === 127 || // "this host", private, loopback
      (a === 169 && b === 254) || // link-local (cloud metadata)
      (a === 172 && b >= 16 && b <= 31) || // private
      (a === 192 && b === 168) || // private
      (a === 192 && b === 0) || // IETF special registry / TEST-NET-1-ish
      (a === 198 && (b === 18 || b === 19)) || // benchmarking
      (a === 198 && b === 51) || (a === 203 && b === 0) || // TEST-NET-2 / 3
      (a === 100 && b >= 64 && b <= 127) || // CGNAT shared address space
      a >= 224 // multicast + reserved
    );
  }
  if (host.includes(':')) {
    // IPv6 literal: loopback, unspecified, link-local, unique-local, multicast, documentation
    return (
      host === '::1' || host === '::' ||
      /^fe[89ab]/.test(host) || // fe80::/10 link-local
      /^f[cd]/.test(host) || // fc00::/7 unique-local
      /^ff/.test(host) || // multicast
      host.startsWith('2001:db8') // documentation
    );
  }
  return false;
}

const INTERNAL_NAME = /(^|\.)(localhost|local|internal|intranet|home|corp|lan)$/i;

// A public http(s) URL: parseable, no credentials, host is a public name or public IP.
export function parsePublicHttpUrl(value) {
  let url;
  try {
    url = new URL(String(value || '').trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!host || INTERNAL_NAME.test(host)) return null;
  if (isPrivateIp(host)) return null;
  // A bare word with no dot is an intranet name, not a public host (IP literals handled above)
  if (!host.includes('.') && !host.includes(':')) return null;
  return url;
}

export const isPublicHttpUrl = (value) => Boolean(parsePublicHttpUrl(value));

// Photo / image field value: a path on this site (no protocol-relative, no ".." escape)
// or a public http(s) link. Anything else is rejected.
export function isSafeImageSrc(value) {
  const s = String(value || '').trim();
  if (!s) return false;
  if (s.startsWith('/')) {
    if (s.startsWith('//') || s.includes('\\')) return false;
    let decoded;
    try {
      decoded = decodeURIComponent(s.split(/[?#]/)[0]);
    } catch {
      return false;
    }
    return !decoded.split('/').includes('..');
  }
  return isPublicHttpUrl(s);
}
