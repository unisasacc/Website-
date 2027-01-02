import { route } from '@/server/http';
import * as membership from '@/server/controllers/membership.controller';

export const PATCH = route(membership.review, { permission: 'membership.review' });
export const DELETE = route(membership.remove, { permission: 'membership.delete' });
