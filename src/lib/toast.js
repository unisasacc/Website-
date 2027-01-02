'use client';
// Tiny toast bus for the dashboard: call toast.success()/toast.error() from
// anywhere; <ToastHost/> (mounted in DashboardShell) renders them stacked in
// a corner and auto-dismisses. No context/provider plumbing needed.
export const TOAST_EVENT = 'sacc:toast';

function push(type, message) {
  if (!message || typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(TOAST_EVENT, { detail: { type, message: String(message) } }));
}

export const toast = {
  success: (message) => push('success', message),
  error: (message) => push('error', message),
  info: (message) => push('info', message),
};
