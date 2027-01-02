'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { dashboardNav } from '@/config/navigation';
import { HiMenuAlt2 } from 'react-icons/hi';
import useAuth from '@/hooks/useAuth';
import Skeleton from '@/components/ui/Skeleton';
import { DashboardSkeleton } from '@/components/loading/PageSkeletons';
import Logo from '@/components/layout/Logo';
import ThemeToggle from '@/components/layout/ThemeToggle';
import Sidebar from './Sidebar';
import ToastHost from '@/components/ui/Toast';

// Which permission each dashboard page needs (longest matching prefix wins).
// /dashboard/profile has none — every dashboard user can edit their own profile.
const PAGE_PERMISSIONS = dashboardNav
  .flatMap((g) => g.items)
  .filter((i) => i.permission && i.href.startsWith('/dashboard'))
  .sort((a, b) => b.href.length - a.href.length);

export default function DashboardShell({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { user, loading, can, canAccessDashboard } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  // Covers a session that expired while the page was open, and roles with no dashboard access.
  useEffect(() => {
    if (!loading && !user) router.replace('/login');
    else if (!loading && user && !canAccessDashboard) router.replace('/account');
  }, [loading, user, canAccessDashboard, router]);

  if (loading || !user || !canAccessDashboard) {
    return (
      <div className="min-h-screen bg-canvas">
        <aside className="fixed inset-y-0 left-0 hidden w-64 border-r border-line/10 bg-surface p-5 lg:block" aria-hidden>
          <Skeleton className="h-8 w-28" />
          {Array.from({ length: 9 }, (_, i) => <Skeleton key={i} className="mt-5 h-5 w-40" />)}
        </aside>
        <div className="lg:pl-64">
          <div className="mx-auto max-w-[1600px] p-4 md:p-8">
            <DashboardSkeleton />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas">
      {sidebarOpen && <div className="fixed inset-0 z-40 bg-black/50 lg:hidden" onClick={() => setSidebarOpen(false)} />}

      <aside
        className={`fixed inset-y-0 left-0 z-50 transition-transform lg:translate-x-0 ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <Sidebar onClose={() => setSidebarOpen(false)} />
      </aside>

      <div className="lg:pl-64">
        <div className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-line/10 bg-surface px-4 lg:hidden">
          <Logo />
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button type="button" onClick={() => setSidebarOpen(true)} className="rounded p-2 text-body hover:bg-line/10" aria-label="Open menu">
              <HiMenuAlt2 size={22} />
            </button>
          </div>
        </div>
        <ToastHost />
        <main className="mx-auto max-w-[1600px] p-4 md:p-8">
          {(() => {
            const page = PAGE_PERMISSIONS.find((i) => (i.href === '/dashboard' ? pathname === i.href : pathname.startsWith(i.href)));
            const allowed = !page || (Array.isArray(page.permission) ? page.permission.some((x) => can(x)) : can(page.permission));
            if (allowed) return children;
            const first = PAGE_PERMISSIONS.find((i) => (Array.isArray(i.permission) ? i.permission.some((x) => can(x)) : can(i.permission)));
            return (
              <div className="mx-auto mt-16 max-w-md rounded-2xl border border-line/10 bg-surface p-8 text-center">
                <h1 className="text-xl font-semibold">No access to this section</h1>
                <p className="mt-2 text-sm text-subtle">
                  Your role ({user.role}) does not have permission to open {page.label}. Ask an admin to grant it in
                  Dashboard → Roles &amp; Permissions.
                </p>
                {first && (
                  <Link href={first.href} className="mt-5 inline-block rounded-lg bg-primary-600 px-4 py-2 text-sm font-medium text-white">
                    Go to {first.label}
                  </Link>
                )}
              </div>
            );
          })()}
        </main>
      </div>
    </div>
  );
}
