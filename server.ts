import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import type { NextFunction, Request, Response } from 'express';

dotenv.config();

type UserRole =
  | 'Administrator'
  | 'Infrastructure Manager'
  | 'Infrastructure Inspector'
  | 'Civil Engineer'
  | 'Maintenance Engineer';

const VALID_ROLES: readonly UserRole[] = [
  'Administrator',
  'Infrastructure Manager',
  'Infrastructure Inspector',
  'Civil Engineer',
  'Maintenance Engineer',
];

interface StoredUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  passwordSalt: string;
  role: UserRole;
  region: string;
  department: string;
  active: boolean;
  createdAt: string;
}

interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  region: string;
  department: string;
  active: boolean;
  createdAt: string;
}

interface AuthStoreData {
  users: StoredUser[];
  claimedAdminKeyHash: string | null;
  claimedAdminKeySalt: string | null;
}

interface TokenPayload {
  sub: string;
  baseRole: UserRole;
  overrideRole: UserRole | null;
  overrideUserId: string | null;
  exp: number;
}

interface AuthenticatedRequest extends Request {
  auth?: {
    user: StoredUser;
    overrideRole: UserRole | null;
    overrideUserId: string | null;
  };
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.resolve(__dirname, 'data');
const AUTH_STORE_FILE = path.resolve(DATA_DIR, 'auth-store.json');

// Session signing secret: uses env var when provided, else an ephemeral runtime secret
const SESSION_SIGNING_KEY =
  process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16
    ? process.env.SESSION_SECRET.trim()
    : crypto.randomBytes(32).toString('hex');

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours

function loadAuthStore(): AuthStoreData {
  try {
    if (fs.existsSync(AUTH_STORE_FILE)) {
      const raw = fs.readFileSync(AUTH_STORE_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<AuthStoreData>;
      return {
        users: Array.isArray(parsed.users) ? parsed.users : [],
        claimedAdminKeyHash:
          typeof parsed.claimedAdminKeyHash === 'string' ? parsed.claimedAdminKeyHash : null,
        claimedAdminKeySalt:
          typeof parsed.claimedAdminKeySalt === 'string' ? parsed.claimedAdminKeySalt : null,
      };
    }
  } catch {
    // Fall back to empty store on parse error
  }
  return {
    users: [],
    claimedAdminKeyHash: null,
    claimedAdminKeySalt: null,
  };
}

function saveAuthStore(store: AuthStoreData): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.writeFileSync(AUTH_STORE_FILE, JSON.stringify(store, null, 2), { mode: 0o600 });
}

const authStore: AuthStoreData = loadAuthStore();

function hashSecret(secret: string): { hash: string; salt: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(secret, salt, 64).toString('hex');
  return { hash, salt };
}

function verifySecret(secret: string, storedHash: string, storedSalt: string): boolean {
  const derived = crypto.scryptSync(secret, storedSalt, 64);
  const expected = Buffer.from(storedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function constantTimeCompareStrings(a: string, b: string): boolean {
  const hashA = crypto.createHash('sha256').update(a).digest();
  const hashB = crypto.createHash('sha256').update(b).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function getEnvAdminKey(): string | null {
  const val = process.env.INFRASCAN_ADMIN_KEY;
  if (!val || val.trim().length === 0) return null;
  return val.trim();
}

function getAdminKeyStatus(): {
  configured: boolean;
  source: 'env' | 'claimed' | 'unconfigured';
} {
  if (getEnvAdminKey()) {
    return { configured: true, source: 'env' };
  }
  if (authStore.claimedAdminKeyHash && authStore.claimedAdminKeySalt) {
    return { configured: true, source: 'claimed' };
  }
  return { configured: false, source: 'unconfigured' };
}

function verifyAdminKey(candidateKey: string): boolean {
  const envKey = getEnvAdminKey();
  if (envKey) {
    return constantTimeCompareStrings(candidateKey, envKey);
  }
  if (authStore.claimedAdminKeyHash && authStore.claimedAdminKeySalt) {
    return verifySecret(
      candidateKey,
      authStore.claimedAdminKeyHash,
      authStore.claimedAdminKeySalt
    );
  }
  return false;
}

function toSafeUser(user: StoredUser): SafeUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    region: user.region,
    department: user.department,
    active: user.active,
    createdAt: user.createdAt,
  };
}

function signToken(payload: TokenPayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string): TokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SIGNING_KEY)
    .update(encoded)
    .digest('base64url');
  if (!constantTimeCompareStrings(sig, expectedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf-8')
    ) as TokenPayload;
    if (!parsed || typeof parsed.sub !== 'string' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 160;
}

function isValidRole(role: unknown): role is UserRole {
  return typeof role === 'string' && (VALID_ROLES as readonly string[]).includes(role);
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifyToken(token);
  if (!payload) {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
    return;
  }
  const user = authStore.users.find((u) => u.id === payload.sub);
  if (!user || !user.active) {
    res.status(401).json({ error: 'Account is unavailable or deactivated.' });
    return;
  }
  // Only true Administrators may carry a role override
  const overrideRole =
    user.role === 'Administrator' && isValidRole(payload.overrideRole)
      ? payload.overrideRole
      : null;
  const overrideUserId =
    user.role === 'Administrator' && typeof payload.overrideUserId === 'string'
      ? payload.overrideUserId
      : null;

  req.auth = { user, overrideRole, overrideUserId };
  next();
}

function requireTrueAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.auth || req.auth.user.role !== 'Administrator') {
    res.status(403).json({ error: 'Administrator privileges are required for this action.' });
    return;
  }
  next();
}

function buildSessionResponse(
  user: StoredUser,
  overrideRole: UserRole | null = null,
  overrideUserId: string | null = null
) {
  const safeOverrideRole = user.role === 'Administrator' ? overrideRole : null;
  const safeOverrideUserId = user.role === 'Administrator' ? overrideUserId : null;
  const token = signToken({
    sub: user.id,
    baseRole: user.role,
    overrideRole: safeOverrideRole,
    overrideUserId: safeOverrideUserId,
    exp: Date.now() + TOKEN_TTL_MS,
  });

  return {
    token,
    user: toSafeUser(user),
    effectiveRole: safeOverrideRole || user.role,
    overrideRole: safeOverrideRole,
    overrideUserId: safeOverrideUserId,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Public Auth Status (safe metadata only)
  app.get('/api/auth/status', (_req: Request, res: Response) => {
    const keyStatus = getAdminKeyStatus();
    res.json({
      hasAnyAccounts: authStore.users.length > 0,
      accountCount: authStore.users.length,
      adminKeyConfigured: keyStatus.configured,
      adminKeySource: keyStatus.source,
    });
  });

  // One-time first-run Administrative Key initialization (locks automatically once claimed or env set)
  app.post('/api/auth/setup-admin-key', (req: Request, res: Response) => {
    const keyStatus = getAdminKeyStatus();
    if (keyStatus.configured) {
      res.status(409).json({
        error: 'An Administrative Key is already configured on this server.',
      });
      return;
    }

    const adminKey = typeof req.body?.adminKey === 'string' ? req.body.adminKey.trim() : '';
    if (adminKey.length < 4 || adminKey.length > 128) {
      res.status(400).json({
        error: 'Administrative PIN / Key must be between 4 and 128 characters.',
      });
      return;
    }

    const { hash, salt } = hashSecret(adminKey);
    authStore.claimedAdminKeyHash = hash;
    authStore.claimedAdminKeySalt = salt;
    saveAuthStore(authStore);

    res.status(201).json({
      ok: true,
      adminKeyConfigured: true,
      adminKeySource: 'claimed',
    });
  });

  // Create Account (Sign Up)
  app.post('/api/auth/signup', (req: Request, res: Response) => {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role = req.body?.role;
    const region =
      typeof req.body?.region === 'string' && req.body.region.trim()
        ? req.body.region.trim().slice(0, 80)
        : 'Bengaluru Metropolitan';
    const department =
      typeof req.body?.department === 'string' && req.body.department.trim()
        ? req.body.department.trim().slice(0, 80)
        : 'Infrastructure Operations';
    const adminKey = typeof req.body?.adminKey === 'string' ? req.body.adminKey.trim() : '';

    if (name.length < 2 || name.length > 80) {
      res.status(400).json({ error: 'Please enter a valid full name (2–80 characters).' });
      return;
    }
    if (!isValidEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be at least 8 characters long.' });
      return;
    }
    if (!isValidRole(role)) {
      res.status(400).json({ error: 'Please select a valid project role.' });
      return;
    }

    if (authStore.users.some((u) => u.email.toLowerCase() === email)) {
      res.status(409).json({ error: 'An account with this email address already exists.' });
      return;
    }

    // Strict server-side Administrative Key enforcement
    if (role === 'Administrator') {
      const keyStatus = getAdminKeyStatus();
      if (!keyStatus.configured) {
        res.status(403).json({
          error:
            'Administrator registration requires an Administrative Key to be initialized first.',
        });
        return;
      }
      if (!adminKey || !verifyAdminKey(adminKey)) {
        res.status(403).json({
          error: 'Invalid Administrative Key. Administrator account creation denied.',
        });
        return;
      }
    }

    const { hash, salt } = hashSecret(password);
    const newUser: StoredUser = {
      id: `USR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      name,
      email,
      passwordHash: hash,
      passwordSalt: salt,
      role,
      region,
      department,
      active: true,
      createdAt: new Date().toISOString().slice(0, 10),
    };

    authStore.users.push(newUser);
    saveAuthStore(authStore);

    res.status(201).json(buildSessionResponse(newUser));
  });

  // Sign In
  app.post('/api/auth/signin', (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const adminKey = typeof req.body?.adminKey === 'string' ? req.body.adminKey.trim() : '';

    if (!isValidEmail(email) || !password) {
      res.status(400).json({ error: 'Please enter both your email address and password.' });
      return;
    }

    const matched = authStore.users.find((u) => u.email.toLowerCase() === email);
    if (!matched || !verifySecret(password, matched.passwordHash, matched.passwordSalt)) {
      res.status(401).json({ error: 'Invalid email address or password.' });
      return;
    }
    if (!matched.active) {
      res.status(403).json({ error: 'This account has been deactivated by an Administrator.' });
      return;
    }

    // Require valid Administrative Key whenever signing into an Administrator account
    if (matched.role === 'Administrator') {
      if (!adminKey) {
        res.status(403).json({
          error: 'Administrator sign-in requires your Administrative Key.',
          requiresAdminKey: true,
        });
        return;
      }
      if (!verifyAdminKey(adminKey)) {
        res.status(403).json({
          error: 'Invalid Administrative Key. Administrator sign-in denied.',
          requiresAdminKey: true,
        });
        return;
      }
    }

    res.json(buildSessionResponse(matched));
  });

  // Current authenticated session info
  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const { user, overrideRole, overrideUserId } = req.auth!;
    res.json({
      user: toSafeUser(user),
      effectiveRole: overrideRole || user.role,
      overrideRole,
      overrideUserId,
    });
  });

  // Administrator Override: Switch active workspace role to inspect any role's experience
  app.post(
    '/api/auth/override-role',
    requireAuth,
    requireTrueAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const { user } = req.auth!;
      const rawRole = req.body?.targetRole;
      const rawUserId = typeof req.body?.targetUserId === 'string' ? req.body.targetUserId : null;

      if (rawRole === null || rawRole === '' || rawRole === 'Administrator') {
        res.json(buildSessionResponse(user, null, null));
        return;
      }

      if (!isValidRole(rawRole)) {
        res.status(400).json({ error: 'Invalid target role for Administrator override.' });
        return;
      }

      // If targeting a specific user, verify they exist
      let verifiedTargetUserId: string | null = null;
      if (rawUserId) {
        const targetUser = authStore.users.find((u) => u.id === rawUserId);
        if (targetUser) {
          verifiedTargetUserId = targetUser.id;
        }
      }

      res.json(buildSessionResponse(user, rawRole, verifiedTargetUserId));
    }
  );

  // Authenticated users directory (safe metadata only; emails visible to Administrators or self)
  app.get('/api/users', requireAuth, (req: AuthenticatedRequest, res: Response) => {
    const isAdmin = req.auth!.user.role === 'Administrator';
    const currentId = req.auth!.user.id;
    const directory = authStore.users.map((u) => {
      const safe = toSafeUser(u);
      if (!isAdmin && u.id !== currentId) {
        return { ...safe, email: '' };
      }
      return safe;
    });
    res.json({ users: directory });
  });

  // Admin: Create a new user account directly
  app.post(
    '/api/admin/users',
    requireAuth,
    requireTrueAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
      const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
      const password = typeof req.body?.password === 'string' ? req.body.password : '';
      const role = req.body?.role;
      const region =
        typeof req.body?.region === 'string' && req.body.region.trim()
          ? req.body.region.trim().slice(0, 80)
          : 'Bengaluru Metropolitan';
      const department =
        typeof req.body?.department === 'string' && req.body.department.trim()
          ? req.body.department.trim().slice(0, 80)
          : 'Operations';

      if (name.length < 2 || !isValidEmail(email) || password.length < 8 || !isValidRole(role)) {
        res.status(400).json({
          error: 'Valid name, email, role, and password (min 8 chars) are required.',
        });
        return;
      }
      if (authStore.users.some((u) => u.email.toLowerCase() === email)) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const { hash, salt } = hashSecret(password);
      const newUser: StoredUser = {
        id: `USR-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        name,
        email,
        passwordHash: hash,
        passwordSalt: salt,
        role,
        region,
        department,
        active: true,
        createdAt: new Date().toISOString().slice(0, 10),
      };
      authStore.users.push(newUser);
      saveAuthStore(authStore);

      res.status(201).json({ user: toSafeUser(newUser) });
    }
  );

  // Admin: Update a user's role
  app.patch(
    '/api/admin/users/:id/role',
    requireAuth,
    requireTrueAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const targetId = req.params.id;
      const role = req.body?.role;
      if (!isValidRole(role)) {
        res.status(400).json({ error: 'Invalid role selected.' });
        return;
      }
      if (targetId === req.auth!.user.id) {
        res.status(400).json({ error: 'You cannot change your own Administrator role.' });
        return;
      }
      const target = authStore.users.find((u) => u.id === targetId);
      if (!target) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      target.role = role;
      saveAuthStore(authStore);
      res.json({ user: toSafeUser(target) });
    }
  );

  // Admin: Activate or deactivate a user account
  app.patch(
    '/api/admin/users/:id/active',
    requireAuth,
    requireTrueAdmin,
    (req: AuthenticatedRequest, res: Response) => {
      const targetId = req.params.id;
      if (targetId === req.auth!.user.id) {
        res.status(400).json({ error: 'You cannot deactivate your own active account.' });
        return;
      }
      const target = authStore.users.find((u) => u.id === targetId);
      if (!target) {
        res.status(404).json({ error: 'User not found.' });
        return;
      }
      target.active = !target.active;
      saveAuthStore(authStore);
      res.json({ user: toSafeUser(target) });
    }
  );

  // Mount Vite middleware in dev, or serve production build in dist/
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`InfraScan server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
