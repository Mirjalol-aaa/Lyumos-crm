// Supabase Edge Function: auth-login
// Authenticates users via username (or phone/email) + password with atomic brute-force throttling.
// Secrets stay 100% server-side; returns standard Supabase Auth JWT session tokens.

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.112.2';
import {
  ClientError,
  getCorsHeaders,
  getTrustedClientIp,
  toSafeClientError,
} from '../_shared/security.ts';

const MAX_IP_FAILED_ATTEMPTS = 5;
const MAX_ACCOUNT_FAILED_ATTEMPTS = 10;
const LOCK_MINUTES = 15;
const INTERNAL_DOMAIN = 'users.lumos.local';
const LEGACY_ADMIN_UUID = '2579a451-f91c-4a0f-ab0b-33eccb8d9006';

function jsonResponse(
  corsHeaders: Record<string, string>,
  payload: Record<string, unknown>,
  status = 200
) {
  return new Response(JSON.stringify(payload), {
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    status,
  });
}

function normalizePhone(input: string): string {
  const digits = input.replace(/[^\d]/g, '');
  if (digits.length === 9) return `+998${digits}`;
  if (digits.length === 12 && digits.startsWith('998')) return `+${digits}`;
  return input.trim();
}

function isSafeLoginIdentifier(cleanLogin: string): boolean {
  if (!cleanLogin || cleanLogin.length > 128) return false;
  if (/[%*(),\\]/.test(cleanLogin)) return false;
  return /^[a-z0-9@._+-]+$/.test(cleanLogin);
}

function escapeLikeLiteral(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function mapPortalRole(dbRole?: string | null): 'admin' | 'teacher' | 'student' | 'parent' | null {
  const r = (dbRole || '').toLowerCase().trim();
  if (r === 'super_admin' || r === 'admin' || r === 'manager' || r === 'branch_admin') return 'admin';
  if (r === 'teacher') return 'teacher';
  if (r === 'student') return 'student';
  if (r === 'parent') return 'parent';
  return null;
}

serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');

    if (!supabaseUrl || !serviceRoleKey || !anonKey) {
      return jsonResponse(
        corsHeaders,
        { success: false, error: 'Autentifikatsiya serveri konfiguratsiyasi to‘liq emas.' },
        500
      );
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      throw new ClientError('So‘rov ma’lumoti noto‘g‘ri formatda.', 400);
    }

    const rawLogin = typeof body?.login === 'string' ? body.login.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';
    const scope = body?.scope as 'admin_teacher' | 'student' | 'parent' | undefined;

    if (!rawLogin || !password.trim()) {
      throw new ClientError('Login va parolni kiriting.', 400);
    }

    const cleanLogin = rawLogin.toLowerCase().replace(/\s+/g, '');
    if (!isSafeLoginIdentifier(cleanLogin)) {
      return jsonResponse(corsHeaders, { success: false, error: 'Login yoki parol noto‘g‘ri.' }, 401);
    }

    const clientIp = getTrustedClientIp(req);

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const authClient = createClient(supabaseUrl, anonKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    // 1. Atomic concurrency-safe lockout check (both per-IP and account-wide)
    const now = new Date();
    let lockedUntilIso: string | null = null;

    const { data: rpcLockData, error: rpcLockErr } = await adminClient.rpc(
      'lumos_check_and_lock_login',
      { p_identifier: cleanLogin, p_ip: clientIp }
    );

    if (!rpcLockErr && rpcLockData) {
      lockedUntilIso = typeof rpcLockData === 'string' ? rpcLockData : null;
    } else if (rpcLockErr) {
      // Fallback if 20260916 RPC is not yet migrated (table-only check)
      const { data: fallbackRows } = await adminClient
        .from('auth_login_attempts')
        .select('locked_until')
        .eq('identifier', cleanLogin)
        .in('ip_address', [clientIp, '__account__']);

      for (const row of fallbackRows || []) {
        if (row?.locked_until && new Date(row.locked_until) > now) {
          if (!lockedUntilIso || new Date(row.locked_until) > new Date(lockedUntilIso)) {
            lockedUntilIso = row.locked_until;
          }
        }
      }
    }

    if (lockedUntilIso && new Date(lockedUntilIso) > now) {
      const waitMins = Math.max(
        1,
        Math.ceil((new Date(lockedUntilIso).getTime() - now.getTime()) / 60000)
      );
      return jsonResponse(
        corsHeaders,
        {
          success: false,
          error: `Juda ko‘p noto‘g‘ri urinish. Iltimos, ${waitMins} daqiqadan so‘ng qayta urinib ko‘ring.`,
        },
        429
      );
    }

    const recordFailedAttempt = async () => {
      try {
        const { error: recErr } = await adminClient.rpc('lumos_record_failed_login', {
          p_identifier: cleanLogin,
          p_ip: clientIp,
          p_ip_max: MAX_IP_FAILED_ATTEMPTS,
          p_acct_max: MAX_ACCOUNT_FAILED_ATTEMPTS,
          p_lock_minutes: LOCK_MINUTES,
        });
        if (!recErr) return;

        // Safe fallback if RPC not yet applied
        for (const [ipKey, maxThreshold] of [
          [clientIp, MAX_IP_FAILED_ATTEMPTS],
          ['__account__', MAX_ACCOUNT_FAILED_ATTEMPTS],
        ] as const) {
          const { data: cur } = await adminClient
            .from('auth_login_attempts')
            .select('failed_count, locked_until')
            .eq('identifier', cleanLogin)
            .eq('ip_address', ipKey)
            .maybeSingle();

          const expiredLock = cur?.locked_until && new Date(cur.locked_until) <= now;
          const nextCount = expiredLock ? 1 : (cur?.failed_count || 0) + 1;
          const nextLock =
            nextCount >= maxThreshold
              ? new Date(now.getTime() + LOCK_MINUTES * 60 * 1000).toISOString()
              : null;

          await adminClient.from('auth_login_attempts').upsert(
            {
              identifier: cleanLogin,
              ip_address: ipKey,
              failed_count: nextCount,
              locked_until: nextLock,
              last_attempt_at: now.toISOString(),
            },
            { onConflict: 'identifier,ip_address' }
          );
        }
      } catch {
        // Never crash login response if attempt tracking table is not yet migrated
      }
    };

    const clearFailedAttempts = async () => {
      try {
        const { error: clrErr } = await adminClient.rpc('lumos_clear_failed_login', {
          p_identifier: cleanLogin,
          p_ip: clientIp,
        });
        if (!clrErr) return;

        await adminClient
          .from('auth_login_attempts')
          .delete()
          .eq('identifier', cleanLogin)
          .in('ip_address', [clientIp, '__account__']);
      } catch {
        // ignore
      }
    };

    // 2. Resolve profile by username, phone, or email (exact case-insensitive check in JS)
    let profile: Record<string, any> | null = null;
    const escapedLogin = escapeLikeLiteral(cleanLogin);

    if (cleanLogin.includes('@')) {
      const { data: emailMatches } = await adminClient
        .from('profiles')
        .select('*')
        .ilike('email', escapedLogin)
        .limit(5);
      profile =
        (emailMatches || []).find(
          (r: any) => (r.email || '').toLowerCase() === cleanLogin
        ) || null;
    } else {
      const normalizedPhone = normalizePhone(rawLogin);
      const { data: userMatches } = await adminClient
        .from('profiles')
        .select('*')
        .ilike('username', escapedLogin)
        .limit(5);
      profile =
        (userMatches || []).find(
          (r: any) => (r.username || '').toLowerCase() === cleanLogin
        ) || null;

      if (!profile && normalizedPhone) {
        const { data: byPhone } = await adminClient
          .from('profiles')
          .select('*')
          .eq('phone', normalizedPhone)
          .limit(1)
          .maybeSingle();
        profile = byPhone;
      }

      if (!profile) {
        const syntheticEmail = `${cleanLogin.replace(/[^a-z0-9._-]/g, '_')}@${INTERNAL_DOMAIN}`;
        const { data: syntheticMatches } = await adminClient
          .from('profiles')
          .select('*')
          .ilike('email', escapeLikeLiteral(syntheticEmail))
          .limit(5);
        profile =
          (syntheticMatches || []).find(
            (r: any) => (r.email || '').toLowerCase() === syntheticEmail
          ) || null;
      }
    }

    // 3. Determine Supabase Auth email to verify password against
    let authEmail: string | null = profile?.email || null;
    if (profile?.id) {
      const { data: authUserWrap } = await adminClient.auth.admin.getUserById(profile.id);
      if (authUserWrap?.user?.email) {
        authEmail = authUserWrap.user.email;
      }
    } else if (cleanLogin.includes('@')) {
      authEmail = cleanLogin;
    }

    if (!authEmail) {
      await recordFailedAttempt();
      return jsonResponse(corsHeaders, { success: false, error: 'Login yoki parol noto‘g‘ri.' }, 401);
    }

    // 4. Verify password FIRST via Supabase Auth BEFORE revealing inactive/portal status (prevents account enumeration)
    const { data: signInData, error: signInErr } = await authClient.auth.signInWithPassword({
      email: authEmail,
      password,
    });

    if (signInErr || !signInData.session || !signInData.user) {
      await recordFailedAttempt();
      return jsonResponse(corsHeaders, { success: false, error: 'Login yoki parol noto‘g‘ri.' }, 401);
    }

    // 5. Verify profile, active status, and role WITHOUT trusting mutable client user_metadata
    if (!profile) {
      const { data: lateProfile } = await adminClient
        .from('profiles')
        .select('*')
        .eq('id', signInData.user.id)
        .maybeSingle();
      profile = lateProfile;
    }

    if (profile && profile.is_active === false) {
      return jsonResponse(
        corsHeaders,
        {
          success: false,
          error: 'Hisobingiz administrator tomonidan bloklangan. Markaz ma’muriyatiga murojaat qiling.',
        },
        403
      );
    }

    let dbRole: string | undefined = profile?.role || signInData.user.app_metadata?.role;
    if (!profile && !dbRole && signInData.user.id === LEGACY_ADMIN_UUID) {
      dbRole = 'super_admin';
    }

    const portalRole = mapPortalRole(dbRole);
    if (!portalRole) {
      return jsonResponse(
        corsHeaders,
        {
          success: false,
          error: 'Foydalanuvchi profili yoki roli topilmadi. Administratorga murojaat qiling.',
        },
        403
      );
    }

    if (scope === 'admin_teacher' && (portalRole === 'student' || portalRole === 'parent')) {
      return jsonResponse(
        corsHeaders,
        {
          success: false,
          error:
            'Bu kirish oynasi faqat ma’muriyat va o‘qituvchilar uchun. Talaba / Ota-ona kabinetidan kiring.',
        },
        403
      );
    }

    if ((scope === 'student' || scope === 'parent') && (portalRole === 'admin' || portalRole === 'teacher')) {
      return jsonResponse(
        corsHeaders,
        {
          success: false,
          error: 'Ma’muriyat va o‘qituvchilar asosiy "Tizimga kirish" oynasidan kirishi shart.',
        },
        403
      );
    }

    // 6. Success: clear brute-force counters, update last_login_at, write audit log (best-effort)
    await clearFailedAttempts();
    try {
      if (profile?.id) {
        await adminClient
          .from('profiles')
          .update({ last_login_at: now.toISOString() })
          .eq('id', profile.id);
      }
      await adminClient.from('audit_logs').insert({
        user_id: signInData.user.id,
        user_name: profile?.full_name || signInData.user.email || cleanLogin,
        role: dbRole,
        action: 'LOGIN',
        target_entity: `Login: ${profile?.username || cleanLogin}`,
        details: `Tizimga muvaffaqiyatli kirdi (${clientIp}).`,
        branch_id: profile?.branch_id || null,
      });
    } catch {
      // Best-effort audit logging
    }

    return jsonResponse(
      corsHeaders,
      {
        success: true,
        session: {
          access_token: signInData.session.access_token,
          refresh_token: signInData.session.refresh_token,
        },
        user: {
          id: signInData.user.id,
          username: profile?.username || cleanLogin,
          fullName: profile?.full_name || signInData.user.email || cleanLogin,
          dbRole,
          portalRole,
          mustChangePassword: Boolean(profile?.must_change_password),
        },
      },
      200
    );
  } catch (err: unknown) {
    const safe = toSafeClientError(err, 'Autentifikatsiya jarayonida server xatosi yuz berdi.');
    return jsonResponse(corsHeaders, { success: false, error: safe.message }, safe.status);
  }
});
