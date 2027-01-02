import { route } from '@/server/http';
import * as membership from '@/server/controllers/membership.controller';

export const dynamic = 'force-dynamic';

export const GET = route(membership.photo, { permission: 'membership.view' });
export const PUT = route(membership.updatePhoto, { permission: 'membership.review' });
