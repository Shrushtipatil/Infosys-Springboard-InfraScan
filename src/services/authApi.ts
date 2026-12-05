import { UserAccount, UserRole } from '../types';

export interface AuthStatus {
  hasAnyAccounts: boolean;
  accountCount: number;
  adminKeyConfigured: boolean;
  adminKeySource: 'env' | 'claimed' | 'unconfigured';
}

export interface AuthSession {
  user: UserAccount;
  effectiveRole: UserRole;
  overrideRole: UserRole | null;
  overrideUserId: string | null;
}

interface AuthResponse extends AuthSession {
  token: string;
}

// Keep Bearer token strictly in memory (never localStorage or sessionStorage)
let inMemoryToken: string | null = null;

export function setAuthToken(token: string | null): void {
  inMemoryToken = token;
}

export function clearAuthToken(): void {
  inMemoryToken = null;
}

async function apiRequest<T>(
  url: string,
  options: RequestInit = {},
  authenticated = false
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) || {}),
  };

  if (authenticated && inMemoryToken) {
    headers.Authorization = `Bearer ${inMemoryToken}`;
  }

  const res = await fetch(url, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'Request failed.') as Error & {
      requiresAdminKey?: boolean;
      status?: number;
    };
    err.requiresAdminKey = Boolean(data.requiresAdminKey);
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export async function fetchAuthStatus(): Promise<AuthStatus> {
  return apiRequest<AuthStatus>('/api/auth/status');
}

export async function setupInitialAdminKey(adminKey: string): Promise<{
  ok: boolean;
  adminKeyConfigured: boolean;
  adminKeySource: 'claimed';
}> {
  return apiRequest('/api/auth/setup-admin-key', {
    method: 'POST',
    body: JSON.stringify({ adminKey }),
  });
}

export async function signUpAccount(payload: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  region: string;
  department: string;
  adminKey?: string;
}): Promise<AuthSession> {
  const res = await apiRequest<AuthResponse>('/api/auth/signup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setAuthToken(res.token);
  return {
    user: res.user,
    effectiveRole: res.effectiveRole,
    overrideRole: res.overrideRole,
    overrideUserId: res.overrideUserId,
  };
}

export async function signInAccount(payload: {
  email: string;
  password: string;
  adminKey?: string;
}): Promise<AuthSession> {
  const res = await apiRequest<AuthResponse>('/api/auth/signin', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
  setAuthToken(res.token);
  return {
    user: res.user,
    effectiveRole: res.effectiveRole,
    overrideRole: res.overrideRole,
    overrideUserId: res.overrideUserId,
  };
}

export async function setAdminRoleOverride(
  targetRole: UserRole | null,
  targetUserId?: string | null
): Promise<AuthSession> {
  const res = await apiRequest<AuthResponse>(
    '/api/auth/override-role',
    {
      method: 'POST',
      body: JSON.stringify({ targetRole, targetUserId: targetUserId || null }),
    },
    true
  );
  setAuthToken(res.token);
  return {
    user: res.user,
    effectiveRole: res.effectiveRole,
    overrideRole: res.overrideRole,
    overrideUserId: res.overrideUserId,
  };
}

export async function fetchRegisteredUsers(): Promise<UserAccount[]> {
  const res = await apiRequest<{ users: UserAccount[] }>('/api/users', {}, true);
  return res.users;
}

export async function adminCreateUser(payload: {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  region: string;
  department: string;
}): Promise<UserAccount> {
  const res = await apiRequest<{ user: UserAccount }>(
    '/api/admin/users',
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
    true
  );
  return res.user;
}

export async function adminUpdateUserRole(
  userId: string,
  role: UserRole
): Promise<UserAccount> {
  const res = await apiRequest<{ user: UserAccount }>(
    `/api/admin/users/${encodeURIComponent(userId)}/role`,
    {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    },
    true
  );
  return res.user;
}

export async function adminToggleUserActive(userId: string): Promise<UserAccount> {
  const res = await apiRequest<{ user: UserAccount }>(
    `/api/admin/users/${encodeURIComponent(userId)}/active`,
    {
      method: 'PATCH',
    },
    true
  );
  return res.user;
}
