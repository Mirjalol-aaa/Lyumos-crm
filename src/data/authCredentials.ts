import type { UserRole } from '../types/lms';

export interface UserCredential {
  id: string;
  role: UserRole;
  name: string;
  login: string;
  password?: string;
  details: string;
  teacherId?: string;
  studentId?: string;
  studentIds?: string[];
  branchId?: string;
}

/**
 * Security policy: Do NOT store plaintext passwords or default credentials in client bundles.
 * Authentication uses Supabase Auth (`supabase.auth`) and `public.profiles`.
 */
export const OFFICIAL_CREDENTIALS: UserCredential[] = [];
