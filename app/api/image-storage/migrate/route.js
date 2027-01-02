import { route } from '@/server/http';
import * as imageStorage from '@/server/controllers/image-storage.controller';

export const dynamic = 'force-dynamic';
export const maxDuration = 120;

// Migrate old images to the saved Cloudinary account (Settings → Image Storage, admins only)
export const POST = route(imageStorage.migrate, { permission: 'imageStorage.migrate', adminOnly: true });
