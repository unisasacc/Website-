// Users, roles and the three profile types. Every login is a User; each role has its own profile model.
import crypto from 'node:crypto';
import User, { MIN_PASSWORD_LENGTH, ROLES, USER_STATUSES } from '@/models/User';
import StudentProfile from '@/models/StudentProfile';
import AdminProfile from '@/models/AdminProfile';
import AlumniProfile from '@/models/AlumniProfile';
import MembershipApplication from '@/models/MembershipApplication';
import { profileFieldTypes } from '@/config/profiles';
import { HttpError } from '@/server/http';
import { assertId, clean, notFound, str, toPlain } from '@/server/validate';
import { escapeRegex } from '@/lib/utils';
import { ensureAlumniSlug } from '@/server/services/alumni.service';
import { assignMissingIds } from '@/server/services/club-id.service';

const PROFILE_MODELS = { admin: AdminProfile, faculty: AdminProfile, student: StudentProfile, alumni: AlumniProfile };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Sign-in message for accounts that an admin hasn't approved yet (the login page shows it as a notice)
const PENDING_MESSAGES = {
  student: 'Your club membership is not approved yet. You can sign in as soon as an admin approves it — we will email you.',
  alumni: 'Your alumni membership is not approved yet. You can sign in as soon as an admin approves it — we will email you.',
  admin: 'Your admin account is not approved yet. You can sign in as soon as an admin approves it — we will email you.',
  faculty: 'Your faculty account is not approved yet. You can sign in as soon as an admin approves it — we will email you.',
};

export function toPublicUser(user) {
  const { _id, name, email, role, status, phone, lastLoginAt, createdAt } = user;
  return toPlain({ _id, name, email, role, status: status || 'active', phone, lastLoginAt, createdAt });
}

function checkPassword(password) {
  if (String(password || '').length < MIN_PASSWORD_LENGTH) {
    throw new HttpError(400, `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`);
  }
}

function cleanAccount(input, { requireAll = false } = {}) {
  const data = clean(input, { name: 'text', email: 'text', phone: 'text', role: 'text', status: 'text' });
  if (data.email !== undefined) {
    data.email = data.email.toLowerCase();
    if (!EMAIL_RE.test(data.email)) throw new HttpError(400, 'Enter a valid email address.');
  }
  if (data.role !== undefined && !ROLES.includes(data.role)) throw new HttpError(400, `Role must be one of: ${ROLES.join(', ')}.`);
  if (data.status !== undefined && !USER_STATUSES.includes(data.status)) throw new HttpError(400, 'Invalid status.');
  if (requireAll && (!data.name || !data.email)) throw new HttpError(400, 'Name and email are required.');
  return data;
}

// The user's profile for their role — created on first access
export async function getProfile(user) {
  const Model = PROFILE_MODELS[user.role];
  const existing = await Model.findOne({ user: user._id }).lean();
  if (existing) return withMemberId(user, toPlain(existing));
  const fresh = await Model.create({ user: user._id, ...(user.role === 'alumni' && { name: user.name }) });
  return withMemberId(user, toPlain(fresh.toObject()));
}

// Students: their club Member ID (from the approved membership application), shown in Account → Profile.
// Read-only — updateProfile never saves it. Alumni have theirs on the profile itself (alumniId).
async function withMemberId(user, profile) {
  if (user.role !== 'student') return profile;
  const app = await MembershipApplication.findOne({ user: user._id, status: 'approved' }).select('memberId').lean();
  return { ...profile, memberId: app?.memberId || '' };
}

// Saves only the fields allowed for the user's role (see src/config/profiles.js).
// Identity fields (studentId, personalEmail) decide certificate ownership — event
// certificates are matched to an account by exactly these values — so once an
// account is approved they are read-only for the owner; only an admin edit
// (`allowIdentity`, from Dashboard → Users) or the pending sign-up itself may set
// them. A self-edit that tries is ignored for those fields, never an error that
// would lose the rest of the form.
const IDENTITY_FIELDS = ['studentId', 'personalEmail'];
export async function updateProfile(user, input = {}, { allowIdentity = false } = {}) {
  const Model = PROFILE_MODELS[user.role];
  const data = clean(input, profileFieldTypes(user.role));
  if (!allowIdentity && user.status === 'active') {
    for (const field of IDENTITY_FIELDS) delete data[field];
  }
  if (user.role === 'alumni') data.name = user.name; // directory name follows the account name
  const profile = await Model.findOneAndUpdate(
    { user: user._id },
    { $set: data, $setOnInsert: { user: user._id } },
    { upsert: true, returnDocument: 'after', runValidators: true }
  ).lean();
  if (user.role === 'alumni' && !profile.slug) profile.slug = await ensureAlumniSlug(profile._id);
  return withMemberId(user, toPlain(profile));
}

export async function authenticate(email, password) {
  const user = await User.findOne({ email: str(email, 160).toLowerCase() }).select('+password');
  if (!user || !(await user.checkPassword(password))) throw new HttpError(401, 'Incorrect email or password.');
  // Checked after the password, so only the account owner learns the status
  if (user.status === 'pending') throw new HttpError(403, PENDING_MESSAGES[user.role] || PENDING_MESSAGES.student);
  if (user.status === 'suspended') throw new HttpError(403, 'This account is suspended. Please contact an admin.');
  user.lastLoginAt = new Date();
  await user.save();
  return user;
}

export async function createUser(input, { profile } = {}) {
  const data = cleanAccount(input, { requireAll: true });
  checkPassword(input.password);
  const user = await User.create({ ...data, password: String(input.password) });
  await getProfile(user);
  if (profile) await updateProfile(user, profile, { allowIdentity: true }); // creation (sign-up / admin) sets identity
  return user;
}

export async function getUserById(id) {
  assertId(id, 'user');
  const user = await User.findById(id).lean();
  if (!user) throw notFound('User');
  return user;
}

export async function listUsers({ role, status, search } = {}) {
  const filter = {};
  if (ROLES.includes(role)) filter.role = role;
  if (USER_STATUSES.includes(status)) filter.status = status;
  if (search) {
    const re = new RegExp(escapeRegex(search), 'i');
    filter.$or = [{ name: re }, { email: re }, { phone: re }];
  }
  const users = await User.find(filter).sort({ createdAt: -1 }).limit(1000).lean();
  // Accounts waiting for approval carry what they signed up with, so the admin can check it
  const pending = users.filter((u) => u.status === 'pending');
  const details = new Map(
    await Promise.all(
      pending.map(async (u) => {
        const p = (await PROFILE_MODELS[u.role].findOne({ user: u._id }).select('studentId batch department designation degree shift graduationYear').lean()) || {};
        return [String(u._id), { studentId: p.studentId, batch: p.batch, department: p.department, designation: p.designation, degree: p.degree, shift: p.shift, graduationYear: p.graduationYear }];
      })
    )
  );
  return users.map((u) => ({ ...toPublicUser(u), ...(details.has(String(u._id)) && { signup: details.get(String(u._id)) }) }));
}

// Pending → active: the login works from now on and an alumni's directory entry goes live with it
// (the account and the directory entry are one record, approved together).
export async function activateUser(userOrId) {
  const user = await User.findOneAndUpdate({ _id: userOrId._id || userOrId, status: 'pending' }, { $set: { status: 'active' } }, { returnDocument: 'after' }).lean();
  if (user?.role === 'alumni') {
    await AlumniProfile.updateOne({ user: user._id }, { $set: { approved: true } });
    await assignMissingIds('alumni');
  }
  return user; // null when it wasn't pending
}

// Admin update. A role change gives the user an (empty) profile for the new role.
// `user.activated` is true when this update approved a pending account.
// Privileged-target guard: editing an admin/faculty account's password, email, status or role
// needs an admin actor (or the users.roles permission) — a plain users.edit grant must never
// become an account takeover of a teacher/admin. Name/phone edits stay allowed.
export async function updateUser(id, input, { actorId, actorRole, actorCanRoles = false } = {}) {
  assertId(id, 'user');
  const data = cleanAccount(input);
  const target = await User.findById(id).select('role status email').lean();
  if (!target) throw notFound('User');
  const actorPrivileged = actorRole === 'admin' || actorCanRoles;
  const sensitiveChange =
    Boolean(input.password) ||
    (data.email !== undefined && data.email !== target.email) ||
    (data.status !== undefined && data.status !== target.status) ||
    (data.role !== undefined && data.role !== target.role);
  if (!actorPrivileged && sensitiveChange && (['admin', 'faculty'].includes(target.role) || ['admin', 'faculty'].includes(data.role))) {
    throw new HttpError(403, 'You do not have permission to change the password, email, status or role of an admin or faculty account.');
  }
  if (String(actorId) === String(id) && ((data.role && data.role !== 'admin') || data.status === 'suspended')) {
    throw new HttpError(400, 'You cannot remove your own admin access.');
  }
  // Never leave the site without an active admin (lockout protection)
  if (data.role && data.role !== 'admin' || data.status === 'suspended') {
    if (target.role === 'admin' && target.status === 'active') {
      const admins = await User.countDocuments({ role: 'admin', status: 'active' });
      if (admins <= 1) throw new HttpError(400, 'This is the only active admin — make someone else an admin first.');
    }
  }
  const user = await User.findById(id).select('+password');
  if (!user) throw notFound('User');
  const wasPending = user.status === 'pending';
  Object.assign(user, data);
  if (input.password) {
    checkPassword(input.password);
    user.password = String(input.password);
    user.tokenVersion = (user.tokenVersion || 0) + 1; // old sessions stop working
  }
  await user.save();
  const activated = wasPending && user.status === 'active';
  if (user.role === 'alumni') {
    await AlumniProfile.updateOne({ user: user._id }, { $set: { name: user.name, ...(activated && { approved: true }) } });
    if (activated) await assignMissingIds('alumni');
  }
  await getProfile(user);
  user.activated = activated;
  return user;
}

export async function updateOwnAccount(userId, input) {
  const user = await User.findById(userId);
  if (!user) throw notFound('User');
  const data = clean(input, { name: 'text', phone: 'text' });
  if (data.name === '') throw new HttpError(400, 'Name cannot be empty.');
  Object.assign(user, data);
  await user.save();
  if (user.role === 'alumni' && data.name) await AlumniProfile.updateOne({ user: user._id }, { $set: { name: user.name } });
  return user;
}

export async function changePassword(userId, currentPassword, newPassword) {
  const user = await User.findById(userId).select('+password');
  if (!user) throw notFound('User');
  if (!(await user.checkPassword(currentPassword || ''))) throw new HttpError(400, 'Current password is incorrect.');
  checkPassword(newPassword);
  user.password = String(newPassword);
  user.tokenVersion = (user.tokenVersion || 0) + 1; // every other session is signed out
  await user.save();
  return user; // caller re-issues this session's cookie with the new version
}

// "Sign out everywhere": bump tokenVersion so every existing cookie stops working.
export async function logoutAll(userId) {
  await User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });
}

// ---------- email verification & password reset ----------
// Links carry a random token; only its SHA-256 hash is stored, with an expiry,
// and using a link clears it (single-use). Issuing returns null for an unknown
// address so callers can answer generically (no account enumeration).

const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex');
const newToken = () => crypto.randomBytes(32).toString('base64url');

async function issueToken(email, hashField, expiresField, ttlMs) {
  const user = await User.findOne({ email: str(email, 160).toLowerCase() });
  if (!user) return null;
  const token = newToken();
  user[hashField] = hashToken(token);
  user[expiresField] = new Date(Date.now() + ttlMs);
  await user.save();
  return { user, token };
}

export const issueEmailVerification = (email) => issueToken(email, 'verifyTokenHash', 'verifyTokenExpires', 3 * 24 * 60 * 60 * 1000);
export const issuePasswordReset = (email) => issueToken(email, 'resetTokenHash', 'resetTokenExpires', 60 * 60 * 1000);

export async function verifyEmail(token) {
  if (!token) throw new HttpError(400, 'This verification link is invalid or has expired. Request a new one from the sign-in page.');
  const user = await User.findOne({ verifyTokenHash: hashToken(token), verifyTokenExpires: { $gt: new Date() } }).select('+verifyTokenHash +verifyTokenExpires');
  if (!user) throw new HttpError(400, 'This verification link is invalid or has expired. Request a new one from the sign-in page.');
  user.emailVerifiedAt = new Date();
  user.verifyTokenHash = undefined;
  user.verifyTokenExpires = undefined;
  await user.save();
  return user;
}

export async function resetPassword(token, newPassword) {
  checkPassword(newPassword);
  if (!token) throw new HttpError(400, 'This reset link is invalid or has expired. Request a new one.');
  const user = await User.findOne({ resetTokenHash: hashToken(token), resetTokenExpires: { $gt: new Date() } }).select('+password +resetTokenHash +resetTokenExpires');
  if (!user) throw new HttpError(400, 'This reset link is invalid or has expired. Request a new one.');
  user.password = String(newPassword);
  user.tokenVersion = (user.tokenVersion || 0) + 1; // sign out every existing session
  user.emailVerifiedAt = user.emailVerifiedAt || new Date(); // the link proved the inbox
  user.resetTokenHash = undefined;
  user.resetTokenExpires = undefined;
  await user.save();
  return user;
}

// Removes the login and its student/admin profile. Alumni directory entries are kept but unlinked.
export async function deleteUser(id, { actorId } = {}) {
  assertId(id, 'user');
  if (String(actorId) === String(id)) throw new HttpError(400, 'You cannot delete your own account.');
  const existing = await User.findById(id).select('role status').lean();
  if (!existing) throw notFound('User');
  // Admin accounts can never be deleted through the dashboard (this also protects the last
  // active admin). Demote an admin to another role first if the account truly must go.
  if (existing.role === 'admin') {
    throw new HttpError(403, 'Admin accounts cannot be deleted. Change the role to Faculty, Student or Alumni first.');
  }
  const user = await User.findByIdAndDelete(id);
  if (!user) throw notFound('User');
  await Promise.all([
    StudentProfile.deleteOne({ user: user._id }),
    AdminProfile.deleteOne({ user: user._id }),
    AlumniProfile.updateOne({ user: user._id }, { $unset: { user: 1 } }),
  ]);
}

export async function countUsersByRole() {
  const rows = await User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]);
  return Object.fromEntries(ROLES.map((role) => [role, rows.find((r) => r._id === role)?.count || 0]));
}
