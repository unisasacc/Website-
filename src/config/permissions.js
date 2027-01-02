// Role-based permissions for the dashboard (Dashboard → Roles & Permissions).
//
// Roles: admin (full access, always — hardcoded, cannot be reduced), faculty, student, alumni.
// What faculty / student / alumni may do is stored in MongoDB (Setting key 'rolePermissions',
// see src/server/services/permissions.service.js) and edited by admins in the dashboard.
// This catalog is the single list of grantable permissions; the API enforces them server-side
// (src/server/http.js `permission` option) and the sidebar/pages hide what a role cannot view.

export const PERMISSION_GROUPS = [
  {
    key: 'dashboard',
    label: 'Dashboard',
    permissions: [
      { key: 'dashboard.view', label: 'View dashboard home & statistics' },
      { key: 'dashboard.traffic', label: 'View traffic analytics' },
    ],
  },
  {
    key: 'news',
    label: 'News & Events',
    permissions: [
      { key: 'news.view', label: 'View posts incl. drafts' },
      { key: 'news.create', label: 'Create posts' },
      { key: 'news.edit', label: 'Edit posts' },
      { key: 'news.publish', label: 'Publish / unpublish posts' },
      { key: 'news.delete', label: 'Delete posts' },
    ],
  },
  {
    key: 'executives',
    label: 'Executives',
    permissions: [
      { key: 'executives.view', label: 'View executives & committee' },
      { key: 'executives.create', label: 'Add executives / positions' },
      { key: 'executives.edit', label: 'Edit executives / positions' },
      { key: 'executives.delete', label: 'Delete executives / positions' },
    ],
  },
  {
    key: 'alumni',
    label: 'Alumni',
    permissions: [
      { key: 'alumni.view', label: 'View alumni incl. pending' },
      { key: 'alumni.create', label: 'Add alumni' },
      { key: 'alumni.edit', label: 'Edit alumni' },
      { key: 'alumni.approve', label: 'Approve / reject alumni & requests' },
      { key: 'alumni.delete', label: 'Delete alumni' },
    ],
  },
  {
    key: 'gallery',
    label: 'Gallery',
    permissions: [
      { key: 'gallery.view', label: 'View gallery manager' },
      { key: 'gallery.upload', label: 'Upload / import photos' },
      { key: 'gallery.edit', label: 'Edit / reorder / replace photos' },
      { key: 'gallery.delete', label: 'Delete photos' },
    ],
  },
  {
    key: 'pages',
    label: 'Website Pages',
    permissions: [
      { key: 'about.view', label: 'View About page editor' },
      { key: 'about.edit', label: 'Edit About page' },
      { key: 'constitution.view', label: 'View Constitution manager' },
      { key: 'constitution.edit', label: 'Edit constitution / upload PDFs' },
      { key: 'projects.view', label: 'View Project Showcase editor' },
      { key: 'projects.edit', label: 'Edit Project Showcase' },
    ],
  },
  {
    key: 'certificates',
    label: 'Certificates',
    permissions: [
      { key: 'certificates.view', label: 'View executive certificates' },
      { key: 'certificates.issue', label: 'Issue certificates & manage signers' },
      { key: 'certificates.edit', label: 'Edit certificates & wording' },
      { key: 'certificates.delete', label: 'Delete certificates' },
      { key: 'certificates.signature', label: 'View / download advisor signature images' },
      { key: 'eventCertificates.view', label: 'View event certificates' },
      { key: 'eventCertificates.create', label: 'Create event certificate events' },
      { key: 'eventCertificates.edit', label: 'Edit event certificates & recipients' },
      { key: 'eventCertificates.delete', label: 'Delete event certificates' },
    ],
  },
  {
    key: 'membership',
    label: 'Membership',
    permissions: [
      { key: 'membership.view', label: 'View membership applications & members' },
      { key: 'membership.review', label: 'Approve / reject / convert applications' },
      { key: 'membership.delete', label: 'Delete applications' },
    ],
  },
  {
    key: 'payments',
    label: 'Payments & Donations',
    permissions: [
      { key: 'payments.view', label: 'View payments & donations' },
      { key: 'payments.create', label: 'Add payments' },
      { key: 'payments.edit', label: 'Review / remind payments' },
      { key: 'payments.delete', label: 'Delete payments' },
      { key: 'paymentMethods.view', label: 'View payment methods' },
      { key: 'paymentMethods.edit', label: 'Edit payment methods' },
    ],
  },
  {
    key: 'users',
    label: 'Users',
    permissions: [
      { key: 'users.view', adminOnly: true, label: 'View users' },
      { key: 'users.create', adminOnly: true, label: 'Create users' },
      { key: 'users.edit', adminOnly: true, label: 'Edit users / approve accounts' },
      { key: 'users.roles', adminOnly: true, label: 'Change user roles' },
      { key: 'users.delete', adminOnly: true, label: 'Delete users' },
    ],
  },
  {
    key: 'messages',
    label: 'Contact Messages',
    permissions: [
      { key: 'messages.view', label: 'View contact messages' },
      { key: 'messages.edit', label: 'Mark messages read / replied' },
      { key: 'messages.delete', label: 'Delete messages' },
    ],
  },
  {
    key: 'logs',
    label: 'Security Logs',
    permissions: [{ key: 'logs.view', label: 'View login history & user activity' }],
  },
  {
    key: 'media',
    label: 'Media Uploads',
    permissions: [{ key: 'media.upload', label: 'Upload images & videos (editor, covers, photos)' }],
  },
  {
    key: 'settings',
    label: 'Settings',
    permissions: [
      { key: 'settings.view', label: 'View settings page' },
      { key: 'settings.edit', adminOnly: true, label: 'Edit general settings (site, contact, membership)' },
      { key: 'imageStorage.view', label: 'View image storage settings' },
      { key: 'imageStorage.edit', adminOnly: true, label: 'Change image storage / Cloudinary account' },
      { key: 'imageStorage.migrate', adminOnly: true, label: 'Run old-image migration' },
      { key: 'drive.view', label: 'View Google Drive status' },
      { key: 'drive.edit', adminOnly: true, label: 'Connect / disconnect Google Drive, save credentials' },
      { key: 'email.view', label: 'View email (SMTP) settings' },
      { key: 'email.edit', adminOnly: true, label: 'Edit email settings / send test email' },
    ],
  },
  {
    key: 'roles',
    label: 'Roles & Permissions',
    permissions: [
      { key: 'roles.view', label: 'View roles & permissions' },
      { key: 'roles.edit', adminOnly: true, label: 'Change role permissions' },
    ],
  },
];

export const ALL_PERMISSIONS = PERMISSION_GROUPS.flatMap((g) => g.permissions.map((p) => p.key));

// Admin-equivalent permissions: they can take over accounts, grant themselves more access, or
// change stored credentials (SMTP / Drive / Cloudinary), so they can NEVER be granted to a
// non-admin role. The matrix UI shows them locked, sanitizePermissions() strips them from any
// saved matrix, and can() refuses them for non-admins even if an old matrix still contains them.
export const ADMIN_ONLY_PERMISSIONS = new Set(
  PERMISSION_GROUPS.flatMap((g) => g.permissions.filter((p) => p.adminOnly).map((p) => p.key))
);
export const isAdminOnlyPermission = (key) => ADMIN_ONLY_PERMISSIONS.has(key);
export const PERMISSION_SET = new Set(ALL_PERMISSIONS);

// Roles an admin can configure in the matrix (admin always has everything).
export const CONFIGURABLE_ROLES = ['faculty', 'student', 'alumni'];

// Used until an admin saves a matrix. Faculty = content-focused (news, gallery,
// certificates viewing); personal-data areas are OFF by default — membership
// applications, contact messages, pending alumni and advisor signature images are
// admin territory unless an admin deliberately grants them in the matrix.
// Students/alumni keep exactly what they had before (no dashboard access).
export const DEFAULT_ROLE_PERMISSIONS = {
  faculty: [
    'dashboard.view',
    'news.view', 'news.create', 'news.edit', 'news.publish',
    'executives.view',
    'gallery.view', 'gallery.upload', 'gallery.edit',
    'about.view',
    'constitution.view',
    'projects.view',
    'certificates.view',
    'eventCertificates.view',
    'media.upload',
  ],
  student: [],
  alumni: [],
};

// user/session = { role, permissions } — admin can do everything, always.
export function can(user, permission) {
  if (!user || !permission) return false;
  if (user.role === 'admin') return true;
  if (isAdminOnlyPermission(permission)) return false;
  return Array.isArray(user.permissions) && user.permissions.includes(permission);
}

export function canAny(user, permissions) {
  return (permissions || []).some((p) => can(user, p));
}

// Dashboard access = admin, or any granted permission at all.
export function canAccessDashboard(user) {
  return Boolean(user) && (user.role === 'admin' || (Array.isArray(user.permissions) && user.permissions.length > 0));
}

// Keep only known, grantable permission keys (admin-only keys are stripped), de-duplicated,
// in catalog order. This is what a saved role matrix is allowed to contain.
export function sanitizePermissions(list) {
  const set = new Set(Array.isArray(list) ? list.filter((k) => PERMISSION_SET.has(k) && !isAdminOnlyPermission(k)) : []);
  return ALL_PERMISSIONS.filter((k) => set.has(k));
}
