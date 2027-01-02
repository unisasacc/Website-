'use client';
import { useMemo, useState } from 'react';
import { FaCheck, FaLock, FaUndo, FaUserShield } from 'react-icons/fa';
import useApi from '@/hooks/useApi';
import useAuth from '@/hooks/useAuth';
import { apiSecure, apiError } from '@/lib/api-client';
import { ROLE_LABELS } from '@/config/profiles';
import { cn } from '@/lib/utils';
import PageTitle from '@/components/dashboard/PageTitle';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Alert from '@/components/ui/Alert';
import { FormSkeleton } from '@/components/loading/PageSkeletons';
import ConfirmDialog from '@/components/ui/ConfirmDialog';
import { toast } from '@/lib/toast';

// Dashboard → Roles & Permissions. Admins choose what Faculty / Student / Alumni may do.
// Admin always has full access and is not shown as a column (it cannot be reduced).
export default function RolesManager() {
  const { can } = useAuth();
  const editable = can('roles.edit');
  const { data, loading, error } = useApi('/roles/permissions', { select: (res) => res.data });
  const [draft, setDraft] = useState(null); // { faculty: [keys], student: [], alumni: [] }
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState('');
  const [saveError, setSaveError] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);

  const matrix = draft ?? data?.matrix;
  const dirty = useMemo(
    () => Boolean(draft && data && JSON.stringify(draft) !== JSON.stringify(data.matrix)),
    [draft, data]
  );

  if (loading || !data || !matrix) {
    return (
      <>
        <PageTitle title="Roles & Permissions" description="Choose what each role can do in the dashboard." />
        <Alert type="error" className="mb-4">{error}</Alert>
        <FormSkeleton cards={3} />
      </>
    );
  }

  const toggle = (role, key) => {
    if (data.groups.some((g) => g.permissions.some((p) => p.key === key && p.adminOnly))) return; // locked, admin-only
    const current = new Set(matrix[role] || []);
    if (current.has(key)) current.delete(key);
    else current.add(key);
    setDraft({ ...matrix, [role]: [...current] });
    setNotice('');
  };

  const toggleGroup = (role, group) => {
    const keys = group.permissions.filter((p) => !p.adminOnly).map((p) => p.key);
    const current = new Set(matrix[role] || []);
    const allOn = keys.every((k) => current.has(k));
    keys.forEach((k) => (allOn ? current.delete(k) : current.add(k)));
    setDraft({ ...matrix, [role]: [...current] });
    setNotice('');
  };

  const save = async (body, fallbackMessage) => {
    setSaving(true);
    setSaveError('');
    try {
      const res = await apiSecure.put('/roles/permissions', body);
      setDraft(res.data.data.matrix);
      data.matrix = res.data.data.matrix;
      setNotice(res.data.message || fallbackMessage);
      toast.success(res.data.message || fallbackMessage);
    } catch (err) {
      const message = apiError(err, 'Could not save permissions.');
      setSaveError(message);
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageTitle
        title="Roles & Permissions"
        description="Tick what each role can do. Changes apply right away — nobody needs to sign in again."
        actions={
          editable && (
            <>
              <Button
                variant="secondary"
                disabled={saving}
                onClick={() => setConfirmReset(true)}
              >
                <FaUndo /> Reset to defaults
              </Button>
              <Button disabled={saving || !dirty} onClick={() => save({ matrix }, 'Role permissions saved.')}>
                <FaCheck /> {saving ? 'Saving…' : 'Save permissions'}
              </Button>
            </>
          )
        }
      />

      <Alert type="error" className="mb-4">{error || saveError}</Alert>
      <Alert type="success" className="mb-4">{notice}</Alert>
      {dirty && !notice && (
        <Alert type="info" className="mb-4">You have unsaved changes — click “Save permissions” to apply them.</Alert>
      )}

      <Card className="mb-6">
        <div className="flex items-start gap-3">
          <span className="rounded-lg bg-red-500/10 p-2.5 text-red-600 dark:text-red-400"><FaUserShield /></span>
          <div className="text-sm">
            <p className="font-semibold">Admin — full access, always</p>
            <p className="mt-0.5 text-subtle">
              Admins can do everything, including this page. That cannot be turned off, so you can never lock
              yourself out. Give someone the Faculty role (Dashboard → Users) for limited dashboard access, then
              choose their permissions below. Students and alumni normally have no dashboard access — only tick
              boxes for them if you really want to grant it.
            </p>
            <p className="mt-1.5 text-subtle">
              <FaLock className="mr-1 inline text-xs" /> Locked permissions (users, role changes, general
              settings, image storage, Google Drive and email credentials) are admin-only and can never be
              granted to another role — they could be used to take over accounts or stored credentials.
            </p>
          </div>
        </div>
      </Card>

      <div className="space-y-6">
        {data.groups.map((group) => (
          <Card key={group.key} className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b border-line/10 text-left">
                    <th className="sticky left-0 z-10 min-w-[180px] bg-surface px-5 py-3 font-semibold shadow-[1px_0_0_rgb(var(--line)/0.1)]">{group.label}</th>
                    {data.roles.map((role) => {
                      const keys = group.permissions.filter((p) => !p.adminOnly).map((p) => p.key);
                      const allOn = keys.every((k) => (matrix[role] || []).includes(k));
                      const someOn = keys.some((k) => (matrix[role] || []).includes(k));
                      return (
                        <th key={role} className="w-36 px-3 py-3 text-center font-semibold">
                          <label className={cn('inline-flex items-center gap-2', editable ? 'cursor-pointer' : 'opacity-70')}>
                            <input
                              type="checkbox"
                              className="h-5 w-5 accent-primary-600"
                              checked={allOn}
                              ref={(el) => el && (el.indeterminate = someOn && !allOn)}
                              disabled={!editable || keys.length === 0}
                              onChange={() => toggleGroup(role, group)}
                              aria-label={`Select all ${group.label} permissions for ${ROLE_LABELS[role] || role}`}
                            />
                            {ROLE_LABELS[role] || role}
                          </label>
                        </th>
                      );
                    })}
                  </tr>
                </thead>
                <tbody>
                  {group.permissions.map((permission) => (
                    <tr key={permission.key} className="border-b border-line/5 last:border-0 hover:bg-line/5">
                      <td className="sticky left-0 z-10 min-w-[180px] bg-surface px-5 py-2.5 shadow-[1px_0_0_rgb(var(--line)/0.1)]">
                        {permission.label}
                        <span className="ml-2 text-xs text-faint">{permission.key}</span>
                        {permission.adminOnly && (
                          <span
                            className="ml-2 inline-flex items-center gap-1 rounded bg-red-500/10 px-1.5 py-0.5 text-xs font-medium text-red-600 dark:text-red-400"
                            title="Admin-only: this permission can never be granted to Faculty, Student or Alumni."
                          >
                            <FaLock className="text-[10px]" /> Admin only
                          </span>
                        )}
                      </td>
                      {data.roles.map((role) => (
                        <td key={role} className="px-3 py-2.5 text-center">
                          <input
                            type="checkbox"
                            className="h-5 w-5 accent-primary-600"
                            checked={!permission.adminOnly && (matrix[role] || []).includes(permission.key)}
                            disabled={!editable || permission.adminOnly}
                            title={permission.adminOnly ? 'Admin-only — cannot be granted to this role.' : undefined}
                            onChange={() => toggle(role, permission.key)}
                            aria-label={`${permission.label} for ${ROLE_LABELS[role] || role}`}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        ))}
      </div>

      <ConfirmDialog
        open={confirmReset}
        title="Reset permissions?"
        message="Faculty, Student and Alumni permissions go back to the defaults. Admin access is not affected."
        confirmLabel="Reset to defaults"
        loading={saving}
        onConfirm={() => {
          setConfirmReset(false);
          save({ reset: true }, 'Permissions reset to defaults.');
        }}
        onCancel={() => setConfirmReset(false)}
      />

      {editable && (
        <div className="mt-6 flex justify-end">
          <Button disabled={saving || !dirty} onClick={() => save({ matrix }, 'Role permissions saved.')}>
            <FaCheck /> {saving ? 'Saving…' : 'Save permissions'}
          </Button>
        </div>
      )}
    </>
  );
}
