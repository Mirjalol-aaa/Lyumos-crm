import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
} from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  UserRole,
  Lesson,
  HomeworkTask,
  HomeworkSubmission,
  StudentLeaderboardItem,
} from '../types/lms';
import { UserCredential } from '../data/authCredentials';
import { useCRM } from './CRMContext';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { formatSupabaseError } from '../lib/crmUtils';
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

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatar?: string;
  teacherId?: string;
  studentId?: string;
  studentIds?: string[];
  branchId?: string;
}

interface LMSContextType {
  currentUser: AuthUser | null;
  currentRole: UserRole;
  setCurrentRole: (role: UserRole) => void;
  isAuthLoading: boolean;

  credentials: UserCredential[];
  addOrUpdateCredential: (cred: UserCredential) => void;
  deleteCredential: (id: string) => void;
  generatePassword: () => string;

  loginWithCredentials: (
    loginInput: string,
    passwordInput: string,
    allowedScope?: 'admin_teacher' | 'student' | 'parent'
  ) => Promise<{ success: boolean; message?: string; role?: UserRole }>;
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

function mapDbRoleToPortalRole(dbRole?: string | null): UserRole {
  const normalized = (dbRole || '').toLowerCase().trim();
  if (normalized === 'super_admin' || normalized === 'admin' || normalized === 'manager') {
    return 'admin';
  }
  if (normalized === 'teacher') return 'teacher';
  if (normalized === 'parent') return 'parent';
  return 'student';
}

export const LMSProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { students, attendanceRecords, teachers } = useCRM();

  const [credentials, setCredentials] = useState<UserCredential[]>([]);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  const [currentRole, setCurrentRoleState] = useState<UserRole>('student');
  const [isAuthLoading, setIsAuthLoading] = useState<boolean>(true);

  const [activeTeacherId, setActiveTeacherIdState] = useState<string>('');
  const [activeStudentId, setActiveStudentIdState] = useState<string>('');

  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [homeworkTasks, setHomeworkTasks] = useState<HomeworkTask[]>([]);
  const [submissions, setSubmissions] = useState<HomeworkSubmission[]>([]);
  const [lmsError, setLmsError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);

  const hydrateUserFromSupabase = useCallback(async (authUser: User | null) => {
    if (!authUser || !supabase) {
      setCurrentUser(null);
      setActiveTeacherIdState('');
      setActiveStudentIdState('');
      setIsAuthLoading(false);
      return;
    }

    try {
      const { data: profile } = await supabase
        .from('profiles')
        .select('*, teachers(code), students(code)')
        .eq('id', authUser.id)
        .maybeSingle();

      const metaRole =
        typeof authUser.user_metadata?.role === 'string'
          ? authUser.user_metadata.role
          : undefined;

      const resolvedRole = mapDbRoleToPortalRole(profile?.role || metaRole || 'student');
      const fullName =
        profile?.full_name ||
        (typeof authUser.user_metadata?.full_name === 'string'
          ? authUser.user_metadata.full_name
          : '') ||
        authUser.email ||
        'Foydalanuvchi';

      const teacherJoin = Array.isArray((profile as any)?.teachers)
        ? (profile as any).teachers[0]
        : (profile as any)?.teachers;
      const studentJoin = Array.isArray((profile as any)?.students)
        ? (profile as any).students[0]
        : (profile as any)?.students;

      const teacherId =
        teacherJoin?.code ||
        profile?.teacher_id ||
        (typeof authUser.user_metadata?.teacher_id === 'string'
          ? authUser.user_metadata.teacher_id
          : undefined);

      const studentId =
        studentJoin?.code ||
        profile?.student_id ||
        (typeof authUser.user_metadata?.student_id === 'string'
          ? authUser.user_metadata.student_id
          : undefined);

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

      const mappedUser: AuthUser = {
        id: authUser.id,
        name: fullName,
        email: profile?.email || authUser.email || '',
        role: resolvedRole,
        avatar: profile?.avatar || undefined,
        teacherId,
        studentId,
        studentIds,
        branchId: profile?.branch_id || undefined,
      };

      setCurrentUser(mappedUser);
      setCurrentRoleState(resolvedRole);
      if (teacherId) setActiveTeacherIdState(teacherId);
      if (studentId) setActiveStudentIdState(studentId);
      else if (studentIds && studentIds[0]) setActiveStudentIdState(studentIds[0]);
    } catch (err) {
      console.error('[LMS Auth] Failed to hydrate user profile:', err);
      setCurrentUser(null);
    } finally {
      setIsAuthLoading(false);
    }
  }, []);

  useEffect(() => {
    // Purge legacy plaintext localStorage auth caches if present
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
      (_event: string, session: Session | null) => {
        if (!mounted) return;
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
      if (currentUser?.role !== 'admin') return;
      setCurrentRoleState(role);
    },
    [currentUser?.role]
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

  const generatePassword = (): string => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#';
    let pass = '';
    const array = new Uint32Array(12);
    crypto.getRandomValues(array);
    for (let i = 0; i < array.length; i++) {
      pass += chars.charAt(array[i] % chars.length);
    }
    return pass;
  };

  const addOrUpdateCredential = useCallback((newCred: UserCredential) => {
    // Store non-secret metadata only; passwords are never persisted client-side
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
  ): Promise<{ success: boolean; message?: string; role?: UserRole }> => {
    const email = loginInput.trim().toLowerCase();
    const password = passwordInput.trim();

    if (!email) {
      return { success: false, message: 'Iltimos, email manzilini kiriting.' };
    }
    if (!password) {
      return { success: false, message: 'Iltimos, parolni kiriting.' };
    }

    if (!isSupabaseConfigured || !supabase) {
      return {
        success: false,
        message: 'Supabase ulanmagan. Tizimga kirish uchun server ulanishi talab qilinadi.',
      };
    }

    if (!email.includes('@')) {
      return {
        success: false,
        message: 'Iltimos, to‘liq email manzilingizni kiriting (masalan: admin@lumos.uz).',
      };
    }

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error || !data.user) {
        return {
          success: false,
          message:
            error?.message === 'Invalid login credentials'
              ? 'Email yoki parol noto‘g‘ri.'
              : error?.message || 'Tizimga kirishda xatolik yuz berdi.',
        };
      }

      const { data: profile, error: profileErr } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', data.user.id)
        .maybeSingle();

      if (profileErr) {
        await supabase.auth.signOut();
        return {
          success: false,
          message: `Foydalanuvchi profilini tekshirishda xatolik: ${profileErr.message}`,
        };
      }

      const metaRole =
        typeof data.user.user_metadata?.role === 'string'
          ? data.user.user_metadata.role
          : undefined;
      const resolvedRole = mapDbRoleToPortalRole(profile?.role || metaRole || 'student');

      if (allowedScope === 'admin_teacher' && (resolvedRole === 'student' || resolvedRole === 'parent')) {
        await supabase.auth.signOut();
        return {
          success: false,
          message:
            'Bu kirish oynasi faqat ma’muriyat va o‘qituvchilar uchun. Talaba/ota-onalar portali orqali kiring.',
        };
      }

      if (allowedScope === 'student' && (resolvedRole === 'admin' || resolvedRole === 'teacher')) {
        await supabase.auth.signOut();
        return {
          success: false,
          message:
            'Ma’muriyat va o‘qituvchilar "Xodimlar portali" orqali kirishi shart.',
        };
      }

      await hydrateUserFromSupabase(data.user);
      return { success: true, role: resolvedRole };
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

  const logout = async (): Promise<void> => {
    try {
      if (isSupabaseConfigured && supabase) {
        await supabase.auth.signOut();
      }
    } finally {
      setCurrentUser(null);
      setActiveTeacherIdState('');
      setActiveStudentIdState('');
      window.location.hash = '#/';
    }
  };

  const refreshLmsData = useCallback(async () => {
    if (!isSupabaseConfigured) {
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
  }, []);

  useEffect(() => {
    void refreshLmsData();
  }, [refreshLmsData]);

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
        credentials,
        addOrUpdateCredential,
        deleteCredential,
        generatePassword,
        loginWithCredentials,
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
