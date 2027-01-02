'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { api, apiError } from '@/lib/api-client';
import AuthCard, { AuthButton, AuthError, AuthInput } from '@/components/auth/AuthCard';

const Notice = ({ children }) =>
  children ? (
    <p role="status" className="rounded-lg border border-green-500/40 bg-green-500/10 px-3 py-2 text-sm text-green-700 dark:text-green-300">{children}</p>
  ) : null;

const signInFooter = (
  <>
    Remembered it?{' '}
    <Link href="/login" className="font-semibold text-orange-600 dark:text-orange-400 hover:text-orange-700 dark:hover:text-orange-300">Sign in</Link>
  </>
);

// /forgot-password — request a reset link (the answer is the same whether or
// not the address has an account, so this page cannot probe membership)
export function ForgotPasswordView() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const res = await api.post('/auth/forgot-password', { email });
      setNotice(res.data.message);
    } catch (err) {
      setError(apiError(err, 'Could not send the reset link. Try again in a few minutes.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard title="Forgot your password?" subtitle="We will email you a link to choose a new one." footer={signInFooter}>
      <form onSubmit={submit} className="space-y-4">
        <AuthError>{error}</AuthError>
        <Notice>{notice}</Notice>
        <AuthInput label="Email" name="email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <AuthButton disabled={busy}>{busy ? 'Sending…' : 'Email me a reset link'}</AuthButton>
        <p className="text-xs text-subtle">No email after a few minutes? Check spam, then ask a club admin — email sending may be turned off in Settings.</p>
      </form>
    </AuthCard>
  );
}

// /reset-password?token=… — choose the new password (link is single-use, 1 hour)
export function ResetPasswordView() {
  const token = useSearchParams()?.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const submit = async (e) => {
    e.preventDefault();
    if (password !== confirm) {
      setError('The passwords do not match.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const res = await api.post('/auth/reset-password', { token, newPassword: password });
      setNotice(res.data.message);
    } catch (err) {
      setError(apiError(err, 'Could not reset your password.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthCard title="Choose a new password" subtitle="At least 8 characters. Every existing session will be signed out." footer={signInFooter}>
      {notice ? (
        <div className="space-y-4">
          <Notice>{notice}</Notice>
          <Link href="/login" className="flex h-11 w-full items-center justify-center rounded-lg bg-gradient-to-r from-red-600 to-orange-500 text-sm font-semibold text-white shadow-lg shadow-orange-500/20 hover:opacity-90">
            Sign in
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <AuthError>{error}</AuthError>
          {!token && <AuthError>This page needs the link from your email. Request a new one from “Forgot your password?”.</AuthError>}
          <AuthInput label="New password" name="password" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
          <AuthInput label="Confirm new password" name="confirm" type="password" autoComplete="new-password" minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
          <AuthButton disabled={busy || !token}>{busy ? 'Updating…' : 'Update password'}</AuthButton>
        </form>
      )}
    </AuthCard>
  );
}

// /verify-email?token=… — opening the emailed link verifies the address
export function VerifyEmailView() {
  const token = useSearchParams()?.get('token') || '';
  const [state, setState] = useState({ busy: true, error: '', notice: '' });
  const sent = useRef(false);

  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    if (!token) {
      setState({ busy: false, error: 'This page needs the link from your email.', notice: '' });
      return;
    }
    api
      .post('/auth/verify-email', { token })
      .then((res) => setState({ busy: false, error: '', notice: res.data.message }))
      .catch((err) => setState({ busy: false, error: apiError(err, 'This verification link is invalid or has expired.'), notice: '' }));
  }, [token]);

  return (
    <AuthCard title="Verify your email" subtitle="Confirming your address for the club website." footer={signInFooter}>
      <div className="space-y-4">
        {state.busy && <p className="text-sm text-muted">Verifying…</p>}
        <AuthError>{state.error}</AuthError>
        <Notice>{state.notice}</Notice>
        {state.notice && (
          <Link href="/login" className="flex h-11 w-full items-center justify-center rounded-lg bg-gradient-to-r from-red-600 to-orange-500 text-sm font-semibold text-white shadow-lg shadow-orange-500/20 hover:opacity-90">
            Sign in
          </Link>
        )}
      </div>
    </AuthCard>
  );
}
