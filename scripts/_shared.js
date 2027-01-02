// Shared safety checks for scripts/seed.js and scripts/create-admin.js.
// These scripts write login accounts, so they refuse to touch a non-local database
// (production included) unless the operator explicitly opts in, and they only accept
// strong passwords supplied through the environment — never defaults, never argv
// (command-line passwords leak into shell history and process listings).
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

export function mongoHosts(uri) {
  const match = String(uri || '').match(/^mongodb(?:\+srv)?:\/\/(?:[^@/]+@)?([^/?]+)/);
  if (!match) return [];
  return match[1].split(',').map((host) => host.trim().replace(/:\d+$/, '').toLowerCase());
}

export function isLocalDb(uri) {
  const hosts = mongoHosts(uri);
  return hosts.length > 0 && hosts.every((host) => LOCAL_HOSTS.has(host) || host.endsWith('.local'));
}

// `allowFlag` is the env var that opts in to a remote/production database for this script.
export function assertSafeDb(allowFlag) {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error('MONGO_URI is not set (put it in .env).');
  const remote = !isLocalDb(uri) || process.env.NODE_ENV === 'production';
  if (remote && process.env[allowFlag] !== 'true') {
    throw new Error(
      `Refusing to run against a non-local/production database (${mongoHosts(uri).join(', ') || 'unknown host'}). ` +
        `If this is really intended, re-run with ${allowFlag}=true.`
    );
  }
  return uri;
}

export function assertStrongPassword(password, envName) {
  const value = String(password || '');
  const strong =
    value.length >= 16 || (value.length >= 12 && /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value));
  if (!strong) {
    throw new Error(
      `${envName} must be set to a strong password (12+ characters with upper, lower and a digit, or 16+ characters). ` +
        'There is no default password.'
    );
  }
  return value;
}

export async function connect() {
  await mongoose.connect(process.env.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
  return mongoose.connection;
}

// Create (or, with reset, update) one login account + its empty role profile.
// Existing accounts are left untouched unless `reset` is true.
export async function upsertAccount(db, { name, email, password, role }, { reset = false } = {}) {
  const users = db.collection('users');
  const normalizedEmail = String(email).trim().toLowerCase();
  const existing = await users.findOne({ email: normalizedEmail });
  const hash = await bcrypt.hash(password, 12);
  let userId;
  if (existing) {
    if (!reset) return { email: normalizedEmail, action: 'exists (left unchanged)' };
    await users.updateOne(
      { _id: existing._id },
      { $set: { name, role, status: 'active', password: hash, updatedAt: new Date() } }
    );
    userId = existing._id;
  } else {
    const now = new Date();
    const inserted = await users.insertOne({
      name,
      email: normalizedEmail,
      password: hash,
      role,
      status: 'active',
      phone: '',
      createdAt: now,
      updatedAt: now,
    });
    userId = inserted.insertedId;
  }
  const profileCollection = { admin: 'adminprofiles', faculty: 'adminprofiles', student: 'studentprofiles', alumni: 'alumniprofiles' }[role];
  if (profileCollection) {
    await db
      .collection(profileCollection)
      .updateOne({ user: userId }, { $setOnInsert: { user: userId, ...(role === 'alumni' && { name, approved: false }) } }, { upsert: true });
  }
  return { email: normalizedEmail, action: existing ? 'updated' : 'created' };
}
