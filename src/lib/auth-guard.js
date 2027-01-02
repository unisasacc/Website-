import jwt from 'jsonwebtoken';
import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { SESSION_COOKIE, JWT_VERIFY_OPTIONS } from './session';
import connectDB from './db';
import User from '@/models/User';

// Verifies a session token → { _id, email, name, role } or null
export function verifySessionToken(token) {
  if (!token || !process.env.JWT_SECRET) return null;
  try {
    return jwt.verify(token, process.env.JWT_SECRET, JWT_VERIFY_OPTIONS);
  } catch {
    return null;
  }
}

// Session from an API request, any role
export function getSession(req) {
  return verifySessionToken(req.cookies?.get?.(SESSION_COOKIE)?.value);
}

// Session only when the user has one of `roles`
export function requireRole(req, roles) {
  const session = getSession(req);
  return session && roles.includes(session.role) ? session : null;
}

// Admins only (full access). Dashboard features use permission checks instead — see
// src/config/permissions.js and the `permission` option in src/server/http.js.
export function requireAdmin(req) {
  return requireRole(req, ['admin']);
}

// Session in a server component / layout. Like the API (src/server/http.js), status,
// role and tokenVersion are read fresh, so a suspended / demoted / signed-out-everywhere
// account loses page access at once, not when the cookie expires.
export async function getServerSession() {
  const store = await cookies();
  const session = verifySessionToken(store.get(SESSION_COOKIE)?.value);
  if (!session) return null;
  try {
    await connectDB();
    const user = await User.findById(session._id).select('status role tokenVersion').lean();
    if (!user || user.status !== 'active' || (session.tv || 0) !== (user.tokenVersion || 0)) return null;
    return { ...session, role: user.role };
  } catch {
    return null;
  }
}

// Where each role lands after signing in (faculty / anyone with a granted permission → dashboard)
export function homeForRole(role, permissions) {
  if (role === 'admin' || role === 'faculty') return '/dashboard';
  return Array.isArray(permissions) && permissions.length ? '/dashboard' : '/account';
}

export function unauthorizedResponse() {
  return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
}
