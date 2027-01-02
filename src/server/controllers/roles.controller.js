import { ok, readJson } from '@/server/http';
import { PERMISSION_GROUPS, CONFIGURABLE_ROLES, DEFAULT_ROLE_PERMISSIONS } from '@/config/permissions';
import * as permissions from '@/server/services/permissions.service';

// GET /api/roles/permissions — catalog + current matrix + defaults (roles.view)
export async function show() {
  return ok({
    groups: PERMISSION_GROUPS,
    roles: CONFIGURABLE_ROLES,
    matrix: await permissions.getRolePermissions(),
    defaults: DEFAULT_ROLE_PERMISSIONS,
  });
}

// PUT /api/roles/permissions — { matrix } saves, { reset: true } restores defaults (roles.edit)
export async function update({ req, session }) {
  const body = await readJson(req);
  const matrix = body.reset
    ? await permissions.resetRolePermissions({ userId: session._id })
    : await permissions.saveRolePermissions(body.matrix || {}, { userId: session._id });
  return ok({ matrix }, body.reset ? 'Permissions reset to defaults.' : 'Role permissions saved.');
}
