import { route } from '@/server/http';
import * as alumni from '@/server/controllers/alumni.controller';

export const PATCH = route(alumni.update, { permission: 'alumni.edit' });
export const DELETE = route(alumni.remove, { permission: 'alumni.delete' });
