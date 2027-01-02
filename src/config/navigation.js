import { TbLayoutDashboard } from 'react-icons/tb';
import { FaGlobe, FaEnvelope, FaNewspaper, FaUsers, FaUserTie, FaUserGraduate, FaIdCard, FaLock, FaInfoCircle, FaUserPlus, FaCog, FaSignInAlt, FaHistory, FaImages, FaMoneyBillWave, FaCertificate, FaAward, FaWallet, FaQrcode, FaHandHoldingHeart, FaLightbulb, FaBookOpen, FaUserShield } from 'react-icons/fa';

// Public site navigation (Navbar + Footer)
export const mainNav = [
  { label: 'Home', href: '/' },
  { label: 'About', href: '/about' },
  { label: 'Constitution', href: '/constitution' },
  { label: 'Executives', href: '/executives' },
  { label: 'Alumni', href: '/alumni' },
  { label: 'News', href: '/news' },
  { label: 'Gallery', href: '/gallery' },
  { label: 'Club Members', href: '/members', auth: true }, // members-only page: visitors go to sign in (kept out of footer & sitemap)
  { label: 'Contact', href: '/contact' },
  { label: 'Join Us', href: '/join' },
];

// Footer "Explore" column — the main menu without these pages, plus certificate verification
const FOOTER_HIDDEN = ['/gallery', '/join'];
export const footerNav = [...mainNav.filter((link) => !link.auth && !FOOTER_HIDDEN.includes(link.href)), { label: 'Verify Certificate', href: '/certificates' }];

export const legalNav = [
  { label: 'Terms of Use', href: '/legal/termsofuse' },
  { label: 'Privacy Policy', href: '/legal/appprivacypolicy' },
  { label: 'Cookie Policy', href: '/legal/cookiepolicy' },
  { label: 'Refund Policy', href: '/legal/refundpolicy' },
];

// Dashboard sidebar. `permission` = what a non-admin role needs to see the item
// (Dashboard → Roles & Permissions); admins see everything. No permission = always visible.
export const dashboardNav = [
  {
    title: 'Overview',
    items: [
      { label: 'Dashboard', href: '/dashboard', icon: TbLayoutDashboard, permission: 'dashboard.view' },
      { label: 'Traffic Analytics', href: '/dashboard/traffic', icon: FaGlobe, permission: 'dashboard.traffic' },
    ],
  },
  {
    title: 'Content',
    items: [
      { label: 'News & Events', href: '/dashboard/news', icon: FaNewspaper, permission: 'news.view' },
      { label: 'Executives', href: '/dashboard/executives', icon: FaUserTie, permission: 'executives.view' },
      { label: 'Alumni', href: '/dashboard/alumni', icon: FaUserGraduate, permission: 'alumni.view' },
      { label: 'Gallery', href: '/dashboard/gallery', icon: FaImages, permission: 'gallery.view' },
      { label: 'About Page', href: '/dashboard/about', icon: FaInfoCircle, permission: 'about.view' },
      { label: 'Constitution', href: '/dashboard/constitution', icon: FaBookOpen, permission: 'constitution.view' },
      { label: 'Project Showcase', href: '/dashboard/projects', icon: FaLightbulb, permission: 'projects.view' },
    ],
  },
  {
    title: 'Certificates',
    items: [
      { label: 'Executive Certificates', href: '/dashboard/certificates', icon: FaCertificate, permission: 'certificates.view' },
      { label: 'Event Certificates', href: '/dashboard/event-certificates', icon: FaAward, permission: 'eventCertificates.view' },
      { label: 'Verify Page', href: '/certificates', icon: FaQrcode, external: true }, // public page
    ],
  },
  {
    title: 'People',
    items: [
      { label: 'Membership', href: '/dashboard/membership', icon: FaUserPlus, permission: 'membership.view' },
      { label: 'Payments', href: '/dashboard/payments', icon: FaMoneyBillWave, permission: 'payments.view' },
      { label: 'Payment Methods', href: '/dashboard/payment-methods', icon: FaWallet, permission: 'paymentMethods.view' },
      { label: 'Users', href: '/dashboard/users', icon: FaUsers, permission: 'users.view' },
    ],
  },
  {
    title: 'Security',
    items: [
      { label: 'Login History', href: '/dashboard/login-history', icon: FaSignInAlt, permission: 'logs.view' },
      { label: 'User Activity', href: '/dashboard/activity', icon: FaHistory, permission: 'logs.view' },
    ],
  },
  {
    title: 'Inbox',
    items: [{ label: 'Contact Messages', href: '/dashboard/contact-messages', icon: FaEnvelope, permission: 'messages.view' }],
  },
  {
    title: 'System',
    items: [
      { label: 'Settings', href: '/dashboard/settings', icon: FaCog, permission: ['settings.view', 'imageStorage.view', 'drive.view', 'email.view'] },
      { label: 'Roles & Permissions', href: '/dashboard/roles', icon: FaUserShield, permission: 'roles.view' },
      { label: 'My Profile', href: '/dashboard/profile', icon: FaIdCard },
    ],
  },
];

// Tabs on /account (students & alumni)
export const accountNav = [
  { label: 'Profile', href: '/account', icon: FaIdCard },
  { label: 'Password', href: '/account/security', icon: FaLock },
  { label: 'Club Members', href: '/account/members', icon: FaUsers, roles: ['student'] },
  { label: 'Payments', href: '/account/payments', icon: FaMoneyBillWave, roles: ['student'] },
  { label: 'Donate', href: '/account/payments', icon: FaHandHoldingHeart, roles: ['alumni'] }, // same page, donation form for alumni
  { label: 'Certificates', href: '/account/certificates', icon: FaCertificate, roles: ['student', 'alumni'] },
];

// Routes where the public Navbar/Footer are hidden
export const appOnlyRoutes = ['/dashboard', '/account', '/login', '/register'];
