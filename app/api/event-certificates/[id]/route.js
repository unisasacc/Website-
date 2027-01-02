import { route } from '@/server/http';
import * as events from '@/server/controllers/event-certificate.controller';

export const PATCH = route(events.updateCertificate, { permission: 'eventCertificates.edit' });
export const DELETE = route(events.removeCertificate, { permission: 'eventCertificates.delete' });
