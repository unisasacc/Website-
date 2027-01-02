import { route } from '@/server/http';
import * as certificates from '@/server/controllers/certificate.controller';

export const PATCH = route(certificates.update, { permission: 'certificates.edit' });
export const DELETE = route(certificates.remove, { permission: 'certificates.delete' });
