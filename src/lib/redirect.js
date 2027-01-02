// Where to send someone after they sign in / sign up.
// `from` must be a path on this site (never another domain). /dashboard needs admin/faculty
// (the dashboard shell itself checks permissions and bounces anyone without access).
export function safeRedirect(from, role, fallback) {
  if (!from || typeof from !== 'string' || !from.startsWith('/') || from.startsWith('//') || from.startsWith('/\\')) return fallback;
  if (from.startsWith('/dashboard') && !['admin', 'faculty'].includes(role)) return fallback;
  if (from.startsWith('/login') || from.startsWith('/register')) return fallback;
  return from;
}

// Pages that need a signed-in user (any role). Checked by proxy.js and by the pages themselves.
export const isMembersOnlyPath = (pathname) => /^\/alumni\/[^/]+\/?$/.test(pathname) || /^\/members\/?$/.test(pathname);
