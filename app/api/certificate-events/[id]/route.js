import { route } from '@/server/http';
import * as events from '@/server/controllers/event-certificate.controller';

export const dynamic = 'force-dynamic';

export const GET = route(events.show, { permission: 'eventCertificates.view' });
export const PATCH = route(events.update, { permission: 'eventCertificates.edit' });
export const DELETE = route(events.remove, { permission: 'eventCertificates.delete' });
