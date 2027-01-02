import { Suspense } from 'react';
import { ForgotPasswordView } from '@/views/PasswordResetView';
import Spinner from '@/components/ui/Spinner';

export const metadata = { title: 'Forgot password', robots: { index: false, follow: false } };

export default function Page() {
  return (
    <Suspense fallback={<Spinner className="min-h-screen" />}>
      <ForgotPasswordView />
    </Suspense>
  );
}
