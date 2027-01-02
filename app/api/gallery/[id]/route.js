import { route } from '@/server/http';
import * as gallery from '@/server/controllers/gallery.controller';

export const PATCH = route(gallery.update, { permission: 'gallery.edit' });
export const DELETE = route(gallery.remove, { permission: 'gallery.delete' });
