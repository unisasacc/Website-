'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { FaCheckCircle, FaExclamationCircle, FaInfoCircle, FaTimes } from 'react-icons/fa';
import { TOAST_EVENT } from '@/lib/toast';
import { cn } from '@/lib/utils';

const STYLES = {
  success: 'border-green-500/40 text-green-700 dark:text-green-300',
  error: 'border-red-500/40 text-red-700 dark:text-red-300',
  info: 'border-orange-500/40 text-orange-700 dark:text-orange-300',
};
const ICONS = { success: FaCheckCircle, error: FaExclamationCircle, info: FaInfoCircle };

// Renders toasts sent via src/lib/toast.js. Mounted once in DashboardShell.
export default function ToastHost() {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id) => setToasts((list) => list.filter((t) => t.id !== id)), []);

  useEffect(() => {
    const onToast = (e) => {
      const { type = 'info', message } = e.detail || {};
      if (!message) return;
      const id = nextId.current++;
      setToasts((list) => [...list.slice(-3), { id, type, message }]);
      window.setTimeout(() => dismiss(id), type === 'error' ? 7000 : 4500);
    };
    window.addEventListener(TOAST_EVENT, onToast);
    return () => window.removeEventListener(TOAST_EVENT, onToast);
  }, [dismiss]);

  if (!toasts.length) return null;
  return (
    <div className="pointer-events-none fixed bottom-4 left-4 right-4 z-[90] flex flex-col items-stretch gap-2 sm:left-auto sm:right-6 sm:w-96" role="status" aria-live="polite">
      {toasts.map(({ id, type, message }) => {
        const Icon = ICONS[type] || FaInfoCircle;
        return (
          <div
            key={id}
            className={cn(
              'pointer-events-auto flex items-start gap-2.5 rounded-xl border bg-surface px-4 py-3 text-sm font-medium shadow-lg motion-safe:animate-[slide-in_0.25s_ease-out]',
              STYLES[type] || STYLES.info
            )}
          >
            <Icon aria-hidden className="mt-0.5 shrink-0" />
            <span className="min-w-0 flex-1 text-ink-2">{message}</span>
            <button type="button" onClick={() => dismiss(id)} aria-label="Dismiss" className="-m-1 flex h-10 w-10 shrink-0 items-center justify-center rounded-md text-subtle hover:bg-line/10 hover:text-ink">
              <FaTimes aria-hidden />
            </button>
          </div>
        );
      })}
    </div>
  );
}
