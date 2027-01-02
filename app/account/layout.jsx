import AccountShell from '@/components/account/AccountShell';

// Authenticated area: never ISR/static — always rendered per request.
export const dynamic = 'force-dynamic';

export const metadata = { title: 'My Account', robots: { index: false, follow: false } };

export default function AccountLayout({ children }) {
  return <AccountShell>{children}</AccountShell>;
}
