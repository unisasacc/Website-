import { NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';
import { isMembersOnlyPath, safeRedirect } from '@/lib/redirect';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://sacc.southasiauni.ac.bd';
// The site's own domains (the same code serves both). The request's own origin is
// always allowed too, so a future domain works without a code change.
const OWN_ORIGINS = [SITE_URL, 'https://sacc.southasiauni.ac.bd', 'https://website-pearl-nu-41.vercel.app'];
// localhost origins only while developing (npm run dev)
const ALLOWED_ORIGINS = [...new Set(OWN_ORIGINS), ...(process.env.NODE_ENV === 'production' ? [] : ['http://localhost:3000', 'http://localhost:3001'])];
const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

// Session payload ({ _id, email, name, role }) or null
function readSession(token) {
  if (!token || !process.env.JWT_SECRET) return null;
  try {
    return jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'], issuer: 'sacc-website', audience: 'sacc-website-session' });
  } catch {
    return null;
  }
}

const homeForRole = (role) => (role === 'admin' || role === 'faculty' ? '/dashboard' : '/account');

function redirectToLogin(request, pathname, hadToken) {
  const loginUrl = new URL('/login', request.url);
  loginUrl.searchParams.set('from', pathname + request.nextUrl.search);
  const response = NextResponse.redirect(loginUrl);
  if (hadToken) response.cookies.delete('token');
  return response;
}

export function proxy(request) {
  const { pathname } = request.nextUrl;

  // 1. CORS + CSRF for /api routes (role checks happen inside each route)
  if (pathname.startsWith('/api/')) {
    const origin = request.headers.get('origin');
    const ownOrigin = request.nextUrl.origin;
    const corsOrigin = origin && (ALLOWED_ORIGINS.includes(origin) || origin === ownOrigin) ? origin : SITE_URL;

    // CSRF: cookie-authenticated changes must come from this site. Browsers always
    // send Origin on mutating fetch/form requests, so a foreign Origin is a cross-site
    // attempt (SameSite=Lax is the second layer). Requests with no Origin (curl, cron,
    // server-to-server) carry no ambient cookie authority and are left to route auth.
    if (MUTATING.has(request.method) && origin && origin !== ownOrigin && !ALLOWED_ORIGINS.includes(origin)) {
      return NextResponse.json({ success: false, message: 'Cross-site request blocked.' }, { status: 403 });
    }

    if (request.method === 'OPTIONS') {
      return new NextResponse(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': corsOrigin,
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
          'Access-Control-Allow-Credentials': 'true',
          'Access-Control-Max-Age': '86400',
        },
      });
    }

    const response = NextResponse.next();
    response.headers.set('Access-Control-Allow-Origin', corsOrigin);
    response.headers.set('Access-Control-Allow-Credentials', 'true');
    return response;
  }

  const token = request.cookies.get('token')?.value;
  const session = readSession(token);

  // 2. /dashboard → signed-in users; the dashboard shell checks role permissions
  //    (admin = full, faculty/others = granted permissions) and bounces anyone without access.
  //    The JWT role can be stale after a role change, so it is not trusted here.
  if (pathname.startsWith('/dashboard') && !session) {
    return redirectToLogin(request, pathname, Boolean(token));
  }

  // 3. /account → any signed-in user
  if (pathname.startsWith('/account') && !session) return redirectToLogin(request, pathname, Boolean(token));

  // 4. Members-only pages (alumni profiles, club members) → any signed-in user; others sign in and come back
  if (isMembersOnlyPath(pathname) && !session) return redirectToLogin(request, pathname, Boolean(token));

  // 5. Signed-in users skip the login / register pages (back to where they were going, or their home)
  if ((pathname === '/login' || pathname === '/register') && session) {
    const target = safeRedirect(request.nextUrl.searchParams.get('from'), session.role, homeForRole(session.role));
    return NextResponse.redirect(new URL(target, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/api/:path*', '/dashboard/:path*', '/account/:path*', '/alumni/:slug', '/members', '/login', '/register'],
};
