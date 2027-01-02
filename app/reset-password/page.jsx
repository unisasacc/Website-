import { Suspense } from 'react';
import { ResetPasswordView } from '@/views/PasswordResetView';
import Spinner from '@/components/ui/Spinner';

export const metadata = { title: 'Reset password', robots: { index: false, follow: false } };

export default function Page() {
  return (
    <Suspense fallback={<Spinner className="min-h-screen" />}>
      <ResetPasswordView />
    </Suspense>
  );
}
