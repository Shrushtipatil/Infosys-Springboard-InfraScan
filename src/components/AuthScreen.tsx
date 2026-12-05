import React, { useEffect, useState } from 'react';
import { ShieldCheck, Lock, UserPlus, KeyRound, CheckCircle2, AlertCircle } from 'lucide-react';
import { UserRole } from '../types';
import {
  AuthSession,
  AuthStatus,
  fetchAuthStatus,
  setupInitialAdminKey,
  signInAccount,
  signUpAccount,
} from '../services/authApi';

interface AuthScreenProps {
  onAuthenticated: (session: AuthSession) => void;
}

const ROLE_OPTIONS: { role: UserRole; description: string; requiresKey?: boolean }[] = [
  {
    role: 'Infrastructure Manager',
    description: 'Register civil assets, schedule inspections, assign inspectors, and review reports.',
  },
  {
    role: 'Infrastructure Inspector',
    description: 'View assigned inspections, upload structural photos, run AI analysis, and submit notes.',
  },
  {
    role: 'Civil Engineer',
    description: 'Review AI crack measurements, override severity levels, and approve or reject reports.',
  },
  {
    role: 'Maintenance Engineer',
    description: 'Manage prioritized repair cases, log field repair notes, and mark work completed.',
  },
  {
    role: 'Administrator',
    description:
      'Full system governance, user & role management, audit logs, and Administrator Role Override.',
    requiresKey: true,
  },
];

export const AuthScreen: React.FC<AuthScreenProps> = ({ onAuthenticated }) => {
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [loadingStatus, setLoadingStatus] = useState(true);

  // Sign In fields
  const [signInEmail, setSignInEmail] = useState('');
  const [signInPassword, setSignInPassword] = useState('');
  const [signInAdminKey, setSignInAdminKey] = useState('');
  const [showSignInAdminKey, setShowSignInAdminKey] = useState(false);

  // Create Account (Sign Up) fields
  const [fullName, setFullName] = useState('');
  const [signUpEmail, setSignUpEmail] = useState('');
  const [signUpPassword, setSignUpPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [selectedRole, setSelectedRole] = useState<UserRole>('Infrastructure Inspector');
  const [region, setRegion] = useState('Bengaluru Metropolitan');
  const [department, setDepartment] = useState('Civil Engineering Operations');
  const [signUpAdminKey, setSignUpAdminKey] = useState('');

  // First-run Administrative Key setup fields (only when server has no env key & no claimed hash)
  const [newAdminKey, setNewAdminKey] = useState('');
  const [confirmNewAdminKey, setConfirmNewAdminKey] = useState('');
  const [setupKeyMessage, setSetupKeyMessage] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetchAuthStatus()
      .then((status) => {
        if (!active) return;
        setAuthStatus(status);
        // If no account exists yet, take the user directly to the Create Account page
        if (!status.hasAnyAccounts) {
          setMode('signup');
        }
      })
      .catch(() => {
        if (active) setError('Unable to reach the InfraScan authentication server.');
      })
      .finally(() => {
        if (active) setLoadingStatus(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleInitializeAdminKey = async () => {
    setError('');
    setSetupKeyMessage('');
    if (newAdminKey.trim().length < 4) {
      setError('Administrative PIN / Key must be at least 4 characters long.');
      return;
    }
    if (newAdminKey !== confirmNewAdminKey) {
      setError('Administrative PIN / Key confirmation does not match.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await setupInitialAdminKey(newAdminKey.trim());
      setAuthStatus((prev) =>
        prev
          ? {
              ...prev,
              adminKeyConfigured: res.adminKeyConfigured,
              adminKeySource: res.adminKeySource,
            }
          : prev
      );
      setSignUpAdminKey(newAdminKey.trim());
      setNewAdminKey('');
      setConfirmNewAdminKey('');
      setSetupKeyMessage(
        'Administrative Key initialized and locked on server. You can now complete Administrator registration.'
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to initialize Administrative Key.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignInSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      const session = await signInAccount({
        email: signInEmail,
        password: signInPassword,
        adminKey: showSignInAdminKey || signInAdminKey ? signInAdminKey : undefined,
      });
      onAuthenticated(session);
    } catch (err) {
      const authErr = err as Error & { requiresAdminKey?: boolean };
      if (authErr.requiresAdminKey) {
        setShowSignInAdminKey(true);
      }
      setError(authErr.message || 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (signUpPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (signUpPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (selectedRole === 'Administrator' && !signUpAdminKey.trim()) {
      setError('An Administrative Key is required to create an Administrator account.');
      return;
    }

    setSubmitting(true);
    try {
      const session = await signUpAccount({
        name: fullName,
        email: signUpEmail,
        password: signUpPassword,
        role: selectedRole,
        region,
        department,
        adminKey: selectedRole === 'Administrator' ? signUpAdminKey.trim() : undefined,
      });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setSubmitting(false);
    }
  };

  const switchMode = (next: 'signin' | 'signup') => {
    setMode(next);
    setError('');
    setSetupKeyMessage('');
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center px-6 py-10">
      <div className="max-w-5xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Informational Panel */}
        <div className="lg:col-span-5 bg-[#0F172A] text-white rounded-xl p-8 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-8">
              <div className="w-10 h-10 rounded-lg bg-white/10 border border-white/15 flex items-center justify-center">
                <ShieldCheck className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="font-display text-xl font-bold tracking-tight">InfraScan</h1>
                <p className="text-xs text-slate-400">
                  AI-Powered Civil Infrastructure Assessment
                </p>
              </div>
            </div>

            <h2 className="font-display text-2xl font-bold leading-snug">
              Role-Based Structural Inspection Workspace
            </h2>
            <p className="text-sm text-slate-300 mt-3 leading-relaxed">
              Register your account to manage civil assets, validate field imagery, run crack
              detection and segmentation, map geospatial defects, and approve inspection reports.
            </p>

            <div className="mt-8 pt-6 border-t border-slate-800 space-y-4">
              <h3 className="text-xs font-semibold text-slate-300">
                Access Control & Role Security
              </h3>
              <ul className="space-y-2.5 text-xs text-slate-300 leading-relaxed">
                <li>
                  <strong className="text-white">Standard Project Roles:</strong> Create an
                  account directly as an Infrastructure Manager, Inspector, Civil Engineer, or
                  Maintenance Engineer.
                </li>
                <li>
                  <strong className="text-white">Key-Protected Administrator Role:</strong>{' '}
                  Administrator sign-up and sign-in require a verified server-side Administrative
                  Key.
                </li>
                <li>
                  <strong className="text-white">Administrator Override:</strong> Authorized
                  Administrators can switch into any role view from inside the dashboard to audit
                  workflows and permissions.
                </li>
              </ul>
            </div>
          </div>

          <p className="text-xs text-slate-400 mt-8 pt-4 border-t border-slate-800">
            Infosys Springboard Project · Server-verified credentials with scrypt password hashing
          </p>
        </div>

        {/* Right Auth Form Card: Dedicated Sign In / Create Account */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-8 flex flex-col justify-between">
          <div>
            {/* Mode Switcher Tabs */}
            <div className="flex items-center justify-between gap-4 pb-6 border-b border-slate-200">
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => switchMode('signin')}
                  className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    mode === 'signin'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className={`px-4 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    mode === 'signup'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Create Account
                </button>
              </div>

              {!loadingStatus && authStatus && (
                <span className="text-xs text-slate-500 font-mono-num">
                  {authStatus.accountCount}{' '}
                  {authStatus.accountCount === 1 ? 'account' : 'accounts'} registered
                </span>
              )}
            </div>

            {!loadingStatus && authStatus && !authStatus.hasAnyAccounts && mode === 'signup' && (
              <div className="mt-5 bg-slate-50 border border-slate-200 rounded-lg px-4 py-3 text-xs text-slate-700">
                No accounts exist yet. Create your first InfraScan account below to enter the
                platform.
              </div>
            )}

            {/* SIGN IN VIEW */}
            {mode === 'signin' && (
              <form onSubmit={handleSignInSubmit} className="mt-6 space-y-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">Sign In to InfraScan</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Enter the email and password associated with your registered account.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Email Address
                  </label>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={signInEmail}
                    onChange={(e) => setSignInEmail(e.target.value)}
                    placeholder="name@organization.org"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 focus:border-slate-900"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1.5">
                    Password
                  </label>
                  <input
                    type="password"
                    required
                    autoComplete="current-password"
                    value={signInPassword}
                    onChange={(e) => setSignInPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 focus:border-slate-900"
                  />
                </div>

                {/* Optional / Required Admin Key field for Administrator accounts */}
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => setShowSignInAdminKey(!showSignInAdminKey)}
                    className="text-xs font-medium text-slate-600 hover:text-slate-900 flex items-center gap-1.5 cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                    <span>
                      {showSignInAdminKey
                        ? 'Hide Administrative Key field'
                        : 'Signing in as Administrator? Enter Administrative Key'}
                    </span>
                  </button>

                  {showSignInAdminKey && (
                    <div className="mt-2.5">
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">
                        Administrative PIN / Key
                      </label>
                      <input
                        type="password"
                        value={signInAdminKey}
                        onChange={(e) => setSignInAdminKey(e.target.value)}
                        placeholder="Enter Administrative PIN / Key"
                        className="w-full px-3.5 py-2.5 text-sm font-mono-num bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 focus:border-slate-900"
                      />
                    </div>
                  )}
                </div>

                {error && (
                  <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  <span>{submitting ? 'Signing In...' : 'Sign In'}</span>
                </button>

                <p className="text-xs text-slate-600 text-center pt-2">
                  Don&apos;t have an account yet?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signup')}
                    className="font-semibold text-slate-900 hover:underline cursor-pointer"
                  >
                    Create Account
                  </button>
                </p>
              </form>
            )}

            {/* CREATE ACCOUNT (SIGN UP) VIEW */}
            {mode === 'signup' && (
              <form onSubmit={handleSignUpSubmit} className="mt-6 space-y-4">
                <div>
                  <h2 className="text-xl font-bold text-slate-900">Create Account</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Register a new InfraScan user profile and choose your engineering role.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g., Shrushti Patel"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 focus:border-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      value={signUpEmail}
                      onChange={(e) => setSignUpEmail(e.target.value)}
                      placeholder="name@organization.org"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 focus:border-slate-900"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Password (min. 8 chars) *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={signUpPassword}
                      onChange={(e) => setSignUpPassword(e.target.value)}
                      placeholder="Create a strong password"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 focus:border-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Confirm Password *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 focus:border-slate-900"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Project Role *
                  </label>
                  <select
                    value={selectedRole}
                    onChange={(e) => {
                      setSelectedRole(e.target.value as UserRole);
                      setError('');
                    }}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 focus:border-slate-900"
                  >
                    {ROLE_OPTIONS.map((opt) => (
                      <option key={opt.role} value={opt.role}>
                        {opt.role}
                        {opt.requiresKey ? ' (Administrative Key Required)' : ''}
                      </option>
                    ))}
                  </select>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {ROLE_OPTIONS.find((r) => r.role === selectedRole)?.description}
                  </p>
                </div>

                {/* Administrative Key Gate */}
                {selectedRole === 'Administrator' && (
                  <div className="p-4 bg-slate-50 border border-slate-300 rounded-lg space-y-3">
                    <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
                      <KeyRound className="w-4 h-4 text-slate-700" />
                      <span>Administrator Key Verification</span>
                    </div>

                    {authStatus && !authStatus.adminKeyConfigured ? (
                      <div className="space-y-3">
                        <p className="text-xs text-slate-600 leading-relaxed">
                          No Administrative PIN / Key has been set yet on this server. Set your
                          Administrative PIN (4+ characters) once below to lock it on the server
                          and enable Administrator registration.
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <input
                            type="password"
                            value={newAdminKey}
                            onChange={(e) => setNewAdminKey(e.target.value)}
                            placeholder="Set Administrative PIN (4+ chars)"
                            className="px-3 py-2 text-xs font-mono-num bg-white border border-slate-300 rounded-lg"
                          />
                          <input
                            type="password"
                            value={confirmNewAdminKey}
                            onChange={(e) => setConfirmNewAdminKey(e.target.value)}
                            placeholder="Confirm Administrative PIN"
                            className="px-3 py-2 text-xs font-mono-num bg-white border border-slate-300 rounded-lg"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={handleInitializeAdminKey}
                          className="px-4 py-2 text-xs font-medium bg-slate-900 hover:bg-slate-800 text-white rounded-lg transition-colors cursor-pointer"
                        >
                          Save & Lock Administrative PIN
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <p className="text-xs text-slate-600">
                          Enter the server&apos;s Administrative PIN / Key to authorize
                          Administrator privileges.
                        </p>
                        <input
                          type="password"
                          required
                          value={signUpAdminKey}
                          onChange={(e) => setSignUpAdminKey(e.target.value)}
                          placeholder="Enter Administrative PIN / Key"
                          className="w-full px-3 py-2 text-sm font-mono-num bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-slate-900/20 focus:border-slate-900"
                        />
                      </div>
                    )}

                    {setupKeyMessage && (
                      <div className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-md px-3 py-2 flex items-start gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{setupKeyMessage}</span>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Region</label>
                    <input
                      type="text"
                      value={region}
                      onChange={(e) => setRegion(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Department
                    </label>
                    <input
                      type="text"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg text-slate-900"
                    />
                  </div>
                </div>

                {error && (
                  <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3.5 py-2.5 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{error}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={
                    submitting ||
                    (selectedRole === 'Administrator' && !authStatus?.adminKeyConfigured)
                  }
                  className="w-full py-2.5 px-4 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white text-sm font-medium rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:cursor-not-allowed"
                >
                  <UserPlus className="w-4 h-4" />
                  <span>{submitting ? 'Creating Account...' : 'Create Account'}</span>
                </button>

                <p className="text-xs text-slate-600 text-center pt-1">
                  Already have an account?{' '}
                  <button
                    type="button"
                    onClick={() => switchMode('signin')}
                    className="font-semibold text-slate-900 hover:underline cursor-pointer"
                  >
                    Sign In
                  </button>
                </p>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
