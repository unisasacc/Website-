import { route } from '@/server/http';
import * as payments from '@/server/controllers/payment.controller';

export const PATCH = route(payments.review, { permission: 'payments.edit' });
export const DELETE = route(payments.remove, { permission: 'payments.delete' });
