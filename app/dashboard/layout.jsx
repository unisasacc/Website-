import DashboardShell from '@/components/dashboard/DashboardShell';

// Authenticated area: never ISR/static — always rendered per request.
export const dynamic = 'force-dynamic';

export const metadata = { title: 'Dashboard', robots: { index: false, follow: false } };

export default function DashboardLayout({ children }) {
  return <DashboardShell>{children}</DashboardShell>;
}
