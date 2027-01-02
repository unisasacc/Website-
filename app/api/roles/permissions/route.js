import { route } from '@/server/http';
import * as roles from '@/server/controllers/roles.controller';

export const dynamic = 'force-dynamic';

export const GET = route(roles.show, { permission: 'roles.view' });
export const PUT = route(roles.update, { permission: 'roles.edit', adminOnly: true });
