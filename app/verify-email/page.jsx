import { Suspense } from 'react';
import { VerifyEmailView } from '@/views/PasswordResetView';
import Spinner from '@/components/ui/Spinner';

export const metadata = { title: 'Verify email', robots: { index: false, follow: false } };

export default function Page() {
  return (
    <Suspense fallback={<Spinner className="min-h-screen" />}>
      <VerifyEmailView />
    </Suspense>
  );
}
