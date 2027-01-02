import { route } from '@/server/http';
import * as drive from '@/server/controllers/drive.controller';

export const dynamic = 'force-dynamic';

// Admin: Google Drive connection (Dashboard → Settings → Google Drive)
export const GET = route(drive.status, { permission: 'drive.view' });
export const PUT = route(drive.saveCredentials, { permission: 'drive.edit', adminOnly: true });
export const DELETE = route(drive.disconnect, { permission: 'drive.edit', adminOnly: true });
