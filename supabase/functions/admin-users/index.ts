// Supabase Edge Function: admin-users
// Privileged server-side user provisioning, username management, blocking, and password resets.
// Enforces JWT verification and role/branch hierarchy on public.profiles.

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.112.2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const INTERNAL_DOMAIN = 'users.lumos.local';
const ALLOWED_ROLES = new Set(['super_admin', 'admin', 'manager', 'teacher', 'student', 'parent']);

function jsonResponse(payload: Record<string, unknown>, status = 200) {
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
    if (!targetBranchId) return branches.length > 0;
    return branches.includes(targetBranchId);
  }
  return false;
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const authHeader = req.headers.get('Authorization');

    if (!supabaseUrl || !serviceRoleKey || !anonKey) {
      return jsonResponse({ success: false, error: 'Server konfiguratsiyasi to‘liq emas.' }, 500);
    }
    if (!authHeader) {
      return jsonResponse({ success: false, error: 'Avtorizatsiya tokeni talab qilinadi.' }, 401);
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
      return jsonResponse({ success: false, error: 'Sessiya haqiqiy emas yoki muddati tugagan.' }, 401);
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
        { success: false, error: 'Bu amal faqat faol administrator yoki filial menejeri uchun.' },
        403
      );
    }

    const body = await req.json();
    const action = body?.action as string;

    // ───────────────────────────────────────────────────────────────────────────
    // 1. LIST USERS
    // ───────────────────────────────────────────────────────────────────────────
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
          }
        }
        return q;
      };

      let { data, error } = await buildQuery('*, teachers(code), students(code), branches(code)');
      if (error) {
        // Fallback if branches/relations are not yet migrated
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

      return jsonResponse({ success: true, users });
    }

    // ───────────────────────────────────────────────────────────────────────────
    // 2. CREATE USER (Username + Temporary Password, Email optional)
    // ───────────────────────────────────────────────────────────────────────────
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

      if (!fullName) throw new Error('F.I.O kiritilishi shart.');
      if (!isValidUsername(username)) {
        throw new Error('Login faqat lotin harflari, raqamlar, nuqta, chiziqcha va _ dan iborat bo‘lishi kerak (3–32 belgi).');
      }
      if (!ALLOWED_ROLES.has(dbRole)) throw new Error('Noto‘g‘ri rol tanlandi.');
      if (tempPassword.length < 8) {
        throw new Error('Vaqtinchalik parol kamida 8 ta belgidan iborat bo‘lishi kerak.');
      }

      const resolvedBranchId = branchId || branchIds[0] || (actorProfile.role === 'manager' ? actorProfile.branch_id : null);
      if (!canActorManage(actorProfile, dbRole, resolvedBranchId)) {
        return jsonResponse({ success: false, error: 'Ushbu rol yoki filial uchun huquqingiz yetarli emas.' }, 403);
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
        throw new Error(`"${username}" logini allaqachon band. Boshqa login tanlang.`);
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
        user_metadata: { full_name: fullName, username, role: dbRole },
      });

      if (createAuthErr || !createdAuth?.user) {
        throw new Error(createAuthErr?.message || 'Auth hisobini yaratib bo‘lmadi.');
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
        throw new Error(profileErr.message);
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
        // ignore if audit_logs not migrated yet
      }

      return jsonResponse({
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

    // ───────────────────────────────────────────────────────────────────────────
    // 3. UPDATE USER (Username, Role, Branch, Profile metadata)
    // ───────────────────────────────────────────────────────────────────────────
    if (action === 'update') {
      const targetId = String(body?.userId || '').trim();
      if (!targetId) throw new Error('Foydalanuvchi ID majburiy.');

      const { data: targetProfile } = await adminClient
        .from('profiles')
        .select('*')
        .eq('id', targetId)
        .maybeSingle();

      if (!targetProfile) throw new Error('Foydalanuvchi topilmadi.');

      const nextRole = body?.dbRole ? String(body.dbRole).trim() : targetProfile.role;
      const nextBranchId =
        body?.branchId !== undefined
          ? await resolveEntityUuid(adminClient, 'branches', body.branchId)
          : targetProfile.branch_id;

      if (
        !canActorManage(actorProfile, targetProfile.role, targetProfile.branch_id) ||
        !canActorManage(actorProfile, nextRole, nextBranchId)
      ) {
        return jsonResponse({ success: false, error: 'Ushbu foydalanuvchini tahrirlash huquqingiz yo‘q.' }, 403);
      }

      if (targetId === actorProfile.id && nextRole !== targetProfile.role) {
        throw new Error('O‘z rolingizni o‘zgartirishga ruxsat etilmaydi.');
      }

      const nextUsername = body?.username
        ? normalizeUsername(String(body.username))
        : targetProfile.username;

      if (nextUsername && !isValidUsername(nextUsername)) {
        throw new Error('Login formati noto‘g‘ri (3–32 lotin harfi/raqam/._-).');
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
        if (dup) throw new Error(`"${nextUsername}" logini boshqa foydalanuvchiga biriktirilgan.`);
      }

      const nextFullName = body?.fullName !== undefined ? String(body.fullName).trim() : targetProfile.full_name;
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

      if (updErr) throw new Error(updErr.message);

      await adminClient.auth.admin.updateUserById(targetId, {
        app_metadata: { role: nextRole },
        user_metadata: { full_name: nextFullName, username: nextUsername, role: nextRole },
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

      return jsonResponse({ success: true });
    }

    // ───────────────────────────────────────────────────────────────────────────
    // 4. TOGGLE ACTIVE / BLOCK USER
    // ───────────────────────────────────────────────────────────────────────────
    if (action === 'toggle_status') {
      const targetId = String(body?.userId || '').trim();
      const isActive = Boolean(body?.isActive);
      if (!targetId) throw new Error('Foydalanuvchi ID majburiy.');
      if (targetId === actorProfile.id) throw new Error('O‘z hisobingizni bloklay olmaysiz.');

      const { data: targetProfile } = await adminClient
        .from('profiles')
        .select('*')
        .eq('id', targetId)
        .maybeSingle();

      if (!targetProfile) throw new Error('Foydalanuvchi topilmadi.');
      if (!canActorManage(actorProfile, targetProfile.role, targetProfile.branch_id)) {
        return jsonResponse({ success: false, error: 'Ushbu foydalanuvchi holatini o‘zgartira olmaysiz.' }, 403);
      }

      const { error: statusErr } = await adminClient
        .from('profiles')
        .update({ is_active: isActive })
        .eq('id', targetId);
      if (statusErr) throw new Error(statusErr.message);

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

      return jsonResponse({ success: true, isActive });
    }

    // ───────────────────────────────────────────────────────────────────────────
    // 5. ADMIN RESET PASSWORD (Without requiring user email)
    // ───────────────────────────────────────────────────────────────────────────
    if (action === 'reset_password') {
      const targetId = String(body?.userId || '').trim();
      if (!targetId) throw new Error('Foydalanuvchi ID majburiy.');

      const { data: targetProfile } = await adminClient
        .from('profiles')
        .select('*')
        .eq('id', targetId)
        .maybeSingle();
      if (!targetProfile) throw new Error('Foydalanuvchi topilmadi.');
      if (!canActorManage(actorProfile, targetProfile.role, targetProfile.branch_id)) {
        return jsonResponse({ success: false, error: 'Parolni tiklash huquqingiz yo‘q.' }, 403);
      }

      const newPassword =
        typeof body?.newPassword === 'string' && body.newPassword.trim().length > 0
          ? body.newPassword.trim()
          : generateTempPassword(10);

      if (newPassword.length < 8) {
        throw new Error('Yangi parol kamida 8 ta belgidan iborat bo‘lishi kerak.');
      }

      const { error: resetErr } = await adminClient.auth.admin.updateUserById(targetId, {
        password: newPassword,
      });
      if (resetErr) throw new Error(resetErr.message);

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

      return jsonResponse({ success: true, temporaryPassword: newPassword });
    }

    // ───────────────────────────────────────────────────────────────────────────
    // 6. DELETE USER
    // ───────────────────────────────────────────────────────────────────────────
    if (action === 'delete') {
      const targetId = String(body?.userId || '').trim();
      if (!targetId) throw new Error('Foydalanuvchi ID majburiy.');
      if (targetId === actorProfile.id) throw new Error('O‘zingizni o‘chira olmaysiz.');

      const { data: targetProfile } = await adminClient
        .from('profiles')
        .select('*')
        .eq('id', targetId)
        .maybeSingle();
      if (!targetProfile) throw new Error('Foydalanuvchi topilmadi.');
      if (targetProfile.role === 'super_admin' && actorProfile.role !== 'super_admin') {
        return jsonResponse({ success: false, error: 'Super Adminni o‘chirib bo‘lmaydi.' }, 403);
      }
      if (!canActorManage(actorProfile, targetProfile.role, targetProfile.branch_id)) {
        return jsonResponse({ success: false, error: 'O‘chirish huquqingiz yo‘q.' }, 403);
      }

      const { error: delErr } = await adminClient.auth.admin.deleteUser(targetId);
      if (delErr) throw new Error(delErr.message);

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

      return jsonResponse({ success: true });
    }

    return jsonResponse({ success: false, error: 'Noma’lum amal turi.' }, 400);
  } catch (err: any) {
    return jsonResponse(
      { success: false, error: err?.message || 'Foydalanuvchilarni boshqarishda xatolik.' },
      400
    );
  }
});
