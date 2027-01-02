import { route } from '@/server/http';
import * as users from '@/server/controllers/user.controller';

export const dynamic = 'force-dynamic';

export const GET = route(users.show, { permission: 'users.view' });
export const PATCH = route(users.update, { permission: 'users.edit' });
export const DELETE = route(users.remove, { permission: 'users.delete' });
