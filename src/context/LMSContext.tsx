import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useRef,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  DbUserRole,
  UserRole,
  Lesson,
  HomeworkTask,
  HomeworkSubmission,
  StudentLeaderboardItem,
} from '../types/lms';
import { UserCredential } from '../data/authCredentials';
import { useCRM } from './CRMContext';
import { isSupabaseConfigured, supabase, supabaseConfigError } from '../lib/supabase';
import { formatSupabaseError } from '../lib/crmUtils';
import {
  checkScopeCompatibility,
  generateTemporaryPassword,
  isAccountActiveForLogin,
  normalizeDbRole,
  resolvePortalRole,
  validatePasswordStrength,
} from '../lib/authUtils';
import {
  fetchAllLessons,
  saveLesson as saveLessonApi,
  deleteLesson as deleteLessonApi,
  fetchAllHomeworkTasks,
  saveHomeworkTask as saveHomeworkTaskApi,
  deleteHomeworkTask as deleteHomeworkTaskApi,
  fetchAllSubmissions,
  submitStudentHomework,
  gradeHomeworkSubmission,
  calculateLeaderboard,
} from '../services/lmsService';

const LEGACY_ADMIN_UUID = '2579a451-f91c-4a0f-ab0b-33eccb8d9006';

export interface AuthUser {
  id: string;
  username: string;
  name: string;
  email: string;
  role: UserRole;
  dbRole: DbUserRole;
  avatar?: string;
  teacherId?: string;
  studentId?: string;
  studentIds?: string[];
  branchId?: string;
  branchIds?: string[];
  isActive: boolean;
  mustChangePassword: boolean;
}

interface LMSContextType {
  currentUser: AuthUser | null;
  currentRole: UserRole;
  setCurrentRole: (role: UserRole) => void;
  isAuthLoading: boolean;
  authError: string | null;
  clearAuthError: () => void;

  credentials: UserCredential[];
  addOrUpdateCredential: (cred: UserCredential) => void;
  deleteCredential: (id: string) => void;
  generatePassword: () => string;

  loginWithCredentials: (
    loginInput: string,
    passwordInput: string,
    allowedScope?: 'admin_teacher' | 'student' | 'parent'
  ) => Promise<{
    success: boolean;
    message?: string;
    role?: UserRole;
    mustChangePassword?: boolean;
  }>;
  changeOwnPassword: (newPassword: string) => Promise<{ success: boolean; message?: string }>;
  logout: () => Promise<void>;

  activeTeacherId: string;
  setActiveTeacherId: (id: string) => void;

  activeStudentId: string;
  setActiveStudentId: (id: string) => void;

  lessons: Lesson[];
  homeworkTasks: HomeworkTask[];
  submissions: HomeworkSubmission[];
  lmsError: string | null;

  addLesson: (lessonData: Omit<Lesson, 'id' | 'createdAt'>) => Promise<Lesson>;
  deleteLesson: (lessonId: string) => Promise<void>;

  addHomeworkTask: (taskData: Omit<HomeworkTask, 'id' | 'createdAt'>) => Promise<HomeworkTask>;
  deleteHomeworkTask: (taskId: string) => Promise<void>;

  submitHomework: (params: {
    taskId: string;
    studentId: string;
    submissionText: string;
    attachmentUrl?: string;
  }) => Promise<HomeworkSubmission>;

  gradeSubmission: (
    submissionId: string,
    score: number,
    feedback: string,
    teacherName?: string
  ) => Promise<void>;

  getLeaderboard: (groupId?: string | null) => StudentLeaderboardItem[];
  refreshLmsData: () => Promise<void>;
  isLoading: boolean;
}

const LMSContext = createContext<LMSContextType | undefined>(undefined);

async function parseEdgeError(error: any): Promise<{ isMissingFunction: boolean; message: string }> {
  let message = '';
  try {
    if (error?.context && typeof error.context.json === 'function') {
      const payload = await error.context.json();
      if (payload?.error) message = String(payload.error);
    }
  } catch {
    // ignore parse failure
  }

  const rawMsg = String(error?.message || '');
  const status = error?.context?.status;
  const isMissingFunction =
    status === 404 ||
    rawMsg.includes('Failed to send a request') ||
    rawMsg.includes('FunctionsFetchError');

  return {
    isMissingFunction,
    message: message || rawMsg || 'Autentifikatsiya serveri xatosi.',
  };
}

export const LMSProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { students, attendanceRecords, teachers } = useCRM();

  const [credentials, setCredentials] = useState<UserCredential[]>([]);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [currentRole, setCurrentRoleState] = useState<UserRole>('student');
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const [activeTeacherId, setActiveTeacherIdState] = useState<string>('');
  const [activeStudentId, setActiveStudentIdState] = useState<string>('');

  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [homeworkTasks, setHomeworkTasks] = useState<HomeworkTask[]>([]);
  const [submissions, setSubmissions] = useState<HomeworkSubmission[]>([]);
  const [lmsError, setLmsError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const refreshLmsInFlightRef = useRef<Promise<void> | null>(null);
  const lastHydratedUserIdRef = useRef<string | null>(null);

  const refreshLmsData = useCallback(async () => {
    if (refreshLmsInFlightRef.current) {
      return refreshLmsInFlightRef.current;
    }

    const task = (async () => {
      if (!isSupabaseConfigured || !supabase) {
        setLessons([]);
        setHomeworkTasks([]);
        setSubmissions([]);
        return;
      }

      const { data: sessionData } = await supabase.auth.getSession();
      if (!sessionData?.session?.user) {
        setLessons([]);
        setHomeworkTasks([]);
        setSubmissions([]);
        return;
      }

      setIsLoading(true);
      setLmsError(null);
      try {
        const [lRes, hRes, sRes] = await Promise.all([
          fetchAllLessons(),
          fetchAllHomeworkTasks(),
          fetchAllSubmissions(),
        ]);
        setLessons(lRes);
        setHomeworkTasks(hRes);
        setSubmissions(sRes);
      } catch (err) {
        const formatted = formatSupabaseError(err, 'LMS ma’lumotlarini yuklashda xatolik yuz berdi.');
        setLmsError(formatted.message);
      } finally {
        setIsLoading(false);
      }
    })();

    refreshLmsInFlightRef.current = task;
    try {
      await task;
    } finally {
      if (refreshLmsInFlightRef.current === task) {
        refreshLmsInFlightRef.current = null;
      }
    }
  }, []);

  const hydrateUserFromSupabase = useCallback(
    async (authUser: User | null): Promise<AuthUser | null> => {
      if (!authUser || !supabase) {
        lastHydratedUserIdRef.current = null;
        setCurrentUser(null);
        setActiveTeacherIdState('');
        setActiveStudentIdState('');
        setLessons([]);
        setHomeworkTasks([]);
        setSubmissions([]);
        setIsAuthLoading(false);
        return null;
      }

      try {
        const { data: profile, error: profileErr } = await supabase
          .from('profiles')
          .select('*, teachers(code), students(code)')
          .eq('id', authUser.id)
          .maybeSingle();

        if (profileErr && authUser.id !== LEGACY_ADMIN_UUID) {
          console.error('[LMS Auth] Profile query error:', profileErr);
          await supabase.auth.signOut();
          setAuthError(`Profilni tekshirishda xatolik: ${profileErr.message}`);
          setCurrentUser(null);
          return null;
        }

        if (profile && !isAccountActiveForLogin(profile.is_active)) {
          await supabase.auth.signOut();
          setAuthError(
            'Hisobingiz administrator tomonidan bloklangan. Markaz ma’muriyatiga murojaat qiling.'
          );
          setCurrentUser(null);
          return null;
        }

        const rawRole =
          profile?.role ||
          (typeof authUser.app_metadata?.role === 'string'
            ? authUser.app_metadata.role
            : undefined) ||
          (!profile && authUser.id === LEGACY_ADMIN_UUID ? 'super_admin' : undefined);

        const dbRole = normalizeDbRole(rawRole);
        const portalRole = resolvePortalRole(dbRole);

        if (!dbRole || !portalRole) {
          await supabase.auth.signOut();
          setAuthError(
            'Foydalanuvchi profili yoki roli bazada topilmadi. Administratorga murojaat qiling.'
          );
          setCurrentUser(null);
          return null;
        }

        const fullName =
          profile?.full_name ||
          (typeof authUser.user_metadata?.full_name === 'string'
            ? authUser.user_metadata.full_name
            : '') ||
          authUser.email ||
          'Foydalanuvchi';

        const username =
          profile?.username ||
          (typeof authUser.user_metadata?.username === 'string'
            ? authUser.user_metadata.username
            : '') ||
          (authUser.email ? authUser.email.split('@')[0] : '');

        const teacherJoin = Array.isArray((profile as any)?.teachers)
          ? (profile as any).teachers[0]
          : (profile as any)?.teachers;
        const studentJoin = Array.isArray((profile as any)?.students)
          ? (profile as any).students[0]
          : (profile as any)?.students;

        const teacherId = teacherJoin?.code || profile?.teacher_id || undefined;
        const studentId = studentJoin?.code || profile?.student_id || undefined;

        let studentIds: string[] | undefined = studentId ? [studentId] : undefined;
        if (Array.isArray(profile?.student_ids) && profile.student_ids.length > 0) {
          const rawIds = profile.student_ids as string[];
          const { data: childRows } = await supabase
            .from('students')
            .select('id, code')
            .in('id', rawIds);
          if (childRows && childRows.length > 0) {
            studentIds = childRows.map((c: any) => c.code || c.id);
          } else {
            studentIds = rawIds;
          }
        }

        const branchIds = Array.isArray(profile?.branch_ids)
          ? (profile.branch_ids as string[]).filter(Boolean)
          : [];
        if (profile?.branch_id && !branchIds.includes(profile.branch_id)) {
          branchIds.unshift(profile.branch_id);
        }

        const mappedUser: AuthUser = {
          id: authUser.id,
          username,
          name: fullName,
          email: profile?.email || authUser.email || '',
          role: portalRole,
          dbRole,
          avatar: profile?.avatar || undefined,
          teacherId,
          studentId,
          studentIds,
          branchId: profile?.branch_id || branchIds[0] || undefined,
          branchIds,
          isActive: isAccountActiveForLogin(profile?.is_active),
          mustChangePassword: Boolean(profile?.must_change_password),
        };

        lastHydratedUserIdRef.current = authUser.id;
        setAuthError(null);
        setCurrentUser(mappedUser);
        setCurrentRoleState(portalRole);
        if (teacherId) setActiveTeacherIdState(teacherId);
        if (studentId) setActiveStudentIdState(studentId);
        else if (studentIds && studentIds[0]) setActiveStudentIdState(studentIds[0]);

        void refreshLmsData();
        return mappedUser;
      } catch (err) {
        console.error('[LMS Auth] Failed to hydrate user profile:', err);
        setCurrentUser(null);
        return null;
      } finally {
        setIsAuthLoading(false);
      }
    },
    [refreshLmsData]
  );

  useEffect(() => {
    try {
      localStorage.removeItem('lumos_credentials_db');
      localStorage.removeItem('lyumos_credentials_db');
      localStorage.removeItem('lumos_auth_user');
      localStorage.removeItem('lyumos_auth_user');
    } catch {
      // ignore storage restrictions
    }

    if (!isSupabaseConfigured || !supabase) {
      setIsAuthLoading(false);
      return;
    }

    let mounted = true;
    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!mounted) return;
        void hydrateUserFromSupabase(data.session?.user ?? null);
      })
      .catch(() => {
        if (mounted) setIsAuthLoading(false);
      });

    const { data: listener } = supabase.auth.onAuthStateChange(
      (event: string, session: Session | null) => {
        if (!mounted) return;
        if (event === 'INITIAL_SESSION') return;
        if (event === 'TOKEN_REFRESHED' && session?.user?.id === lastHydratedUserIdRef.current) {
          return;
        }
        void hydrateUserFromSupabase(session?.user ?? null);
      }
    );

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [hydrateUserFromSupabase]);

  const setCurrentRole = useCallback(
    (role: UserRole) => {
      if (currentUser?.dbRole !== 'super_admin' && currentUser?.dbRole !== 'admin') return;
      setCurrentRoleState(role);
    },
    [currentUser?.dbRole]
  );

  const setActiveTeacherId = useCallback(
    (id: string) => {
      if (currentUser?.role !== 'admin') return;
      setActiveTeacherIdState(id);
    },
    [currentUser?.role]
  );

  const setActiveStudentId = useCallback(
    (id: string) => {
      if (currentUser?.role === 'admin') {
        setActiveStudentIdState(id);
        return;
      }
      if (currentUser?.role === 'parent' && currentUser.studentIds?.includes(id)) {
        setActiveStudentIdState(id);
      }
    },
    [currentUser]
  );

  const generatePassword = (): string => generateTemporaryPassword(12);

  const addOrUpdateCredential = useCallback((newCred: UserCredential) => {
    const sanitized: UserCredential = {
      ...newCred,
      password: '',
    };
    setCredentials((prev) => {
      const idx = prev.findIndex(
        (c) => c.id === sanitized.id || c.login.toLowerCase() === sanitized.login.toLowerCase()
      );
      if (idx >= 0) {
        return prev.map((c, i) => (i === idx ? sanitized : c));
      }
      return [sanitized, ...prev];
    });
  }, []);

  const deleteCredential = useCallback((id: string) => {
    setCredentials((prev) => prev.filter((c) => c.id !== id));
  }, []);

  const loginWithCredentials = async (
    loginInput: string,
    passwordInput: string,
    allowedScope?: 'admin_teacher' | 'student' | 'parent'
  ): Promise<{
    success: boolean;
    message?: string;
    role?: UserRole;
    mustChangePassword?: boolean;
  }> => {
    const cleanLogin = loginInput.trim();
    const password = passwordInput;

    if (!cleanLogin) {
      return { success: false, message: 'Iltimos, login nomingizni kiriting.' };
    }
    if (!password.trim()) {
      return { success: false, message: 'Iltimos, parolni kiriting.' };
    }

    if (!isSupabaseConfigured || !supabase) {
      return {
        success: false,
        message:
          supabaseConfigError ||
          'Supabase ulanmagan. Tizimga kirish uchun server ulanishi talab qilinadi.',
      };
    }

    setAuthError(null);

    try {
      // Primary path: Secure server-side username/phone/email login Edge Function
      const { data: fnData, error: fnError } = await supabase.functions.invoke('auth-login', {
        body: {
          login: cleanLogin,
          password,
          scope: allowedScope,
        },
      });

      if (!fnError && fnData?.success && fnData?.session) {
        const { data: sessionRes, error: setSessionErr } = await supabase.auth.setSession({
          access_token: fnData.session.access_token,
          refresh_token: fnData.session.refresh_token,
        });

        if (setSessionErr || !sessionRes?.user) {
          return {
            success: false,
            message: setSessionErr?.message || 'Sessiyani faollashtirib bo‘lmadi.',
          };
        }

        const hydrated = await hydrateUserFromSupabase(sessionRes.user);
        if (!hydrated) {
          return {
            success: false,
            message:
              'Foydalanuvchi profili yuklanmadi yoki hisob faol emas. Administratorga murojaat qiling.',
          };
        }

        return {
          success: true,
          role: hydrated.role,
          mustChangePassword: hydrated.mustChangePassword,
        };
      }

      if (fnError) {
        const parsed = await parseEdgeError(fnError);

        if (!parsed.isMissingFunction) {
          return { success: false, message: parsed.message };
        }

        // Fallback ONLY if `auth-login` Edge Function is not deployed yet AND user supplied an explicit email
        if (!cleanLogin.includes('@')) {
          return {
            success: false,
            message:
              'Username bilan kirish uchun Supabase’da `auth-login` Edge Function joylashtirilishi kerak.',
          };
        }

        const { data: directData, error: directErr } = await supabase.auth.signInWithPassword({
          email: cleanLogin.toLowerCase(),
          password,
        });

        if (directErr || !directData.user) {
          return {
            success: false,
            message:
              directErr?.message === 'Invalid login credentials'
                ? 'Login yoki parol noto‘g‘ri.'
                : directErr?.message || 'Tizimga kirishda xatolik yuz berdi.',
          };
        }

        const hydrated = await hydrateUserFromSupabase(directData.user);
        if (!hydrated) {
          return {
            success: false,
            message: 'Foydalanuvchi profili yoki roli topilmadi. Administratorga murojaat qiling.',
          };
        }

        const scopeCheck = checkScopeCompatibility(hydrated.role, allowedScope);
        if (!scopeCheck.ok) {
          await supabase.auth.signOut();
          setCurrentUser(null);
          return { success: false, message: scopeCheck.message };
        }

        return {
          success: true,
          role: hydrated.role,
          mustChangePassword: hydrated.mustChangePassword,
        };
      }

      return {
        success: false,
        message: fnData?.error || 'Login yoki parol noto‘g‘ri.',
      };
    } catch (err) {
      return {
        success: false,
        message:
          err instanceof Error
            ? err.message
            : 'Autentifikatsiya serveri bilan bog‘lanib bo‘lmadi.',
      };
    }
  };

  const changeOwnPassword = async (
    newPassword: string
  ): Promise<{ success: boolean; message?: string }> => {
    if (!isSupabaseConfigured || !supabase || !currentUser) {
      return { success: false, message: 'Avval tizimga kiring.' };
    }

    const strength = validatePasswordStrength(newPassword);
    if (!strength.ok) {
      return { success: false, message: strength.message };
    }

    const { error } = await supabase.auth.updateUser({ password: newPassword.trim() });
    if (error) {
      return { success: false, message: error.message };
    }

    try {
      await supabase
        .from('profiles')
        .update({ must_change_password: false })
        .eq('id', currentUser.id);
    } catch {
      // ignore if column not yet migrated
    }

    setCurrentUser((prev) => (prev ? { ...prev, mustChangePassword: false } : prev));
    return { success: true };
  };

  const logout = async (): Promise<void> => {
    try {
      if (isSupabaseConfigured && supabase) {
        await supabase.auth.signOut();
      }
    } finally {
      setCurrentUser(null);
      setActiveTeacherIdState('');
      setActiveStudentIdState('');
      setLessons([]);
      setHomeworkTasks([]);
      setSubmissions([]);
      window.location.hash = '#/';
    }
  };

  const addLesson = async (lessonData: Omit<Lesson, 'id' | 'createdAt'>): Promise<Lesson> => {
    const newLesson: Lesson = {
      ...lessonData,
      id: `LSN-${Date.now()}`,
      code: `LSN-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    const saved = await saveLessonApi(newLesson);
    setLessons((prev) => [saved, ...prev]);
    return saved;
  };

  const deleteLesson = async (lessonId: string): Promise<void> => {
    await deleteLessonApi(lessonId);
    setLessons((prev) => prev.filter((l) => l.id !== lessonId));
  };

  const addHomeworkTask = async (
    taskData: Omit<HomeworkTask, 'id' | 'createdAt'>
  ): Promise<HomeworkTask> => {
    const newTask: HomeworkTask = {
      ...taskData,
      id: `HW-${Date.now()}`,
      code: `HW-${Date.now()}`,
      createdAt: new Date().toISOString(),
    };
    const saved = await saveHomeworkTaskApi(newTask);
    setHomeworkTasks((prev) => [saved, ...prev]);
    return saved;
  };

  const deleteHomeworkTask = async (taskId: string): Promise<void> => {
    await deleteHomeworkTaskApi(taskId);
    setHomeworkTasks((prev) => prev.filter((t) => t.id !== taskId));
  };

  const submitHomework = async ({
    taskId,
    studentId,
    submissionText,
    attachmentUrl,
  }: {
    taskId: string;
    studentId: string;
    submissionText: string;
    attachmentUrl?: string;
  }): Promise<HomeworkSubmission> => {
    const student = students.find((s) => s.id === studentId);
    const task = homeworkTasks.find((t) => t.id === taskId);

    const newSub = await submitStudentHomework({
      taskId,
      taskTitle: task?.title,
      maxScore: task?.maxScore || 100,
      studentId,
      studentName: student?.fullName || 'Talaba',
      studentAvatar: student?.avatar,
      groupId: student?.groupId,
      groupName: student?.groupName,
      submissionText,
      attachmentUrl,
    });

    setSubmissions((prev) => {
      const idx = prev.findIndex((s) => s.taskId === taskId && s.studentId === studentId);
      if (idx >= 0) {
        return prev.map((item, i) => (i === idx ? newSub : item));
      }
      return [newSub, ...prev];
    });

    return newSub;
  };

  const gradeSubmission = async (
    submissionId: string,
    score: number,
    feedback: string,
    teacherName?: string
  ): Promise<void> => {
    const currentTeacher = teachers.find((t) => t.id === activeTeacherId);
    const name = teacherName || currentTeacher?.fullName || currentUser?.name || 'Ustoz';

    const updated = await gradeHomeworkSubmission(submissionId, score, feedback, name);
    setSubmissions((prev) => prev.map((s) => (s.id === submissionId ? updated : s)));
  };

  const getLeaderboard = useCallback(
    (groupId?: string | null) => {
      return calculateLeaderboard(students, submissions, attendanceRecords, groupId);
    },
    [students, submissions, attendanceRecords]
  );

  return (
    <LMSContext.Provider
      value={{
        currentUser,
        currentRole,
        setCurrentRole,
        isAuthLoading,
        authError,
        clearAuthError,
        credentials,
        addOrUpdateCredential,
        deleteCredential,
        generatePassword,
        loginWithCredentials,
        changeOwnPassword,
        logout,
        activeTeacherId,
        setActiveTeacherId,
        activeStudentId,
        setActiveStudentId,
        lessons,
        homeworkTasks,
        submissions,
        lmsError,
        addLesson,
        deleteLesson,
        addHomeworkTask,
        deleteHomeworkTask,
        submitHomework,
        gradeSubmission,
        getLeaderboard,
        refreshLmsData,
        isLoading,
      }}
    >
      {children}
    </LMSContext.Provider>
  );
};

export const useLMS = () => {
  const context = useContext(LMSContext);
  if (!context) {
    throw new Error('useLMS must be used within an LMSProvider');
  }
  return context;
};
