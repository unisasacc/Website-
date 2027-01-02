import jwt from 'jsonwebtoken';

export const SESSION_COOKIE = 'token';
const MAX_AGE = 7 * 24 * 60 * 60; // 7 days

// Pinned algorithm + issuer/audience: a token minted for anything else (or with a
// different alg) is never accepted as a session. `tv` is the user's tokenVersion —
// changing the password or "sign out everywhere" bumps it and old tokens stop working.
export const JWT_ISSUER = 'sacc-website';
export const JWT_AUDIENCE = 'sacc-website-session';
export const JWT_VERIFY_OPTIONS = { algorithms: ['HS256'], issuer: JWT_ISSUER, audience: JWT_AUDIENCE };

export function createSessionToken(user) {
  return jwt.sign(
    { _id: String(user._id), email: user.email, name: user.name || '', role: user.role, tv: user.tokenVersion || 0 },
    process.env.JWT_SECRET,
    { algorithm: 'HS256', issuer: JWT_ISSUER, audience: JWT_AUDIENCE, expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

export function setSessionCookie(response, token) {
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: MAX_AGE,
  });
}

export function clearSessionCookie(response) {
  response.cookies.set(SESSION_COOKIE, '', { httpOnly: true, expires: new Date(0), path: '/' });
}
