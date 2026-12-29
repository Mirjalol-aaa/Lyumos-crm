// Supabase Edge Function: admin-users
// Privileged server-side user provisioning, username management, blocking, and password resets.
// Enforces JWT verification and role/branch hierarchy on public.profiles.

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.112.2';
import { ClientError, getCorsHeaders, toSafeClientError } from '../_shared/security.ts';

const INTERNAL_DOMAIN = 'users.lumos.local';
const ALLOWED_ROLES = new Set(['super_admin', 'admin', 'manager', 'teacher', 'student', 'parent']);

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

function normalizeUsername(raw: string): string {
  return (raw || '').trim().toLowerCase().replace(/\s+/g, '');
}

function isValidUsername(raw: string): boolean {
  const u = normalizeUsername(raw);
  return /^[a-z0-9._-]{3,32}$/.test(u) && /[a-z0-9]/.test(u) && !u.includes('@');
}

function escapeLikeLiteral(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function generateTempPassword(length = 10): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$';
  const arr = new Uint32Array(length);
  crypto.getRandomValues(arr);
  return Array.from(arr, (n) => chars[n % chars.length]).join('');
}

function getActorBranches(profile: Record<string, any>): string[] {
  const list = Array.isArray(profile.branch_ids) ? [...profile.branch_ids] : [];
  if (profile.branch_id && !list.includes(profile.branch_id)) {
    list.push(profile.branch_id);
  }
  return list.filter(Boolean);
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function resolveEntityUuid(
  adminClient: any,
  table: 'teachers' | 'students' | 'branches',
  rawId?: string | null
): Promise<string | null> {
  if (!rawId) return null;
  const trimmed = String(rawId).trim();
  if (!trimmed || trimmed === 'ALL') return null;
  if (UUID_REGEX.test(trimmed)) return trimmed;

  const { data } = await adminClient
    .from(table)
    .select('id')
    .eq('code', trimmed)
    .limit(1)
    .maybeSingle();

  return data?.id || null;
}

async function resolveEntityUuidList(
  adminClient: any,
  table: 'students' | 'branches',
  rawList: string[]
): Promise<string[]> {
  const resolved: string[] = [];
  for (const item of rawList) {
    const u = await resolveEntityUuid(adminClient, table, item);
    if (u && !resolved.includes(u)) resolved.push(u);
  }
  return resolved;
}

function canActorManage(
  actorProfile: Record<string, any>,
  targetRole: string,
  targetBranchId?: string | null
): boolean {
  const actorRole = actorProfile.role;
  if (actorRole === 'super_admin' || actorRole === 'admin') return true;
  if (actorRole === 'manager') {
    if (!['teacher', 'student', 'parent'].includes(targetRole)) return false;
    const branches = getActorBranches(actorProfile);
    if (!targetBranchId) return false;
    return branches.includes(targetBranchId);
  }
  return false;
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
    const authHeader = req.headers.get('Authorization');

    if (!supabaseUrl || !serviceRoleKey || !anonKey) {
      return jsonResponse(corsHeaders, { success: false, error: 'Server konfiguratsiyasi to‘liq emas.' }, 500);
    }
    if (!authHeader) {
      return jsonResponse(corsHeaders, { success: false, error: 'Avtorizatsiya tokeni talab qilinadi.' }, 401);
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
      return jsonResponse(corsHeaders, { success: false, error: 'Sessiya haqiqiy emas yoki muddati tugagan.' }, 401);
    }

    const { data: actorProfile } = await adminClient
      .from('profiles')
      .select('*')
      .eq('id', userData.user.id)
      .maybeSingle();

    if (
      !actorProfile ||
      actorProfile.is_active === false ||
      !['super_admin', 'admin', 'manager'].includes(actorProfile.role)
    ) {
      return jsonResponse(
        corsHeaders,
        { success: false, error: 'Bu amal faqat faol administrator yoki filial menejeri uchun.' },
        403
      );
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      throw new ClientError('So‘rov ma’lumoti noto‘g‘ri.', 400);
    }
    const action = body?.action as string;

    if (action === 'list') {
      const buildQuery = (selectExpr: string) => {
        let q = adminClient
          .from('profiles')
          .select(selectExpr)
          .order('created_at', { ascending: false });
        if (actorProfile.role === 'manager') {
          const branches = getActorBranches(actorProfile);
          q = q.in('role', ['teacher', 'student', 'parent']);
          if (branches.length > 0) {
            q = q.in('branch_id', branches);
          } else {
            q = q.eq('id', '00000000-0000-0000-0000-000000000000');
          }
        }
        return q;
      };

      let { data, error } = await buildQuery('*, teachers(code), students(code), branches(code)');
      if (error) {
        const fallbackRes = await buildQuery('*');
        data = fallbackRes.data;
        error = fallbackRes.error;
      }
      if (error) throw error;

      const users = (data || []).map((row: any) => {
        const tJoin = Array.isArray(row.teachers) ? row.teachers[0] : row.teachers;
        const sJoin = Array.isArray(row.students) ? row.students[0] : row.students;
        const bJoin = Array.isArray(row.branches) ? row.branches[0] : row.branches;
        return {
          id: row.id,
          username: row.username || (row.email ? row.email.split('@')[0] : ''),
          fullName: row.full_name,
          dbRole: row.role,
          email: row.email || '',
          phone: row.phone || '',
          branchId: bJoin?.code || row.branch_id || null,
          branchIds: Array.isArray(row.branch_ids) ? row.branch_ids : [],
          teacherId: tJoin?.code || row.teacher_id || null,
          studentId: sJoin?.code || row.student_id || null,
          studentIds: Array.isArray(row.student_ids) ? row.student_ids : [],
          isActive: row.is_active !== false,
          mustChangePassword: Boolean(row.must_change_password),
          lastLoginAt: row.last_login_at || null,
          createdAt: row.created_at,
        };
      });

      return jsonResponse(corsHeaders, { success: true, users });
    }

    if (action === 'create') {
      const fullName = String(body?.fullName || '').trim();
      const username = normalizeUsername(String(body?.username || ''));
      const dbRole = String(body?.dbRole || 'student').trim();
      const optionalEmail = String(body?.email || '').trim().toLowerCase();
      const phone = String(body?.phone || '').trim() || null;
      const rawBranchId = body?.branchId ? String(body.branchId) : null;
      const rawBranchIds = Array.isArray(body?.branchIds) ? body.branchIds.filter(Boolean) : [];
      const rawTeacherId = body?.teacherId ? String(body.teacherId) : null;
      const rawStudentId = body?.studentId ? String(body.studentId) : null;
      const rawStudentIds = Array.isArray(body?.studentIds) ? body.studentIds.filter(Boolean) : [];

      const branchId = await resolveEntityUuid(adminClient, 'branches', rawBranchId);
      const branchIds = await resolveEntityUuidList(adminClient, 'branches', rawBranchIds);
      const teacherId = await resolveEntityUuid(adminClient, 'teachers', rawTeacherId);
      const studentId = await resolveEntityUuid(adminClient, 'students', rawStudentId);
      const studentIds = await resolveEntityUuidList(adminClient, 'students', rawStudentIds);
      const tempPassword =
        typeof body?.password === 'string' && body.password.trim().length > 0
          ? body.password.trim()
          : generateTempPassword(10);

      if (!fullName) throw new ClientError('F.I.O kiritilishi shart.', 400);
      if (!isValidUsername(username)) {
        throw new ClientError(
          'Login faqat lotin harflari, raqamlar, nuqta, chiziqcha va _ dan iborat bo‘lishi kerak (3–32 belgi).',
          400
        );
      }
      if (!ALLOWED_ROLES.has(dbRole)) throw new ClientError('Noto‘g‘ri rol tanlandi.', 400);
      if (tempPassword.length < 8) {
        throw new ClientError('Vaqtinchalik parol kamida 8 ta belgidan iborat bo‘lishi kerak.', 400);
      }

      const resolvedBranchId = branchId || branchIds[0] || (actorProfile.role === 'manager' ? actorProfile.branch_id : null);
      if (!canActorManage(actorProfile, dbRole, resolvedBranchId)) {
        return jsonResponse(corsHeaders, { success: false, error: 'Ushbu rol yoki filial uchun huquqingiz yetarli emas.' }, 403);
      }

      const { data: existingMatches } = await adminClient
        .from('profiles')
        .select('id, username')
        .ilike('username', escapeLikeLiteral(username))
        .limit(5);
      const existingUsername = (existingMatches || []).find(
        (r: any) => (r.username || '').toLowerCase() === username
      );

      if (existingUsername) {
        throw new ClientError(`"${username}" logini allaqachon band. Boshqa login tanlang.`, 409);
      }

      const authEmail =
        optionalEmail && optionalEmail.includes('@')
          ? optionalEmail
          : `${username}@${INTERNAL_DOMAIN}`;

      const { data: createdAuth, error: createAuthErr } = await adminClient.auth.admin.createUser({
        email: authEmail,
        password: tempPassword,
        email_confirm: true,
        app_metadata: { role: dbRole },
        user_metadata: { full_name: fullName, username },
      });

      if (createAuthErr || !createdAuth?.user) {
        console.error('[admin-users createUser]', createAuthErr);
        throw new ClientError('Auth hisobini yaratib bo‘lmadi (email yoki login band bo‘lishi mumkin).', 400);
      }

      const { error: profileErr } = await adminClient.from('profiles').upsert({
        id: createdAuth.user.id,
        username,
        role: dbRole,
        full_name: fullName,
        email: authEmail,
        phone,
        branch_id: resolvedBranchId,
        branch_ids: branchIds.length > 0 ? branchIds : resolvedBranchId ? [resolvedBranchId] : [],
        teacher_id: teacherId,
        student_id: studentId,
        student_ids: studentIds.length > 0 ? studentIds : studentId ? [studentId] : [],
        is_active: true,
        must_change_password: true,
      });

      if (profileErr) {
        await adminClient.auth.admin.deleteUser(createdAuth.user.id);
        throw profileErr;
      }

      try {
        await adminClient.from('audit_logs').insert({
          user_id: actorProfile.id,
          user_name: actorProfile.full_name,
          role: actorProfile.role,
          action: 'CREATE',
          target_entity: `Foydalanuvchi: ${username} (${dbRole})`,
          details: `${fullName} uchun hisob yaratildi.`,
          branch_id: resolvedBranchId,
        });
      } catch {
        // ignore
      }

      return jsonResponse(corsHeaders, {
        success: true,
        temporaryPassword: tempPassword,
        user: {
          id: createdAuth.user.id,
          username,
          fullName,
          dbRole,
          email: authEmail,
          phone: phone || '',
          branchId: resolvedBranchId,
          branchIds: branchIds.length > 0 ? branchIds : resolvedBranchId ? [resolvedBranchId] : [],
          teacherId,
          studentId,
          studentIds,
          isActive: true,
          mustChangePassword: true,
        },
      });
    }

    if (action === 'update') {
      const targetId = String(body?.userId || '').trim();
      if (!targetId || !UUID_REGEX.test(targetId)) {
        throw new ClientError('Yaroqli foydalanuvchi ID majburiy.', 400);
      }

      const { data: targetProfile } = await adminClient
        .from('profiles')
        .select('*')
        .eq('id', targetId)
        .maybeSingle();

      if (!targetProfile) throw new ClientError('Foydalanuvchi topilmadi.', 404);

      const nextRole = body?.dbRole ? String(body.dbRole).trim() : targetProfile.role;
      if (!ALLOWED_ROLES.has(nextRole)) throw new ClientError('Noto‘g‘ri rol tanlandi.', 400);

      const nextBranchId =
        body?.branchId !== undefined
          ? await resolveEntityUuid(adminClient, 'branches', body.branchId)
          : targetProfile.branch_id;

      if (
        !canActorManage(actorProfile, targetProfile.role, targetProfile.branch_id) ||
        !canActorManage(actorProfile, nextRole, nextBranchId)
      ) {
        return jsonResponse(corsHeaders, { success: false, error: 'Ushbu foydalanuvchini tahrirlash huquqingiz yo‘q.' }, 403);
      }

      if (targetId === actorProfile.id && nextRole !== targetProfile.role) {
        throw new ClientError('O‘z rolingizni o‘zgartirishga ruxsat etilmaydi.', 403);
      }

      const nextUsername = body?.username
        ? normalizeUsername(String(body.username))
        : targetProfile.username;

      if (nextUsername && !isValidUsername(nextUsername)) {
        throw new ClientError('Login formati noto‘g‘ri (3–32 lotin harfi/raqam/._-).', 400);
      }

      if (nextUsername && nextUsername !== (targetProfile.username || '').toLowerCase()) {
        const { data: dupMatches } = await adminClient
          .from('profiles')
          .select('id, username')
          .ilike('username', escapeLikeLiteral(nextUsername))
          .neq('id', targetId)
          .limit(5);
        const dup = (dupMatches || []).find(
          (r: any) => (r.username || '').toLowerCase() === nextUsername
        );
        if (dup) throw new ClientError(`"${nextUsername}" logini boshqa foydalanuvchiga biriktirilgan.`, 409);
      }

      const nextFullName = body?.fullName !== undefined ? String(body.fullName).trim() : targetProfile.full_name;
      if (!nextFullName) throw new ClientError('F.I.O bo‘sh bo‘lmasligi kerak.', 400);

      const nextBranchIds = Array.isArray(body?.branchIds)
        ? await resolveEntityUuidList(adminClient, 'branches', body.branchIds.filter(Boolean))
        : nextBranchId
        ? [nextBranchId]
        : [];
      const nextTeacherId =
        body?.teacherId !== undefined
          ? await resolveEntityUuid(adminClient, 'teachers', body.teacherId)
          : targetProfile.teacher_id;
      const nextStudentId =
        body?.studentId !== undefined
          ? await resolveEntityUuid(adminClient, 'students', body.studentId)
          : targetProfile.student_id;
      const nextStudentIds = Array.isArray(body?.studentIds)
        ? await resolveEntityUuidList(adminClient, 'students', body.studentIds.filter(Boolean))
        : targetProfile.student_ids || [];

      const { error: updErr } = await adminClient
        .from('profiles')
        .update({
          full_name: nextFullName,
          username: nextUsername,
          role: nextRole,
          phone: body?.phone !== undefined ? (String(body.phone).trim() || null) : targetProfile.phone,
          branch_id: nextBranchId,
          branch_ids: nextBranchIds,
          teacher_id: nextTeacherId,
          student_id: nextStudentId,
          student_ids: nextStudentIds,
        })
        .eq('id', targetId);

      if (updErr) throw updErr;

      await adminClient.auth.admin.updateUserById(targetId, {
        app_metadata: { role: nextRole },
        user_metadata: { full_name: nextFullName, username: nextUsername },
      });

      try {
        await adminClient.from('audit_logs').insert({
          user_id: actorProfile.id,
          user_name: actorProfile.full_name,
          role: actorProfile.role,
          action: 'UPDATE',
          target_entity: `Foydalanuvchi: ${nextUsername || targetId}`,
          details: `Profil/rol yangilandi (${nextRole}).`,
          branch_id: nextBranchId,
        });
      } catch {
        // ignore
      }

      return jsonResponse(corsHeaders, { success: true });
    }

    if (action === 'toggle_status') {
      const targetId = String(body?.userId || '').trim();
      const isActive = Boolean(body?.isActive);
      if (!targetId || !UUID_REGEX.test(targetId)) {
        throw new ClientError('Yaroqli foydalanuvchi ID majburiy.', 400);
      }
      if (targetId === actorProfile.id) {
        throw new ClientError('O‘z hisobingizni bloklay olmaysiz.', 403);
      }

      const { data: targetProfile } = await adminClient
        .from('profiles')
        .select('*')
        .eq('id', targetId)
        .maybeSingle();

      if (!targetProfile) throw new ClientError('Foydalanuvchi topilmadi.', 404);
      if (!canActorManage(actorProfile, targetProfile.role, targetProfile.branch_id)) {
        return jsonResponse(corsHeaders, { success: false, error: 'Ushbu foydalanuvchi holatini o‘zgartira olmaysiz.' }, 403);
      }

      const { error: statusErr } = await adminClient
        .from('profiles')
        .update({ is_active: isActive })
        .eq('id', targetId);
      if (statusErr) throw statusErr;

      await adminClient.auth.admin.updateUserById(targetId, {
        ban_duration: isActive ? 'none' : '876000h',
      });

      try {
        await adminClient.from('audit_logs').insert({
          user_id: actorProfile.id,
          user_name: actorProfile.full_name,
          role: actorProfile.role,
          action: 'UPDATE',
          target_entity: `Foydalanuvchi: ${targetProfile.username || targetId}`,
          details: isActive ? 'Hisob faollashtirildi.' : 'Hisob bloklandi.',
          branch_id: targetProfile.branch_id,
        });
      } catch {
        // ignore
      }

      return jsonResponse(corsHeaders, { success: true, isActive });
    }

    if (action === 'reset_password') {
      const targetId = String(body?.userId || '').trim();
      if (!targetId || !UUID_REGEX.test(targetId)) {
        throw new ClientError('Yaroqli foydalanuvchi ID majburiy.', 400);
      }

      const { data: targetProfile } = await adminClient
        .from('profiles')
        .select('*')
        .eq('id', targetId)
        .maybeSingle();
      if (!targetProfile) throw new ClientError('Foydalanuvchi topilmadi.', 404);
      if (!canActorManage(actorProfile, targetProfile.role, targetProfile.branch_id)) {
        return jsonResponse(corsHeaders, { success: false, error: 'Parolni tiklash huquqingiz yo‘q.' }, 403);
      }

      const newPassword =
        typeof body?.newPassword === 'string' && body.newPassword.trim().length > 0
          ? body.newPassword.trim()
          : generateTempPassword(10);

      if (newPassword.length < 8) {
        throw new ClientError('Yangi parol kamida 8 ta belgidan iborat bo‘lishi kerak.', 400);
      }

      const { error: resetErr } = await adminClient.auth.admin.updateUserById(targetId, {
        password: newPassword,
      });
      if (resetErr) throw resetErr;

      await adminClient
        .from('profiles')
        .update({ must_change_password: true })
        .eq('id', targetId);

      try {
        await adminClient.from('audit_logs').insert({
          user_id: actorProfile.id,
          user_name: actorProfile.full_name,
          role: actorProfile.role,
          action: 'UPDATE',
          target_entity: `Parol tiklandi: ${targetProfile.username || targetId}`,
          details: 'Administrator tomonidan yangi vaqtinchalik parol o‘rnatildi.',
          branch_id: targetProfile.branch_id,
        });
      } catch {
        // ignore
      }

      return jsonResponse(corsHeaders, { success: true, temporaryPassword: newPassword });
    }

    if (action === 'delete') {
      const targetId = String(body?.userId || '').trim();
      if (!targetId || !UUID_REGEX.test(targetId)) {
        throw new ClientError('Yaroqli foydalanuvchi ID majburiy.', 400);
      }
      if (targetId === actorProfile.id) {
        throw new ClientError('O‘zingizni o‘chira olmaysiz.', 403);
      }

      const { data: targetProfile } = await adminClient
        .from('profiles')
        .select('*')
        .eq('id', targetId)
        .maybeSingle();
      if (!targetProfile) throw new ClientError('Foydalanuvchi topilmadi.', 404);
      if (targetProfile.role === 'super_admin' && actorProfile.role !== 'super_admin') {
        return jsonResponse(corsHeaders, { success: false, error: 'Super Adminni o‘chirib bo‘lmaydi.' }, 403);
      }
      if (!canActorManage(actorProfile, targetProfile.role, targetProfile.branch_id)) {
        return jsonResponse(corsHeaders, { success: false, error: 'O‘chirish huquqingiz yo‘q.' }, 403);
      }

      const { error: delErr } = await adminClient.auth.admin.deleteUser(targetId);
      if (delErr) throw delErr;

      try {
        await adminClient.from('audit_logs').insert({
          user_id: actorProfile.id,
          user_name: actorProfile.full_name,
          role: actorProfile.role,
          action: 'DELETE',
          target_entity: `Foydalanuvchi: ${targetProfile.username || targetId}`,
          details: `${targetProfile.full_name} hisobi o‘chirildi.`,
          branch_id: targetProfile.branch_id,
        });
      } catch {
        // ignore
      }

      return jsonResponse(corsHeaders, { success: true });
    }

    return jsonResponse(corsHeaders, { success: false, error: 'Noma’lum amal turi.' }, 400);
  } catch (err: unknown) {
    const safe = toSafeClientError(err, 'Foydalanuvchilarni boshqarishda server xatosi.');
    return jsonResponse(corsHeaders, { success: false, error: safe.message }, safe.status);
  }
});
