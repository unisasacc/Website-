import { route } from '@/server/http';
import * as users from '@/server/controllers/user.controller';

export const dynamic = 'force-dynamic';

export const GET = route(users.list, { permission: 'users.view' });
export const POST = route(users.create, { permission: 'users.create' });
