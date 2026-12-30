import type { DbUserRole, UserRole } from '../types/lms';

export const INTERNAL_AUTH_EMAIL_DOMAIN = 'users.lumos.local';

export const ALL_DB_ROLES: DbUserRole[] = [
  'super_admin',
  'admin',
  'manager',
  'teacher',
  'student',
  'parent',
];

export function normalizeUsername(raw: string): string {
  return (raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '');
}

export function isSafeLoginIdentifier(raw: string): boolean {
  const normalized = normalizeUsername(raw);
  if (!normalized || normalized.length > 128) return false;
  if (/[%*(),\\]/.test(normalized)) return false;
  return /^[a-z0-9@._+-]+$/.test(normalized);
}

export function escapeLikeLiteral(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

export function isValidUsername(raw: string): boolean {
  const normalized = normalizeUsername(raw);
  if (!normalized || normalized.includes('@')) return false;
  if (!/^[a-z0-9._-]{3,32}$/.test(normalized)) return false;
  return /[a-z0-9]/.test(normalized);
}

export function buildInternalAuthEmail(username: string): string {
  const safe = normalizeUsername(username).replace(/[^a-z0-9._-]/g, '_');
  return `${safe}@${INTERNAL_AUTH_EMAIL_DOMAIN}`;
}

export function isInternalAuthEmail(email?: string | null): boolean {
  return Boolean(email && email.toLowerCase().endsWith(`@${INTERNAL_AUTH_EMAIL_DOMAIN}`));
}

export function validatePasswordStrength(password: string): {
  ok: boolean;
  message?: string;
} {
  const value = password || '';
  if (value.trim().length < 8) {
    return {
      ok: false,
      message: 'Parol kamida 8 ta belgidan iborat bo‘lishi kerak.',
    };
  }
  if (!/[a-zA-Z0-9]/.test(value)) {
    return {
      ok: false,
      message: 'Parolda kamida bitta harf yoki raqam bo‘lishi shart.',
    };
  }
  return { ok: true };
}

export function resolvePortalRole(dbRole?: string | null): UserRole | null {
  const normalized = (dbRole || '').toLowerCase().trim();
  if (
    normalized === 'super_admin' ||
    normalized === 'admin' ||
    normalized === 'manager' ||
    normalized === 'branch_admin'
  ) {
    return 'admin';
  }
  if (normalized === 'teacher') return 'teacher';
  if (normalized === 'student') return 'student';
  if (normalized === 'parent') return 'parent';
  return null;
}

export function normalizeDbRole(dbRole?: string | null): DbUserRole | null {
  const normalized = (dbRole || '').toLowerCase().trim();
  if (normalized === 'super_admin') return 'super_admin';
  if (normalized === 'admin') return 'admin';
  if (normalized === 'manager' || normalized === 'branch_admin') return 'manager';
  if (normalized === 'teacher') return 'teacher';
  if (normalized === 'student') return 'student';
  if (normalized === 'parent') return 'parent';
  return null;
}

export function formatDbRoleLabel(dbRole?: string | null): string {
  const normalized = normalizeDbRole(dbRole);
  switch (normalized) {
    case 'super_admin':
      return 'Super Admin';
    case 'admin':
      return 'Administrator';
    case 'manager':
      return 'Filial Menejeri';
    case 'teacher':
      return 'O‘qituvchi';
    case 'student':
      return 'O‘quvchi';
    case 'parent':
      return 'Ota-ona';
    default:
      return 'Belgilanmagan rol';
  }
}

export function isAccountActiveForLogin(isActive?: boolean | null): boolean {
  return isActive !== false;
}

export function checkScopeCompatibility(
  portalRole: UserRole,
  scope?: 'admin_teacher' | 'student' | 'parent'
): { ok: boolean; message?: string } {
  if (scope === 'admin_teacher' && (portalRole === 'student' || portalRole === 'parent')) {
    return {
      ok: false,
      message:
        'Bu kirish oynasi faqat ma’muriyat va o‘qituvchilar uchun. O‘quvchi yoki ota-ona kabinetidan kiring.',
    };
  }
  if ((scope === 'student' || scope === 'parent') && (portalRole === 'admin' || portalRole === 'teacher')) {
    return {
      ok: false,
      message:
        'Ma’muriyat va o‘qituvchilar asosiy "Tizimga kirish" oynasi orqali kirishi shart.',
    };
  }
  return { ok: true };
}

export function canManageTargetUser(params: {
  actorRole?: string | null;
  targetRole?: string | null;
  actorBranchIds?: string[];
  targetBranchId?: string | null;
}): boolean {
  const actor = normalizeDbRole(params.actorRole);
  const target = normalizeDbRole(params.targetRole);
  if (!actor || !target) return false;

  if (actor === 'super_admin' || actor === 'admin') {
    return true;
  }

  if (actor === 'manager') {
    if (target !== 'teacher' && target !== 'student' && target !== 'parent') {
      return false;
    }
    const allowedBranches = (params.actorBranchIds || []).filter(Boolean);
    if (!params.targetBranchId) {
      return allowedBranches.length > 0;
    }
    return allowedBranches.includes(params.targetBranchId);
  }

  return false;
}

export function generateTemporaryPassword(length = 12): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  const arr = new Uint32Array(length);
  crypto.getRandomValues(arr);
  let out = '';
  for (let i = 0; i < length; i++) {
    out += chars.charAt(arr[i] % chars.length);
  }
  return out;
}

export function normalizeSupabaseUrl(rawUrl?: string | null): string | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    const cleanedPath = parsed.pathname
      .replace(/\/+(rest|auth|functions|storage|realtime)\/v1(?:\/.*)?$/i, '')
      .replace(/\/+$/, '');
    return `${parsed.origin}${cleanedPath}`;
  } catch {
    return null;
  }
}

export function isBrowserSafeSupabaseKey(rawKey?: string | null): {
  ok: boolean;
  kind: 'empty' | 'sb_secret' | 'service_role_jwt' | 'sb_publishable' | 'anon_jwt' | 'other';
  reason?: string;
} {
  const key = (rawKey || '').trim();
  if (!key) {
    return { ok: false, kind: 'empty', reason: 'VITE_SUPABASE_ANON_KEY kiritilmagan.' };
  }

  if (key.startsWith('sb_secret_')) {
    return {
      ok: false,
      kind: 'sb_secret',
      reason:
        'Brauzer build uchun maxfiy `sb_secret_` kaliti kiritilgan. Faqat `sb_publishable_` yoki public `anon` kalitidan foydalaning.',
    };
  }

  if (key.startsWith('sb_publishable_')) {
    return { ok: true, kind: 'sb_publishable' };
  }

  if (key.startsWith('eyJ') && key.split('.').length === 3) {
    try {
      const part = key.split('.')[1];
      const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
      const decoded = JSON.parse(globalThis.atob(padded));
      if (decoded?.role === 'service_role') {
        return {
          ok: false,
          kind: 'service_role_jwt',
          reason:
            'Brauzer build uchun maxfiy `service_role` kaliti kiritilgan. Faqat `anon` yoki `sb_publishable_` public kalitidan foydalaning.',
        };
      }
      if (decoded?.role === 'anon') {
        return { ok: true, kind: 'anon_jwt' };
      }
    } catch {
      // Fallback to non-secret check below
    }
  }

  return { ok: true, kind: 'other' };
}

const DEFAULT_CORS_ORIGINS = [
  'https://mirjalol-aaa.github.io',
  'https://lyumos-crm.vercel.app',
  'https://lumosuz.vercel.app',
];

export function isAllowedCorsOrigin(
  origin: string | null | undefined,
  extraOrigins: string[] = []
): boolean {
  if (!origin) return false;
  const normalized = origin.trim().replace(/\/+$/, '');
  const allowlist = new Set([...DEFAULT_CORS_ORIGINS, ...extraOrigins]);
  if (allowlist.has(normalized)) return true;

  try {
    const parsed = new URL(normalized);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    );
  } catch {
    return false;
  }
}

export function buildSafePaymentReturnBase(origin: string, pathname: string): string {
  const cleanOrigin = origin.trim().replace(/\/+$/, '');
  const strippedIndex = (pathname || '/').trim().replace(/\/index\.html$/i, '');
  const cleanPath = strippedIndex.startsWith('/') ? strippedIndex : `/${strippedIndex}`;
  const normalizedPath = cleanPath.endsWith('/') ? cleanPath : `${cleanPath}/`;
  return `${cleanOrigin}${normalizedPath}#/payment/success`;
}

export function buildClickSignInput(params: {
  clickTransId: string;
  serviceId: string;
  secretKey: string;
  merchantTransId: string;
  merchantPrepareId?: string;
  amountStr: string;
  actionStr: string;
  signTime: string;
  action: number;
}): string {
  if (params.action === 1) {
    return `${params.clickTransId}${params.serviceId}${params.secretKey}${params.merchantTransId}${params.merchantPrepareId || ''}${params.amountStr}${params.actionStr}${params.signTime}`;
  }
  return `${params.clickTransId}${params.serviceId}${params.secretKey}${params.merchantTransId}${params.amountStr}${params.actionStr}${params.signTime}`;
}
