// Role → permissions matrix, stored in MongoDB (Setting key 'rolePermissions') and edited
// from Dashboard → Roles & Permissions. Admins always have every permission (hardcoded in
// src/config/permissions.js `can()`), so the matrix only covers faculty / student / alumni
// and an admin can never lock themselves out.
import connectDB from '@/lib/db';
import Setting from '@/models/Setting';
import { ALL_PERMISSIONS, CONFIGURABLE_ROLES, DEFAULT_ROLE_PERMISSIONS, sanitizePermissions } from '@/config/permissions';

const KEY = 'rolePermissions';
const MIGRATION_KEY = 'rolePermissionsMigrations';
// One-time trim (Batch B): faculty defaults used to include personal-data areas.
// A saved matrix overrides the defaults, so changing defaults alone would leave
// faculty with membership applications, contact messages, pending alumni and
// advisor signatures. The first permissions read after deploy removes those four
// from the SAVED faculty list and records the version; afterwards an admin may
// re-grant any of them in Dashboard → Roles & Permissions and it will stick.
const FACULTY_PII_TRIM = { version: 'facultyPiiTrimV1', remove: ['membership.view', 'messages.view', 'alumni.view', 'certificates.signature'] };
let migrationPromise = null;

async function runFacultyPiiTrim() {
  const flag = await Setting.findOne({ key: MIGRATION_KEY }).lean().catch(() => null);
  if (flag?.value?.[FACULTY_PII_TRIM.version]) return;
  const doc = await Setting.findOne({ key: KEY }).lean().catch(() => null);
  if (doc?.value) {
    const matrix = normalize(doc.value);
    const before = matrix.faculty.length;
    matrix.faculty = matrix.faculty.filter((k) => !FACULTY_PII_TRIM.remove.includes(k));
    if (matrix.faculty.length !== before) {
      await Setting.updateOne({ key: KEY }, { $set: { value: matrix } });
      cache.value = null;
      cache.expires = 0;
      console.info('Role permissions: one-time faculty PII trim applied to the saved matrix.');
    }
  }
  await Setting.updateOne(
    { key: MIGRATION_KEY },
    { $set: { [`value.${FACULTY_PII_TRIM.version}`]: new Date().toISOString() } },
    { upsert: true }
  );
}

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
  // One-time saved-matrix migration (see FACULTY_PII_TRIM). A failure here must not
  // break permission checks; it retries on a later read because the flag is unset.
  migrationPromise ??= runFacultyPiiTrim().catch((error) => {
    migrationPromise = null;
    console.error('Role permissions migration failed:', error.message);
  });
  await migrationPromise;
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
