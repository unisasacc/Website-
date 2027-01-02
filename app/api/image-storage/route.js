import { route } from '@/server/http';
import * as imageStorage from '@/server/controllers/image-storage.controller';

export const dynamic = 'force-dynamic';

// Image storage (Dashboard → Settings → Image Storage): default destination for image uploads
export const GET = route(imageStorage.show, { auth: true });
export const PUT = route(imageStorage.update, { permission: 'imageStorage.edit', adminOnly: true });
