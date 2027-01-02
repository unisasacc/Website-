import { route } from '@/server/http';
import * as settings from '@/server/controllers/settings.controller';

export const dynamic = 'force-dynamic';

// Which permission each settings key needs to save (Dashboard → Roles & Permissions).
// Anything not listed is general site settings.
const EDIT_PERMISSION = {
  about: 'about.edit',
  projects: 'projects.edit',
  constitution: 'constitution.edit',
  payments: 'paymentMethods.edit',
  email: 'email.edit',
  certificate: 'certificates.edit',
};

export const GET = route(settings.show);
export const PUT = route(settings.update, {
  permission: ({ params }) => EDIT_PERMISSION[params.key] || 'settings.edit',
});
