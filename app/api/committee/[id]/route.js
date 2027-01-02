import { route } from '@/server/http';
import * as executives from '@/server/controllers/executive.controller';

export const PATCH = route(executives.updatePosition, { permission: 'executives.edit' });
export const DELETE = route(executives.removePosition, { permission: 'executives.delete' });
