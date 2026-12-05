import React, { useState } from 'react';
import { UserPlus, RotateCcw, Eye, AlertCircle } from 'lucide-react';
import { AuditLogEntry, UserAccount, UserRole } from '../types';

interface AdminPanelViewProps {
  trueUser: UserAccount;
  users: UserAccount[];
  auditLogs: AuditLogEntry[];
  onAddUser: (payload: {
    name: string;
    email: string;
    password: string;
    role: UserRole;
    region: string;
    department: string;
  }) => Promise<UserAccount>;
  onUpdateUserRole: (userId: string, role: UserRole) => Promise<void>;
  onToggleUserActive: (userId: string) => Promise<void>;
  onInspectAsUser: (role: UserRole, userId: string) => Promise<void>;
  onResetSampleRecords: () => void;
}

const ALL_ROLES: UserRole[] = [
  'Administrator',
  'Infrastructure Manager',
  'Infrastructure Inspector',
  'Civil Engineer',
  'Maintenance Engineer',
];

export const AdminPanelView: React.FC<AdminPanelViewProps> = ({
  trueUser,
  users,
  auditLogs,
  onAddUser,
  onUpdateUserRole,
  onToggleUserActive,
  onInspectAsUser,
  onResetSampleRecords,
}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('Infrastructure Inspector');
  const [region, setRegion] = useState('Bengaluru Metropolitan');
  const [department, setDepartment] = useState('Field Inspection Unit');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (trueUser.role !== 'Administrator') {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center">
        <h2 className="text-lg font-semibold text-slate-900">Administrator Access Required</h2>
        <p className="text-sm text-slate-600 mt-1">
          User management and system audit logs are restricted to verified Administrators.
        </p>
      </div>
    );
  }

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!name.trim() || !email.trim() || password.length < 8) {
      setError('Please enter name, email, and a password of at least 8 characters.');
      return;
    }
    setSubmitting(true);
    try {
      await onAddUser({
        name: name.trim(),
        email: email.trim(),
        password,
        role,
        region: region.trim() || 'All Regions',
        department: department.trim() || 'Operations',
      });
      setName('');
      setEmail('');
      setPassword('');
      setNotice(`Created account for ${name.trim()} (${role}).`);
      setTimeout(() => setNotice(''), 3500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create user.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRoleChange = async (userId: string, nextRole: UserRole) => {
    setError('');
    try {
      await onUpdateUserRole(userId, nextRole);
      setNotice('User role updated.');
      setTimeout(() => setNotice(''), 2500);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update role.');
    }
  };

  const handleToggleActive = async (userId: string) => {
    setError('');
    try {
      await onToggleUserActive(userId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update user status.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            User Management & Audit Logs
          </h1>
          <p className="text-sm text-slate-600 mt-0.5">
            Administrator console for managing registered user accounts, role overrides, and audit
            trails
          </p>
        </div>

        <button
          onClick={() => {
            onResetSampleRecords();
            setNotice('Sample infrastructure assets and inspection records restored.');
            setTimeout(() => setNotice(''), 3500);
          }}
          className="px-3.5 py-2 text-xs font-medium bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset Sample Records</span>
        </button>
      </div>

      {notice && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium px-4 py-2.5 rounded-lg">
          {notice}
        </div>
      )}

      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-medium px-4 py-2.5 rounded-lg flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Create User Form */}
      <form
        onSubmit={handleCreateUser}
        className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
      >
        <div className="flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-slate-700" />
          <h2 className="text-sm font-semibold text-slate-900">Create New User Account</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <input
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Full Name"
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
          <input
            required
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="email@organization.org"
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
          <input
            required
            type="password"
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (8+ chars)"
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as UserRole)}
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          >
            {ALL_ROLES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
          <input
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            placeholder="Region"
            className="px-3 py-2 text-xs border border-slate-300 rounded-lg"
          />
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white rounded-lg transition-colors cursor-pointer"
          >
            {submitting ? 'Adding...' : 'Add User'}
          </button>
        </div>
      </form>

      {/* Users Table with Administrator Override Inspect action */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            Registered System Users ({users.length})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Assign roles, manage account access, or use Administrator Override to inspect any
            user&apos;s workspace view.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-medium">
                <th className="py-3 px-6">Name & Email</th>
                <th className="py-3 px-4">Role Assignment</th>
                <th className="py-3 px-4">Region</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-6 text-right">Administrator Override</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 px-6">
                    <div className="font-semibold text-slate-900">
                      {u.name}
                      {u.id === trueUser.id && (
                        <span className="ml-1.5 font-normal text-slate-400">(You)</span>
                      )}
                    </div>
                    <div className="font-mono-num text-slate-500">{u.email}</div>
                  </td>
                  <td className="py-3 px-4">
                    <select
                      value={u.role}
                      disabled={u.id === trueUser.id}
                      onChange={(e) => handleRoleChange(u.id, e.target.value as UserRole)}
                      className="px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md disabled:bg-slate-100"
                    >
                      {ALL_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 px-4 text-slate-600">{u.region}</td>
                  <td className="py-3 px-4">
                    <button
                      type="button"
                      disabled={u.id === trueUser.id}
                      onClick={() => handleToggleActive(u.id)}
                      className={`text-xs font-medium hover:underline cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        u.active ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    >
                      {u.active ? 'Active' : 'Disabled'}
                    </button>
                  </td>
                  <td className="py-3 px-6 text-right whitespace-nowrap">
                    {u.role !== 'Administrator' ? (
                      <button
                        type="button"
                        onClick={() => onInspectAsUser(u.role, u.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-md transition-colors cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View as {u.role}</span>
                      </button>
                    ) : (
                      <span className="text-slate-400">Admin Account</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* System Audit Logs */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-900">
            System Audit Log ({auditLogs.length})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-slate-500 font-medium">
                <th className="py-3 px-6">Timestamp</th>
                <th className="py-3 px-4">User & Role</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Target</th>
                <th className="py-3 px-6">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.map((log) => (
                <tr key={log.id}>
                  <td className="py-3 px-6 font-mono-num text-slate-600 whitespace-nowrap">
                    {log.timestamp}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <span className="font-medium text-slate-900">{log.actorName}</span>
                    <span className="text-slate-400 mx-1">·</span>
                    <span className="text-slate-500">{log.actorRole}</span>
                  </td>
                  <td className="py-3 px-4 font-medium text-slate-800 whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="py-3 px-4 font-mono-num text-slate-700 whitespace-nowrap">
                    {log.target}
                  </td>
                  <td className="py-3 px-6 text-slate-600">{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
