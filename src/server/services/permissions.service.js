// Role → permissions matrix, stored in MongoDB (Setting key 'rolePermissions') and edited
// from Dashboard → Roles & Permissions. Admins always have every permission (hardcoded in
// src/config/permissions.js `can()`), so the matrix only covers faculty / student / alumni
// and an admin can never lock themselves out.
import connectDB from '@/lib/db';
import Setting from '@/models/Setting';
import { ALL_PERMISSIONS, CONFIGURABLE_ROLES, DEFAULT_ROLE_PERMISSIONS, sanitizePermissions } from '@/config/permissions';

const KEY = 'rolePermissions';

// Short cache so every API request doesn't hit MongoDB for the matrix; saving clears it.
// Other server instances pick changes up within CACHE_MS — no re-login needed either way,
// because permissions are resolved fresh from the user's role on each request.
const CACHE_MS = 10 * 1000;
const cache = (globalThis.__usaccRolePermissionsCache ??= { value: null, expires: 0 });

function normalize(value) {
  const matrix = {};
  for (const role of CONFIGURABLE_ROLES) {
    matrix[role] = Array.isArray(value?.[role]) ? sanitizePermissions(value[role]) : [...DEFAULT_ROLE_PERMISSIONS[role]];
  }
  return matrix;
}

export async function getRolePermissions() {
  if (cache.value && cache.expires > Date.now()) return cache.value;
  await connectDB();
  const doc = await Setting.findOne({ key: KEY }).lean().catch(() => null);
  const matrix = normalize(doc?.value);
  cache.value = matrix;
  cache.expires = Date.now() + CACHE_MS;
  return matrix;
}

// Permission keys a role effectively has right now (admin = all).
export async function permissionsForRole(role) {
  if (role === 'admin') return [...ALL_PERMISSIONS];
  const matrix = await getRolePermissions();
  return matrix[role] ? [...matrix[role]] : [];
}

export async function saveRolePermissions(input, { userId } = {}) {
  const matrix = normalize(input);
  await connectDB();
  await Setting.findOneAndUpdate(
    { key: KEY },
    { $set: { value: matrix, updatedBy: userId } },
    { upsert: true, returnDocument: 'after' }
  );
  cache.value = matrix;
  cache.expires = Date.now() + CACHE_MS;
  return matrix;
}

export async function resetRolePermissions({ userId } = {}) {
  return saveRolePermissions(structuredClone(DEFAULT_ROLE_PERMISSIONS), { userId });
}
