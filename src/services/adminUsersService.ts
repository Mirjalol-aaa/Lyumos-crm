import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { DbUserRole, ManagedUserRecord } from '../types/lms';

async function extractEdgeError(error: any, fallback: string): Promise<string> {
  if (!error) return fallback;
  try {
    if (error.context && typeof error.context.json === 'function') {
      const payload = await error.context.json();
      if (payload?.error) return String(payload.error);
    }
  } catch {
    // ignore response parse failure
  }
  const msg = String(error?.message || '');
  if (
    msg.includes('Failed to send a request') ||
    msg.includes('404') ||
    msg.includes('FunctionsFetchError')
  ) {
    return 'Server foydalanuvchilar xizmati (`admin-users` Edge Function) hali Supabase’ga joylashtirilmagan.';
  }
  return msg || fallback;
}

async function invokeAdminUsers<T = any>(body: Record<string, unknown>): Promise<T> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Supabase ulanishi sozlanmagan.');
  }

  const { data, error } = await supabase.functions.invoke('admin-users', { body });
  if (error) {
    throw new Error(await extractEdgeError(error, 'Server bilan bog‘lanishda xatolik yuz berdi.'));
  }
  if (!data?.success) {
    throw new Error(data?.error || 'Amal bajarilmadi.');
  }
  return data as T;
}

export async function listManagedUsers(): Promise<ManagedUserRecord[]> {
  const res = await invokeAdminUsers<{ success: true; users: ManagedUserRecord[] }>({
    action: 'list',
  });
  return res.users || [];
}

export async function createManagedUser(params: {
  fullName: string;
  username: string;
  password?: string;
  dbRole: DbUserRole;
  phone?: string;
  email?: string;
  branchId?: string | null;
  branchIds?: string[];
  teacherId?: string | null;
  studentId?: string | null;
  studentIds?: string[];
}): Promise<{ user: ManagedUserRecord; temporaryPassword: string }> {
  return invokeAdminUsers({
    action: 'create',
    ...params,
  });
}

export async function updateManagedUser(params: {
  userId: string;
  fullName?: string;
  username?: string;
  dbRole?: DbUserRole;
  phone?: string;
  branchId?: string | null;
  branchIds?: string[];
  teacherId?: string | null;
  studentId?: string | null;
  studentIds?: string[];
}): Promise<void> {
  await invokeAdminUsers({
    action: 'update',
    ...params,
  });
}

export async function toggleManagedUserStatus(userId: string, isActive: boolean): Promise<void> {
  await invokeAdminUsers({
    action: 'toggle_status',
    userId,
    isActive,
  });
}

export async function resetManagedUserPassword(
  userId: string,
  newPassword?: string
): Promise<{ temporaryPassword: string }> {
  return invokeAdminUsers({
    action: 'reset_password',
    userId,
    newPassword,
  });
}

export async function deleteManagedUser(userId: string): Promise<void> {
  await invokeAdminUsers({
    action: 'delete',
    userId,
  });
}
