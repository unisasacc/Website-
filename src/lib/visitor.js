const SEARCH_ENGINES = [
  { name: 'Google', pattern: 'google.' },
  { name: 'Bing', pattern: 'bing.com' },
  { name: 'Yahoo', pattern: 'yahoo.com' },
  { name: 'DuckDuckGo', pattern: 'duckduckgo.com' },
  { name: 'Baidu', pattern: 'baidu.com' },
  { name: 'Yandex', pattern: 'yandex.' },
  { name: 'Ecosia', pattern: 'ecosia.org' },
];

// Classifies a referrer URL as Direct / Search Engine / Referral.
export function detectSource(referrer) {
  if (!referrer) return { source: 'Direct', sourceName: 'Direct' };
  try {
    const host = new URL(referrer).hostname.toLowerCase();
    const engine = SEARCH_ENGINES.find((se) => host.includes(se.pattern));
    if (engine) return { source: 'Search Engine', sourceName: engine.name };
    return { source: 'Referral', sourceName: host };
  } catch {
    return { source: 'Direct', sourceName: 'Direct' };
  }
}

const IP_RE = /^(?:\d{1,3}\.){3}\d{1,3}$|^[0-9a-fA-F:]*:[0-9a-fA-F:]+$/;
const cleanIp = (value) => {
  const ip = String(value || '').trim().replace(/^::ffff:/i, '');
  return IP_RE.test(ip) ? ip : '';
};

// The real client IP, without trusting values a visitor can spoof.
// - Vercel: the platform sets x-real-ip itself, so it cannot be forged by the client.
// - cPanel / other proxies: X-Forwarded-For is "client, proxy1, proxy2…" where only the
//   entries appended by OUR proxies are trustworthy — a visitor can prepend fake entries,
//   so the first value must never be used. TRUSTED_PROXY_HOPS (default 1) says how many
//   proxies sit in front of the app; the client is that many entries from the end.
//   Set TRUSTED_PROXY_HOPS=0 when the app is reached directly (headers are then ignored).
export function getClientIp(req) {
  if (process.env.VERCEL) {
    const platformIp = cleanIp(req.headers.get('x-real-ip')) || cleanIp(req.headers.get('x-vercel-forwarded-for')?.split(',').pop());
    if (platformIp) return platformIp;
  }
  const hops = Number.parseInt(process.env.TRUSTED_PROXY_HOPS ?? '1', 10);
  if (!Number.isFinite(hops) || hops <= 0) return 'Unknown';
  const chain = (req.headers.get('x-forwarded-for') || '').split(',').map(cleanIp).filter(Boolean);
  return chain[Math.max(0, chain.length - hops)] || 'Unknown';
}

export async function resolveCountry(req, ip) {
  const headerCountry = req.headers.get('x-vercel-ip-country');
  if (headerCountry) return headerCountry;
  if (!ip || ip === 'Unknown' || ip === '127.0.0.1' || ip === '::1') return 'Unknown';
  try {
    const res = await fetch(`https://ipwho.is/${ip}`);
    const data = res.ok ? await res.json() : null;
    return data?.success ? data.country : 'Unknown';
  } catch {
    return 'Unknown';
  }
}
