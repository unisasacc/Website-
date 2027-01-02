import { HttpError, created, ok, readJson } from '@/server/http';
import * as users from '@/server/services/user.service';
import { createSessionToken, clearSessionCookie, setSessionCookie } from '@/lib/session';
import { homeForRole } from '@/lib/auth-guard';
import { permissionsForRole } from '@/server/services/permissions.service';
import { getClientIp } from '@/lib/visitor';
import crypto from 'node:crypto';
import { clearRateLimit, hitRateLimit, peekRateLimit } from '@/server/services/rate-limit.service';
import { NextResponse, after } from 'next/server';
import * as mail from '@/server/services/mail.service';
import { str } from '@/server/validate';
import { formatStudentId } from '@/lib/student-id';

const PHONE_RE = /^\+?[\d\s-]{8,20}$/;
import { recordActivity, recordLogin } from '@/server/services/audit.service';
import { createCaptcha, verifyCaptcha } from '@/lib/captcha';

// Who can sign up on /register, and what each must tell us. Every new account starts 'pending' and
// can't sign in until an admin approves it. Students become members (and get a login) through /join.
const SIGNUP_TYPES = {
  alumni: {
    role: 'alumni',
    phone: true, // alumni must give a mobile number
    required: [['studentId', 'Student ID'], ['department', 'Department'], ['degree', 'Degree'], ['batch', 'Batch'], ['shift', 'Shift'], ['graduationYear', 'Graduation year']],
    fields: ['studentId', 'department', 'degree', 'batch', 'shift', 'graduationYear'],
  },
  faculty: { role: 'faculty', required: [['designation', 'Designation'], ['department', 'Department']], fields: ['designation', 'department'] },
};

async function sessionResponse(user, status = 200, message) {
  const permissions = await permissionsForRole(user.role);
  const body = {
    success: true,
    ...(message && { message }),
    data: { user: { ...users.toPublicUser(user), permissions }, redirectTo: homeForRole(user.role, permissions) },
  };
  const response = NextResponse.json(body, { status });
  setSessionCookie(response, createSessionToken(user));
  return response;
}

// Sign-in throttling (MongoDB-backed, shared across instances):
// - per IP: generous attempt cap (many students share one campus IP);
// - per account: 5 failed passwords in 15 minutes locks further attempts until the window
//   ends (time-boxed — never a permanent lockout), and a successful sign-in clears it.
const LOGIN_IP_LIMIT = { limit: 30, windowMs: 15 * 60 * 1000 };
const LOGIN_ACCOUNT_LIMIT = { limit: 5, windowMs: 15 * 60 * 1000 };
const accountKey = (email) => `login-acct:${crypto.createHash('sha256').update(String(email || '').trim().toLowerCase()).digest('hex')}`;
const minutesText = (sec) => (sec <= 60 ? 'about a minute' : `about ${Math.ceil(sec / 60)} minutes`);

export async function signIn({ req }) {
  if (!process.env.JWT_SECRET) throw new HttpError(500, 'Server misconfiguration: JWT_SECRET missing.');
  const { email, password, captchaToken, captchaAnswer } = await readJson(req);
  const ipHit = await hitRateLimit(`login-ip:${getClientIp(req)}`, LOGIN_IP_LIMIT);
  if (ipHit.limited) {
    await recordLogin(req, { email, success: false, reason: 'Too many attempts (rate limited)' });
    throw new HttpError(429, `Too many sign-in attempts from this connection. Try again in ${minutesText(ipHit.retryAfterSec)}.`);
  }
  if (!email || !password) throw new HttpError(400, 'Email and password are required.');
  const lock = await peekRateLimit(accountKey(email), LOGIN_ACCOUNT_LIMIT);
  if (lock.limited) {
    await recordLogin(req, { email, success: false, reason: 'Account temporarily locked (too many failed attempts)' });
    throw new HttpError(429, `Too many failed sign-in attempts for this account. Try again in ${minutesText(lock.retryAfterSec)}.`);
  }
  if (!verifyCaptcha(captchaToken, captchaAnswer)) {
    await recordLogin(req, { email, success: false, reason: 'Wrong captcha answer' });
    throw new HttpError(400, 'Wrong answer to the math question — try the new one.');
  }
  let user;
  try {
    user = await users.authenticate(email, password);
  } catch (error) {
    // Only a wrong password counts towards the account lockout — pending/suspended
    // accounts proved the password, so they are not guessing.
    if (error.status === 401) await hitRateLimit(accountKey(email), LOGIN_ACCOUNT_LIMIT);
    const reason = error.status !== 403 ? 'Wrong email or password' : /not approved yet/.test(error.message) ? 'Waiting for approval' : 'Account suspended';
    await recordLogin(req, { email, success: false, reason });
    throw error;
  }
  await clearRateLimit(accountKey(email));
  await recordLogin(req, { email, success: true, user });
  return sessionResponse(user);
}

// GET /api/auth/captcha → { question: '7 + 5', token } for the /login form
export async function captcha() {
  const response = ok(createCaptcha());
  response.headers.set('Cache-Control', 'no-store');
  return response;
}

export async function register({ req }) {
  if (process.env.ALLOW_REGISTRATION === 'false') throw new HttpError(403, 'Registration is closed.');
  if ((await hitRateLimit(`register:${getClientIp(req)}`, { limit: 5, windowMs: 60 * 60 * 1000 })).limited) {
    throw new HttpError(429, 'Too many sign-ups from this network. Try again later.');
  }
  const body = await readJson(req);
  const type = SIGNUP_TYPES[str(body.type)];
  if (!type) throw new HttpError(400, 'Choose Alumni or Faculty. Current students join through the Join Us form.');
  const input = body.profile || {};
  const profile = Object.fromEntries(type.fields.map((key) => [key, str(input[key], 120)]));
  const missing = [
    ...(!str(body.name) ? ['Full name'] : []),
    ...(!str(body.email) ? ['Email'] : []),
    ...(type.phone && !str(body.phone) ? ['Mobile number'] : []),
    ...type.required.filter(([key]) => !profile[key]).map(([, label]) => label),
  ];
  if (missing.length) throw new HttpError(400, `Please fill in: ${missing.join(', ')}.`);
  if (type.phone && !PHONE_RE.test(str(body.phone))) throw new HttpError(400, 'Enter a valid mobile number, e.g. 01712345678.');
  if (type.role === 'alumni') {
    if (!['day', 'evening'].includes(profile.shift)) throw new HttpError(400, 'Shift must be Day or Evening.');
    const year = Number(profile.graduationYear);
    if (!Number.isInteger(year) || year < 1990 || year > new Date().getFullYear() + 1) throw new HttpError(400, 'Enter the year you graduated, e.g. 2023.');
    profile.studentId = formatStudentId(profile.studentId);
  }
  // The role comes from the chosen type only — never from the request body
  const user = await users.createUser(
    { name: body.name, email: body.email, phone: body.phone, password: body.password, role: type.role, status: 'pending' },
    { profile }
  ).catch((error) => {
    if (error?.code === 11000) throw new HttpError(409, 'An account with this email already exists.');
    throw error;
  });
  await recordActivity(req, { user, action: 'register', entity: 'Account', entityId: user._id, summary: `Signed up (${str(body.type)}) — waiting for approval` });
  after(async () => {
    const issued = await users.issueEmailVerification(user.email).catch(() => null);
    await Promise.all([
      mail.sendAccountReceived(user),
      mail.sendAccountAdminNotice(user, profile),
      issued ? mail.sendEmailVerification(issued.user, issued.token) : Promise.resolve(),
    ]);
  });
  return created(
    { pending: true, email: user.email },
    'Thanks! Your account is waiting for approval. We have emailed you and will email again as soon as you can sign in.'
  );
}

// Who is signed in, for the public Navbar avatar. Visitors get `data: null` (not a 401) so pages stay quiet.
export async function currentSession({ session }) {
  if (!session) return ok(null);
  const user = await users.getUserById(session._id).catch(() => null);
  if (!user || user.status !== 'active') return ok(null);
  const profile = await users.getProfile(user).catch(() => null);
  const { _id, name, email, role } = users.toPublicUser(user);
  const permissions = session.permissions || (await permissionsForRole(role));
  return ok({ _id, name, email, role, permissions, photo: profile?.photo || '', home: homeForRole(role, permissions) });
}

export async function me({ session }) {
  const user = await users.getUserById(session._id).catch(() => null);
  if (!user || user.status !== 'active') {
    const response = NextResponse.json({ success: false, message: 'Session expired.' }, { status: 401 });
    clearSessionCookie(response);
    return response;
  }
  const profile = await users.getProfile(user);
  const permissions = session.permissions || (await permissionsForRole(user.role));
  return ok({ user: { ...users.toPublicUser(user), permissions }, profile });
}

export async function logout() {
  const response = NextResponse.json({ success: true, message: 'Logged out' });
  clearSessionCookie(response);
  return response;
}

export async function changePassword({ req, session }) {
  const { currentPassword, newPassword } = await readJson(req);
  const user = await users.changePassword(session._id, currentPassword, newPassword);
  // tokenVersion moved on: re-issue this session, every other device is signed out
  const response = ok(undefined, 'Password updated. Other devices have been signed out.');
  setSessionCookie(response, createSessionToken(user));
  return response;
}

export async function logoutAll({ session }) {
  await users.logoutAll(session._id);
  const response = NextResponse.json({ success: true, message: 'Signed out on all devices.' });
  clearSessionCookie(response);
  return response;
}

// ---------- email verification & password reset ----------
// Generic answers either way (no account enumeration), rate-limited per IP and
// per address. If SMTP is not configured the mail simply is not sent and the
// pages tell the user to contact an admin — nothing breaks.

const mailKey = (kind, email) => `${kind}:${crypto.createHash('sha256').update(String(email || '').trim().toLowerCase()).digest('hex')}`;

async function mailRateLimited(req, kind, email) {
  const [ipHit, mailHit] = await Promise.all([
    hitRateLimit(`${kind}-ip:${getClientIp(req)}`, { limit: 10, windowMs: 60 * 60 * 1000 }),
    hitRateLimit(mailKey(kind, email), { limit: 3, windowMs: 60 * 60 * 1000 }),
  ]);
  return ipHit.limited || mailHit.limited;
}

export async function forgotPassword({ req }) {
  const { email } = await readJson(req);
  if (!(await mailRateLimited(req, 'pw-reset', email))) {
    const issued = await users.issuePasswordReset(email).catch(() => null);
    if (issued) after(() => mail.sendPasswordReset(issued.user, issued.token));
  }
  return ok(undefined, 'If an account exists for that email, a password reset link is on its way. It works once and expires in 1 hour.');
}

export async function resetPassword({ req }) {
  const { token, newPassword } = await readJson(req);
  if ((await hitRateLimit(`pw-reset-use:${getClientIp(req)}`, { limit: 20, windowMs: 60 * 60 * 1000 })).limited) {
    throw new HttpError(429, 'Too many attempts. Try again later.');
  }
  await users.resetPassword(str(token, 200), newPassword);
  return ok(undefined, 'Password updated. Sign in with your new password.');
}

export async function requestEmailVerification({ req }) {
  const { email } = await readJson(req);
  if (!(await mailRateLimited(req, 'email-verify', email))) {
    const issued = await users.issueEmailVerification(email).catch(() => null);
    if (issued && !issued.user.emailVerifiedAt) after(() => mail.sendEmailVerification(issued.user, issued.token));
  }
  return ok(undefined, 'If an account exists for that email and still needs verification, a link is on its way.');
}

export async function verifyEmail({ req }) {
  const { token } = await readJson(req);
  if ((await hitRateLimit(`email-verify-use:${getClientIp(req)}`, { limit: 20, windowMs: 60 * 60 * 1000 })).limited) {
    throw new HttpError(429, 'Too many attempts. Try again later.');
  }
  await users.verifyEmail(str(token, 200));
  return ok(undefined, 'Email verified. Thank you!');
}
