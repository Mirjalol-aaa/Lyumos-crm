import React, {
  createContext,
  useContext,
  useState,
  useMemo,
  useEffect,
  useCallback,
  useRef,
} from 'react';

import {
  Student,
  Teacher,
  Group,
  Expense,
  NotificationItem,
  CalendarEvent,
  CenterSettings,
  PageType,
  PaymentStatus,
  PaymentMethod,
  AttendanceRecord,
} from '../types/crm';
import { Branch, AdminUser } from '../types/admin';
import { INITIAL_BRANCHES } from '../data/branchesData';
import { INITIAL_ADMINS } from '../data/adminsData';

import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { migrateSeedDataIfNeeded } from '../services/migrationService';
import { initialSettings } from '../data/initialData';

import {
  fetchAllCrmData,

  insertStudent,
  updateStudentInDb,
  deleteStudentFromDb,
  updateGroupStudentCount,

  upsertPayment,

  insertTeacher,
  updateTeacherInDb,
  deleteTeacherFromDb,

  insertGroup,
  updateGroupInDb,
  deleteGroupFromDb,

  insertExpense,
  updateExpenseInDb,
  deleteExpenseFromDb,

  insertAttendanceRecords,

  insertNotification,
  markNotificationReadInDb,
  clearAllNotificationsInDb,

  upsertSettings,

  nextStudentId,
  nextTeacherId,
  nextGroupId,
  nextExpenseId,

  buildInitialPayments,
  generateReceiptNo,
} from '../services/crmService';

import {
  enrichGroupsWithCounts,
} from '../lib/adapters';

import {
  calculateFinancialSummary,
  checkGroupCapacity,
  formatSupabaseError,
} from '../lib/crmUtils';

import {
  getCurrentAcademicMonth,
  isCurrentCalendarMonth,
} from '../constants/academic';


// ─────────────────────────────────────────────────────────────────────────────
// CONTEXT TYPE
// ─────────────────────────────────────────────────────────────────────────────

interface CRMContextType {
  activePage: PageType;
  setActivePage: (page: PageType) => void;

  searchQuery: string;
  setSearchQuery: (query: string) => void;

  isGlobalSearchOpen: boolean;
  setIsGlobalSearchOpen: (open: boolean) => void;

  isLoading: boolean;
  isInitialized: boolean;
  error: string | null;
  clearError: () => void;

  refreshData: () => Promise<void>;

  settings: CenterSettings;

  updateSettings: (
    newSettings: Partial<CenterSettings>
  ) => Promise<void>;

  students: Student[];
  teachers: Teacher[];
  groups: Group[];

  expenses: Expense[];

  notifications: NotificationItem[];
  calendarEvents: CalendarEvent[];
  attendanceRecords: AttendanceRecord[];


  // STUDENTS

  addStudent: (
    student: Omit<Student, 'id' | 'payments'>
  ) => Promise<void>;

  addStudentsBulk: (
    students: Omit<Student, 'id' | 'payments'>[]
  ) => Promise<Student[]>;

  updateStudent: (
    id: string,
    updated: Partial<Student>
  ) => Promise<void>;

  deleteStudent: (
    id: string
  ) => Promise<void>;


  // PAYMENTS

  recordPayment: (params: {
    studentId: string;
    month: string;
    amount: number;
    discount?: number;
    method: PaymentMethod;
    notes?: string;
  }) => Promise<void>;


  // TEACHERS

  addTeacher: (
    teacher: Omit<
      Teacher,
      'id' | 'groupsCount' | 'studentsCount' | 'rating'
    >
  ) => Promise<void>;

  updateTeacher: (
    id: string,
    updated: Partial<Teacher>
  ) => Promise<void>;

  deleteTeacher: (
    id: string
  ) => Promise<void>;


  // GROUPS

  addGroup: (
    group: Omit<
      Group,
      'id' | 'currentStudentsCount'
    >
  ) => Promise<void>;

  updateGroup: (
    id: string,
    updated: Partial<Group>
  ) => Promise<void>;

  deleteGroup: (
    id: string
  ) => Promise<void>;


  // EXPENSES

  addExpense: (
    expense: Omit<Expense, 'id'>
  ) => Promise<void>;

  updateExpense: (
    id: string,
    updated: Partial<Expense>
  ) => Promise<void>;

  deleteExpense: (
    id: string
  ) => Promise<void>;


  // ATTENDANCE

  saveAttendance: (
    records: Omit<AttendanceRecord, 'id'>[]
  ) => Promise<void>;


  // NOTIFICATIONS

  markNotificationRead: (
    id: string
  ) => Promise<void>;

  clearAllNotifications: () => Promise<void>;


  // SELECTED ITEMS

  selectedStudentId: string | null;

  setSelectedStudentId: (
    id: string | null
  ) => void;


  selectedTeacherId: string | null;

  setSelectedTeacherId: (
    id: string | null
  ) => void;


  selectedGroupId: string | null;

  setSelectedGroupId: (
    id: string | null
  ) => void;


  // MODALS

  isAddStudentModalOpen: boolean;

  setIsAddStudentModalOpen: (
    open: boolean
  ) => void;

  isImportStudentsModalOpen: boolean;

  setIsImportStudentsModalOpen: (
    open: boolean
  ) => void;


  isReceivePaymentModalOpen: boolean;

  setIsReceivePaymentModalOpen: (
    open: boolean
  ) => void;


  paymentModalDefaultStudentId:
    string | null;

  setPaymentModalDefaultStudentId: (
    id: string | null
  ) => void;


  paymentModalDefaultMonth:
    string | null;

  setPaymentModalDefaultMonth: (
    month: string | null
  ) => void;


  isAddTeacherModalOpen: boolean;

  setIsAddTeacherModalOpen: (
    open: boolean
  ) => void;


  isAddGroupModalOpen: boolean;

  setIsAddGroupModalOpen: (
    open: boolean
  ) => void;


  isAddExpenseModalOpen: boolean;

  setIsAddExpenseModalOpen: (
    open: boolean
  ) => void;


  financials: {
    totalStudents: number;
    activeStudents: number;
    newStudentsThisMonth: number;

    monthlyExpectedIncome: number;

    paidIncome: number;
    unpaidIncome: number;

    expensesTotal: number;
    netProfit: number;

    overallAttendancePercentage: number;

    currentAcademicMonth: string;

    unpaidCount: number;
  };

  // BRANCHES & ADMINS
  branches: Branch[];
  admins: AdminUser[];
  selectedBranchFilter: string;
  setSelectedBranchFilter: (branchId: string) => void;
  addBranch: (branch: Omit<Branch, 'id' | 'createdAt'>) => void;
  updateBranch: (id: string, updated: Partial<Branch>) => void;
  deleteBranch: (id: string) => void;
  addAdmin: (admin: Omit<AdminUser, 'id' | 'createdAt'>) => void;
  updateAdmin: (id: string, updated: Partial<AdminUser>) => void;
  deleteAdmin: (id: string) => void;
}


// ─────────────────────────────────────────────────────────────────────────────
// CONTEXT
// ─────────────────────────────────────────────────────────────────────────────

const CRMContext =
  createContext<CRMContextType | undefined>(
    undefined
  );


// ─────────────────────────────────────────────────────────────────────────────
// PROVIDER
// ─────────────────────────────────────────────────────────────────────────────

export const CRMProvider: React.FC<{
  children: React.ReactNode;
}> = ({ children }) => {


  // ───────────────────────────────────────────────────────────────────────────
  // UI STATE
  // ───────────────────────────────────────────────────────────────────────────

  const validPages: PageType[] = [
    'dashboard',
    'branches',
    'credentials',
    'students',
    'payments',
    'attendance',
    'teachers',
    'groups',
    'reports',
    'expenses',
    'settings',
    'schedule',
    'homework',
    'grades',
    'applications',
    'teachers_workload',
    'courses_groups',
    'students_hub',
    'finance_payroll',
    'audit_settings',
  ];


  const getPageFromHash = (): PageType => {
    if (typeof window === 'undefined') {
      return 'dashboard';
    }

    const page = window.location.hash
      .replace(/^#\/?/, '')
      .trim() as PageType;

    return validPages.includes(page)
      ? page
      : 'dashboard';
  };


  const [
    activePage,
    setActivePageState,
  ] = useState<PageType>(() => {
    return getPageFromHash();
  });


  const setActivePage = useCallback(
    (page: PageType) => {
      setActivePageState(page);

      const nextHash = `#/${page}`;

      if (window.location.hash !== nextHash) {
        window.history.pushState(
          null,
          '',
          nextHash
        );
      }
    },
    []
  );


  useEffect(() => {
    const syncPageFromUrl = () => {
      setActivePageState(
        getPageFromHash()
      );
    };


    if (!window.location.hash) {
      window.history.replaceState(
        null,
        '',
        '#/dashboard'
      );
    } else {
      syncPageFromUrl();
    }


    window.addEventListener(
      'popstate',
      syncPageFromUrl
    );

    window.addEventListener(
      'hashchange',
      syncPageFromUrl
    );


    return () => {
      window.removeEventListener(
        'popstate',
        syncPageFromUrl
      );

      window.removeEventListener(
        'hashchange',
        syncPageFromUrl
      );
    };
  }, []);


  const [
    searchQuery,
    setSearchQuery,
  ] = useState('');


  const [
    isGlobalSearchOpen,
    setIsGlobalSearchOpen,
  ] = useState(false);


  // ───────────────────────────────────────────────────────────────────────────
  // SYSTEM STATE
  // ───────────────────────────────────────────────────────────────────────────

  const [
    isLoading,
    setIsLoading,
  ] = useState(true);


  const [
    isInitialized,
    setIsInitialized,
  ] = useState(false);


  const [
    error,
    setError,
  ] = useState<string | null>(null);


  // ───────────────────────────────────────────────────────────────────────────
  // SETTINGS
  // ───────────────────────────────────────────────────────────────────────────

  const [
    settings,
    setSettings,
  ] = useState<CenterSettings>(() => {
    const savedTheme = typeof window !== 'undefined'
      ? (localStorage.getItem('lumos_theme') as 'light' | 'dark' | 'system' | null)
      : null;

    return {
      centerName: 'LUMOS O‘quv Markazi',
      tagline: 'Bilim bilan yorqin kelajakka!',
      phone: '+998 95 821 30 01',
      email: 'info@lumos.uz',
      address: 'LUMOS o‘quv markazi',
      currency: 'UZS',
      currencySymbol: 'so‘m',
      academicYear: '2025 - 2026',
      language: 'uz',
      theme: (savedTheme as 'light' | 'dark' | 'system') || 'light',
      enableSmsNotifications: true,
      autoRemindUnpaid: true,
      discountPolicyMax: 20,
      telegramBotToken: '',
      telegramChatId: '',
      enableTelegramAttendance: true,
      enableTelegramPayments: true,
      eskizEmail: '',
      eskizPassword: '',
      eskizToken: '',
      eskizFrom: '4546',
      enableSmsAttendance: true,
      enableSmsPayments: true,
    };
  });

  useEffect(() => {
    const activeTheme = settings.theme || 'light';
    try {
      localStorage.setItem('lumos_theme', activeTheme);
    } catch {
      // LocalStorage might be restricted
    }

    const applyTheme = (isDark: boolean) => {
      if (isDark) {
        document.documentElement.classList.add('dark');
        document.body.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
        document.body.classList.remove('dark');
      }
    };

    if (activeTheme === 'system') {
      const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
      applyTheme(mediaQuery.matches);

      const handleChange = (e: MediaQueryListEvent) => {
        applyTheme(e.matches);
      };

      mediaQuery.addEventListener('change', handleChange);
      return () => mediaQuery.removeEventListener('change', handleChange);
    } else {
      applyTheme(activeTheme === 'dark');
    }
  }, [settings.theme]);


  // ───────────────────────────────────────────────────────────────────────────
  // MAIN DATA
  // ───────────────────────────────────────────────────────────────────────────

  const [
    students,
    setStudents,
  ] = useState<Student[]>([]);


  const [
    teachers,
    setTeachers,
  ] = useState<Teacher[]>([]);


  const [
    groups,
    setGroups,
  ] = useState<Group[]>([]);


  const [
    expenses,
    setExpenses,
  ] = useState<Expense[]>([]);


  const [
    notifications,
    setNotifications,
  ] = useState<NotificationItem[]>([]);


  const [
    calendarEvents,
    setCalendarEvents,
  ] = useState<CalendarEvent[]>([]);


  const [
    attendanceRecords,
    setAttendanceRecords,
  ] = useState<AttendanceRecord[]>([]);

  // ───────────────────────────────────────────────────────────────────────────
  // BRANCHES & ADMINS STATE (SUPER ADMIN)
  // ───────────────────────────────────────────────────────────────────────────

  const [branches, setBranches] = useState<Branch[]>(() => {
    try {
      const saved = localStorage.getItem('lumos_branches_db');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error('Error loading branches from storage', e);
    }
    return INITIAL_BRANCHES;
  });

  useEffect(() => {
    try {
      localStorage.setItem('lumos_branches_db', JSON.stringify(branches));
    } catch (e) {
      console.error('Error saving branches to storage', e);
    }
  }, [branches]);

  const [admins, setAdmins] = useState<AdminUser[]>(() => {
    try {
      const saved = localStorage.getItem('lumos_admins_db');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error('Error loading admins from storage', e);
    }
    return INITIAL_ADMINS;
  });

  useEffect(() => {
    try {
      localStorage.setItem('lumos_admins_db', JSON.stringify(admins));
    } catch (e) {
      console.error('Error saving admins to storage', e);
    }
  }, [admins]);

  const [selectedBranchFilter, setSelectedBranchFilter] = useState<string>('all');

  const addBranch = useCallback((branchData: Omit<Branch, 'id' | 'createdAt'>) => {
    const newBranch: Branch = {
      ...branchData,
      id: `BR-${Date.now().toString().slice(-4)}`,
      createdAt: new Date().toISOString().split('T')[0],
    };
    setBranches((prev) => [newBranch, ...prev]);
  }, []);

  const updateBranch = useCallback((id: string, updated: Partial<Branch>) => {
    setBranches((prev) =>
      prev.map((b) => (b.id === id ? { ...b, ...updated } : b))
    );
  }, []);

  const deleteBranch = useCallback((id: string) => {
    setBranches((prev) => prev.filter((b) => b.id !== id));
  }, []);

  const addAdmin = useCallback((adminData: Omit<AdminUser, 'id' | 'createdAt'>) => {
    const newAdmin: AdminUser = {
      ...adminData,
      id: `ADM-${Date.now().toString().slice(-3)}`,
      createdAt: new Date().toISOString().split('T')[0],
      lastActive: 'Hozir faol',
    };
    setAdmins((prev) => [newAdmin, ...prev]);
  }, []);

  const updateAdmin = useCallback((id: string, updated: Partial<AdminUser>) => {
    setAdmins((prev) =>
      prev.map((a) => (a.id === id ? { ...a, ...updated } : a))
    );
  }, []);

  const deleteAdmin = useCallback((id: string) => {
    setAdmins((prev) => prev.filter((a) => a.id !== id));
  }, []);


  // ───────────────────────────────────────────────────────────────────────────
  // SELECTED ITEMS
  // ───────────────────────────────────────────────────────────────────────────

  const [
    selectedStudentId,
    setSelectedStudentId,
  ] = useState<string | null>(null);


  const [
    selectedTeacherId,
    setSelectedTeacherId,
  ] = useState<string | null>(null);


  const [
    selectedGroupId,
    setSelectedGroupId,
  ] = useState<string | null>(null);


  // ───────────────────────────────────────────────────────────────────────────
  // MODALS
  // ───────────────────────────────────────────────────────────────────────────

  const [
    isAddStudentModalOpen,
    setIsAddStudentModalOpen,
  ] = useState(false);

  const [
    isImportStudentsModalOpen,
    setIsImportStudentsModalOpen,
  ] = useState(false);


  const [
    isReceivePaymentModalOpen,
    setIsReceivePaymentModalOpen,
  ] = useState(false);


  const [
    paymentModalDefaultStudentId,
    setPaymentModalDefaultStudentId,
  ] = useState<string | null>(null);


  const [
    paymentModalDefaultMonth,
    setPaymentModalDefaultMonth,
  ] = useState<string | null>(null);


  const [
    isAddTeacherModalOpen,
    setIsAddTeacherModalOpen,
  ] = useState(false);


  const [
    isAddGroupModalOpen,
    setIsAddGroupModalOpen,
  ] = useState(false);


  const [
    isAddExpenseModalOpen,
    setIsAddExpenseModalOpen,
  ] = useState(false);


  // ───────────────────────────────────────────────────────────────────────────
  // APPLY CRM DATA
  // ───────────────────────────────────────────────────────────────────────────

  const applyCrmData = useCallback(
    (
      data: Awaited<
        ReturnType<typeof fetchAllCrmData>
      >
    ) => {
      setStudents(data.students);
      setTeachers(data.teachers);
      setGroups(data.groups);

      setExpenses(data.expenses);

      setNotifications(
        data.notifications
      );

      setCalendarEvents(
        data.calendarEvents
      );

      setAttendanceRecords(
        data.attendanceRecords
      );

      setSettings(
        data.settings
      );
    },
    []
  );


  // ───────────────────────────────────────────────────────────────────────────
  // REFRESH DATA
  // ───────────────────────────────────────────────────────────────────────────

  const clearPrivateData = useCallback(() => {
    setStudents([]);
    setTeachers([]);
    setGroups([]);
    setExpenses([]);
    setNotifications([]);
    setCalendarEvents([]);
    setAttendanceRecords([]);
    setSettings(initialSettings);
    setError(null);
  }, []);

  const refreshInFlightRef = useRef<Promise<void> | null>(null);

  const refreshData = useCallback(async () => {
    if (refreshInFlightRef.current) {
      return refreshInFlightRef.current;
    }

    const task = (async () => {
      setIsLoading(true);
      setError(null);

      if (!isSupabaseConfigured || !supabase) {
        clearPrivateData();
        setError('Supabase ulanmagan. Haqiqiy ma’lumotlarni yuklash uchun ulanish sozlamalarini tekshiring.');
        setIsInitialized(true);
        setIsLoading(false);
        return;
      }

      try {
        const { data: sessionData } = await supabase.auth.getSession();
        if (!sessionData?.session?.user) {
          clearPrivateData();
          return;
        }

        if (import.meta.env.VITE_ENABLE_DEMO_SEED === 'true') {
          try {
            await migrateSeedDataIfNeeded();
          } catch (seedErr) {
            console.warn('[CRM Sync] Seed check skipped:', seedErr);
          }
        }

        const data = await fetchAllCrmData();
        if (data) {
          applyCrmData(data);
        }
      } catch (err) {
        const message =
          err instanceof Error && err.message
            ? err.message
            : 'Ma’lumotlarni bazadan yuklashda xatolik yuz berdi.';
        console.error('[CRM Sync] Failed to fetch CRM data:', err);
        setError(message);
      } finally {
        setIsInitialized(true);
        setIsLoading(false);
      }
    })();

    refreshInFlightRef.current = task;
    try {
      await task;
    } finally {
      if (refreshInFlightRef.current === task) {
        refreshInFlightRef.current = null;
      }
    }
  }, [applyCrmData, clearPrivateData]);


  // ───────────────────────────────────────────────────────────────────────────
  // INITIAL LOAD & AUTH SESSION SYNC
  // ───────────────────────────────────────────────────────────────────────────

  useEffect(() => {
    void refreshData();

    if (!isSupabaseConfigured || !supabase) return;

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || !session?.user) {
        clearPrivateData();
        setIsInitialized(true);
        setIsLoading(false);
      } else if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
        void refreshData();
      }
    });

    return () => {
      listener.subscription.unsubscribe();
    };
  }, [refreshData, clearPrivateData]);


  // ───────────────────────────────────────────────────────────────────────────
  // ERROR HANDLER
  // ───────────────────────────────────────────────────────────────────────────

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  const ensureSupabaseReady = (actionLabel: string) => {
    if (!isSupabaseConfigured) {
      const err = new Error(
        `Supabase ulanmagan. ${actionLabel} uchun ulanish sozlamalarini tekshiring.`
      );
      setError(err.message);
      throw err;
    }
  };


  // ───────────────────────────────────────────────────────────────────────────
  // SETTINGS
  // ───────────────────────────────────────────────────────────────────────────

  const updateSettings = async (
    newSettings: Partial<CenterSettings>
  ): Promise<void> => {
    const merged: CenterSettings = {
      ...settings,
      ...newSettings,
    };

    if (newSettings.theme) {
      const nextTheme = newSettings.theme;
      try {
        localStorage.setItem('lumos_theme', nextTheme);
      } catch {
        // Ignore storage errors
      }

      document.documentElement.classList.add('theme-transitioning');

      const isDark =
        nextTheme === 'dark' ||
        (nextTheme === 'system' &&
          typeof window !== 'undefined' &&
          window.matchMedia('(prefers-color-scheme: dark)').matches);

      if (isDark) {
        document.documentElement.classList.add('dark');
        document.body.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
        document.body.classList.remove('dark');
      }

      setTimeout(() => {
        document.documentElement.classList.remove('theme-transitioning');
      }, 500);
    }

    ensureSupabaseReady('Sozlamalarni saqlash');

    try {
      setError(null);
      await upsertSettings(merged);
      setSettings(merged);
    } catch (err) {
      const formatted = formatSupabaseError(err, 'Sozlamalarni bazaga saqlashda xatolik yuz berdi.');
      setError(formatted.message);
      throw formatted;
    }
  };


  // ───────────────────────────────────────────────────────────────────────────
  // STUDENT CREATE
  // ───────────────────────────────────────────────────────────────────────────

  const addStudent = async (
    newStudentData: Omit<Student, 'id' | 'payments'>
  ): Promise<void> => {
    ensureSupabaseReady('O‘quvchi qo‘shish');

    if (newStudentData.groupId && (newStudentData.status === 'Active' || newStudentData.status === 'Trial')) {
      const targetGroup = groups.find((g) => g.id === newStudentData.groupId);
      const capCheck = checkGroupCapacity(targetGroup, students, 1);
      if (targetGroup && !capCheck.ok) {
        const capErr = new Error(capCheck.message || 'Guruh sig‘imi to‘lgan.');
        setError(capErr.message);
        throw capErr;
      }
    }

    const newId = nextStudentId(students);
    const initialPayments = buildInitialPayments();
    const newStudent: Student = {
      ...newStudentData,
      id: newId,
      payments: initialPayments,
    };

    try {
      setError(null);
      await insertStudent(newStudent, initialPayments);

      if (newStudent.groupId) {
        await updateGroupStudentCount(newStudent.groupId, 1).catch((cntErr) => {
          console.warn('[CRM Student] Group count update warning:', cntErr);
        });
      }

      const nextStudents = [newStudent, ...students];
      setStudents(nextStudents);
      setGroups((prev) => enrichGroupsWithCounts(prev, nextStudents));

      const newNotif: NotificationItem = {
        id: `NOTIF-${Date.now()}`,
        title: 'Yangi o‘quvchi qo‘shildi',
        message: `${newStudent.fullName} — ${newStudent.groupName || 'guruhga'} biriktirildi.`,
        time: 'Hozirgina',
        type: 'student',
        read: false,
      };
      setNotifications((prev) => [newNotif, ...prev]);
      void insertNotification(newNotif).catch(() => {});
    } catch (err) {
      const formatted = formatSupabaseError(err, 'O‘quvchini saqlashda xatolik yuz berdi.');
      setError(formatted.message);
      throw formatted;
    }
  };

  const addStudentsBulk = async (
    newStudentsData: Omit<Student, 'id' | 'payments'>[]
  ): Promise<Student[]> => {
    if (!newStudentsData || newStudentsData.length === 0) {
      return [];
    }

    ensureSupabaseReady('O‘quvchilarni import qilish');

    // Capacity pre-check per target group
    const incomingCounts = new Map<string, number>();
    for (const data of newStudentsData) {
      if (data.groupId && (data.status === 'Active' || data.status === 'Trial')) {
        incomingCounts.set(data.groupId, (incomingCounts.get(data.groupId) ?? 0) + 1);
      }
    }
    for (const [groupId, addQty] of incomingCounts.entries()) {
      const targetGroup = groups.find((g) => g.id === groupId);
      if (targetGroup) {
        const capCheck = checkGroupCapacity(targetGroup, students, addQty);
        if (!capCheck.ok) {
          const capErr = new Error(capCheck.message || 'Guruh sig‘imi yetarli emas.');
          setError(capErr.message);
          throw capErr;
        }
      }
    }

    const initialPayments = buildInitialPayments();
    const createdStudents: Student[] = [];

    const existingNums = students
      .map((student) => parseInt(student.id.replace('STU-', ''), 10))
      .filter((number) => !Number.isNaN(number));

    let maxId = existingNums.length > 0 ? Math.max(...existingNums) : 1000;

    for (const data of newStudentsData) {
      maxId += 1;
      createdStudents.push({
        ...data,
        id: `STU-${maxId}`,
        payments: initialPayments,
      });
    }

    const succeeded: Student[] = [];
    const failedErrors: string[] = [];

    for (const student of createdStudents) {
      try {
        await insertStudent(student, initialPayments);
        succeeded.push(student);
      } catch (err) {
        const msg = formatSupabaseError(err, 'Saqlash xatosi').message;
        failedErrors.push(`${student.fullName}: ${msg}`);
      }
    }

    if (succeeded.length > 0) {
      const nextStudents = [...succeeded, ...students];
      setStudents(nextStudents);
      setGroups((prev) => enrichGroupsWithCounts(prev, nextStudents));

      const groupDeltas: Record<string, number> = {};
      succeeded.forEach((s) => {
        if (s.groupId) {
          groupDeltas[s.groupId] = (groupDeltas[s.groupId] || 0) + 1;
        }
      });
      await Promise.allSettled(
        Object.entries(groupDeltas).map(([gId, delta]) => updateGroupStudentCount(gId, delta))
      );

      const newNotif: NotificationItem = {
        id: `NOTIF-${Date.now()}`,
        title: 'O‘quvchilar import qilindi',
        message: `${succeeded.length} nafar yangi o‘quvchi ro‘yxatga kiritildi.`,
        time: 'Hozirgina',
        type: 'student',
        read: false,
      };
      setNotifications((prev) => [newNotif, ...prev]);
      void insertNotification(newNotif).catch(() => {});
    }

    if (failedErrors.length > 0) {
      const summaryErr = new Error(
        `${succeeded.length} ta saqlandi, ${failedErrors.length} ta xatolik bilan o‘tkazib yuborildi: ${failedErrors[0]}`
      );
      setError(summaryErr.message);
      throw summaryErr;
    }

    setError(null);
    return succeeded;
  };


  // ───────────────────────────────────────────────────────────────────────────
  // STUDENT UPDATE
  // ───────────────────────────────────────────────────────────────────────────

  const updateStudent = async (
    id: string,
    updated: Partial<Student>
  ): Promise<void> => {
    ensureSupabaseReady('O‘quvchini yangilash');

    const existing = students.find((s) => s.id === id);
    const nextGroupId = updated.groupId ?? existing?.groupId;
    const nextStatus = updated.status ?? existing?.status;
    if (
      nextGroupId &&
      (nextStatus === 'Active' || nextStatus === 'Trial') &&
      (updated.groupId !== undefined && updated.groupId !== existing?.groupId ||
        (updated.status !== undefined && existing?.status !== 'Active' && existing?.status !== 'Trial'))
    ) {
      const targetGroup = groups.find((g) => g.id === nextGroupId);
      if (targetGroup) {
        const capCheck = checkGroupCapacity(targetGroup, students, 1, id);
        if (!capCheck.ok) {
          const capErr = new Error(capCheck.message || 'Guruh sig‘imi to‘lgan.');
          setError(capErr.message);
          throw capErr;
        }
      }
    }

    try {
      setError(null);
      await updateStudentInDb(id, updated);
      const nextStudents = students.map((student) =>
        student.id === id ? { ...student, ...updated } : student
      );
      setStudents(nextStudents);
      setGroups((prev) => enrichGroupsWithCounts(prev, nextStudents));
    } catch (err) {
      const formatted = formatSupabaseError(err, 'O‘quvchi ma’lumotlarini yangilashda xatolik yuz berdi.');
      setError(formatted.message);
      throw formatted;
    }
  };


  // ───────────────────────────────────────────────────────────────────────────
  // STUDENT DELETE
  // ───────────────────────────────────────────────────────────────────────────

  const deleteStudent = async (id: string): Promise<void> => {
    ensureSupabaseReady('O‘quvchini o‘chirish');

    const targetStudent = students.find((student) => student.id === id);

    try {
      setError(null);
      await deleteStudentFromDb(id);

      if (targetStudent?.groupId) {
        await updateGroupStudentCount(targetStudent.groupId, -1).catch(() => {});
      }

      const nextStudents = students.filter((student) => student.id !== id);
      setStudents(nextStudents);
      setGroups((prev) => enrichGroupsWithCounts(prev, nextStudents));

      if (selectedStudentId === id) {
        setSelectedStudentId(null);
      }
    } catch (err) {
      const formatted = formatSupabaseError(err, 'O‘quvchini o‘chirishda xatolik yuz berdi.');
      setError(formatted.message);
      throw formatted;
    }
  };


  // ───────────────────────────────────────────────────────────────────────────
  // PAYMENT
  // ───────────────────────────────────────────────────────────────────────────

  const recordPayment = async ({
    studentId,
    month,
    amount,
    discount = 0,
    method,
    notes,
  }: {
    studentId: string;
    month: string;
    amount: number;
    discount?: number;
    method: PaymentMethod;
    notes?: string;
  }): Promise<void> => {
    ensureSupabaseReady('To‘lovni qayd etish');

    if (!Number.isFinite(amount) || amount < 0 || !Number.isFinite(discount) || discount < 0) {
      const err = new Error('To‘lov va chegirma summasi manfiy bo‘lmagan haqiqiy son bo‘lishi kerak.');
      setError(err.message);
      throw err;
    }

    const targetStudent = students.find((student) => student.id === studentId);
    const today = new Date().toISOString().split('T')[0];

    const existingPayment = targetStudent?.payments?.[month];
    if (
      existingPayment?.status === 'Paid' &&
      existingPayment.paymentDate === today &&
      existingPayment.amountPaid === amount &&
      existingPayment.method === method
    ) {
      const dupErr = new Error(
        `Takroriy to‘lov aniqlandi: ${month} oyi uchun ${amount.toLocaleString()} so‘m bugun (${existingPayment.receiptNo || ''}) allaqachon kiritilgan.`
      );
      setError(dupErr.message);
      throw dupErr;
    }

    const receiptNo = generateReceiptNo();
    const status: PaymentStatus = discount > 0 ? 'Discount' : 'Paid';

    const paymentData = {
      status,
      amountPaid: amount,
      discount,
      paymentDate: today,
      method,
      receiptNo,
    };

    try {
      setError(null);
      await upsertPayment(studentId, month, paymentData, notes);

      setStudents((prev) =>
        prev.map((student) => {
          if (student.id !== studentId) return student;
          const currentPayment = student.payments[month] || {
            status: 'Unpaid' as PaymentStatus,
            amountPaid: 0,
            discount: 0,
          };
          return {
            ...student,
            payments: {
              ...student.payments,
              [month]: {
                ...currentPayment,
                ...paymentData,
              },
            },
          };
        })
      );

      if (targetStudent) {
        const newNotif: NotificationItem = {
          id: `NOTIF-${Date.now()}`,
          title: 'To‘lov qabul qilindi',
          message: `${Number(amount).toLocaleString()} so‘m (${month}, ${targetStudent.fullName}, ${method}).`,
          time: 'Hozirgina',
          type: 'payment',
          read: false,
        };
        setNotifications((prev) => [newNotif, ...prev]);
        void insertNotification(newNotif).catch(() => {});
      }
    } catch (err) {
      const formatted = formatSupabaseError(err, 'To‘lovni bazaga yozishda xatolik yuz berdi.');
      setError(formatted.message);
      throw formatted;
    }
  };


  // ───────────────────────────────────────────────────────────────────────────
  // TEACHER CREATE
  // ───────────────────────────────────────────────────────────────────────────

  const addTeacher = async (
    teacherData: Omit<
      Teacher,
      'id' | 'groupsCount' | 'studentsCount' | 'rating'
    >
  ): Promise<void> => {
    ensureSupabaseReady('O‘qituvchi qo‘shish');

    const newTeacher: Teacher = {
      ...teacherData,
      id: nextTeacherId(teachers),
      groupsCount: 0,
      studentsCount: 0,
      rating: 5.0,
    };

    try {
      setError(null);
      await insertTeacher(newTeacher);
      setTeachers((prev) => [newTeacher, ...prev]);
    } catch (err) {
      const formatted = formatSupabaseError(err, 'O‘qituvchini bazaga saqlashda xatolik yuz berdi.');
      setError(formatted.message);
      throw formatted;
    }
  };


  // ───────────────────────────────────────────────────────────────────────────
  // TEACHER UPDATE
  // ───────────────────────────────────────────────────────────────────────────

  const updateTeacher = async (
    id: string,
    updated: Partial<Teacher>
  ): Promise<void> => {
    ensureSupabaseReady('O‘qituvchini yangilash');

    try {
      setError(null);
      await updateTeacherInDb(id, updated);
      setTeachers((prev) =>
        prev.map((teacher) =>
          teacher.id === id ? { ...teacher, ...updated } : teacher
        )
      );
    } catch (err) {
      const formatted = formatSupabaseError(err, 'O‘qituvchi ma’lumotlarini yangilashda xatolik yuz berdi.');
      setError(formatted.message);
      throw formatted;
    }
  };


  // ───────────────────────────────────────────────────────────────────────────
  // TEACHER DELETE
  // ───────────────────────────────────────────────────────────────────────────

  const deleteTeacher = async (id: string): Promise<void> => {
    ensureSupabaseReady('O‘qituvchini o‘chirish');

    try {
      setError(null);
      await deleteTeacherFromDb(id);
      setTeachers((prev) => prev.filter((teacher) => teacher.id !== id));
      if (selectedTeacherId === id) {
        setSelectedTeacherId(null);
      }
    } catch (err) {
      const formatted = formatSupabaseError(err, 'O‘qituvchini o‘chirishda xatolik yuz berdi.');
      setError(formatted.message);
      throw formatted;
    }
  };


  // ───────────────────────────────────────────────────────────────────────────
  // GROUP CREATE
  // ───────────────────────────────────────────────────────────────────────────

  const formatGroupMutationError = (err: unknown, fallback: string): Error => {
    const raw = err instanceof Error ? err.message : String(err ?? '');
    const lower = raw.toLowerCase();

    if (lower.includes('23503') || lower.includes('foreign key')) {
      if (lower.includes('students')) {
        return new Error('Bu guruhga biriktirilgan o‘quvchilar mavjud. Avval o‘quvchilarni boshqa guruhga o‘tkazing.');
      }
      if (lower.includes('attendance')) {
        return new Error('Bu guruh bo‘yicha davomat yozuvlari mavjudligi sababli o‘chirib bo‘lmadi.');
      }
      return new Error('Bu guruh boshqa ma’lumotlar bilan bog‘langanligi sababli amalni bajarib bo‘lmadi.');
    }

    if (lower.includes('42501') || lower.includes('row-level security') || lower.includes('permission denied')) {
      return new Error('Bu amalni bajarish uchun ruxsat yetarli emas.');
    }

    if (lower.includes('22p02') || lower.includes('invalid input syntax for type uuid')) {
      return new Error('Tanlangan ustoz yoki guruh bazada topilmadi.');
    }

    if (lower.includes('23505') || lower.includes('duplicate key')) {
      return new Error('Bunday nom yoki kodli guruh allaqachon mavjud.');
    }

    return new Error(raw || fallback);
  };

  const addGroup = async (
    groupData:
      Omit<
        Group,
        'id'
        | 'currentStudentsCount'
      >
  ): Promise<void> => {
    if (!isSupabaseConfigured) {
      const err = new Error('Supabase ulanmagan. Guruhni saqlab bo‘lmadi.');
      setError(err.message);
      throw err;
    }

    const newGroup: Group = {
      ...groupData,
      id: nextGroupId(groups),
      currentStudentsCount: 0,
    };

    try {
      setError(null);
      await insertGroup(newGroup);
      setGroups(prev => [newGroup, ...prev]);
    } catch (err) {
      const formatted = formatGroupMutationError(err, 'Yangi guruhni saqlashda xatolik yuz berdi.');
      console.error('[CRM Group] Insert failed:', err);
      setError(formatted.message);
      throw formatted;
    }
  };


  // ───────────────────────────────────────────────────────────────────────────
  // GROUP UPDATE
  // ───────────────────────────────────────────────────────────────────────────

  const updateGroup = async (
    id: string,
    updated: Partial<Group>
  ): Promise<void> => {
    if (!isSupabaseConfigured) {
      const err = new Error('Supabase ulanmagan. Guruhni yangilab bo‘lmadi.');
      setError(err.message);
      throw err;
    }

    try {
      setError(null);
      await updateGroupInDb(id, updated);
      setGroups(prev =>
        prev.map(group =>
          group.id === id
            ? { ...group, ...updated }
            : group
        )
      );
    } catch (err) {
      const formatted = formatGroupMutationError(err, 'Guruh ma’lumotlarini yangilashda xatolik yuz berdi.');
      console.error('[CRM Group] Update failed:', err);
      setError(formatted.message);
      throw formatted;
    }
  };


  // ───────────────────────────────────────────────────────────────────────────
  // GROUP DELETE
  // ───────────────────────────────────────────────────────────────────────────

  const deleteGroup = async (
    id: string
  ): Promise<void> => {
    if (!isSupabaseConfigured) {
      const err = new Error('Supabase ulanmagan. Guruhni o‘chirib bo‘lmadi.');
      setError(err.message);
      throw err;
    }

    try {
      setError(null);
      await deleteGroupFromDb(id);
      setGroups(prev =>
        prev.filter(group => group.id !== id)
      );

      if (selectedGroupId === id) {
        setSelectedGroupId(null);
      }
    } catch (err) {
      const formatted = formatGroupMutationError(err, 'Guruhni o‘chirishda xatolik yuz berdi.');
      console.error('[CRM Group] Delete failed:', err);
      setError(formatted.message);
      throw formatted;
    }
  };


  // ───────────────────────────────────────────────────────────────────────────
  // EXPENSE CREATE
  // ───────────────────────────────────────────────────────────────────────────

  const addExpense = async (
    expenseData: Omit<Expense, 'id'>
  ): Promise<void> => {
    ensureSupabaseReady('Xarajat qo‘shish');

    const newExpense: Expense = {
      ...expenseData,
      id: nextExpenseId(expenses),
    };

    try {
      setError(null);
      await insertExpense(newExpense);
      setExpenses((prev) => [newExpense, ...prev]);
    } catch (err) {
      const formatted = formatSupabaseError(err, 'Xarajatni saqlashda xatolik yuz berdi.');
      setError(formatted.message);
      throw formatted;
    }
  };


  // ───────────────────────────────────────────────────────────────────────────
  // EXPENSE UPDATE
  // ───────────────────────────────────────────────────────────────────────────

  const updateExpense = async (
    id: string,
    updated: Partial<Expense>
  ): Promise<void> => {
    ensureSupabaseReady('Xarajatni yangilash');

    try {
      setError(null);
      await updateExpenseInDb(id, updated);
      setExpenses((prev) =>
        prev.map((expense) =>
          expense.id === id ? { ...expense, ...updated } : expense
        )
      );
    } catch (err) {
      const formatted = formatSupabaseError(err, 'Xarajatni yangilashda xatolik yuz berdi.');
      setError(formatted.message);
      throw formatted;
    }
  };


  // ───────────────────────────────────────────────────────────────────────────
  // EXPENSE DELETE
  // ───────────────────────────────────────────────────────────────────────────

  const deleteExpense = async (id: string): Promise<void> => {
    ensureSupabaseReady('Xarajatni o‘chirish');

    try {
      setError(null);
      await deleteExpenseFromDb(id);
      setExpenses((prev) => prev.filter((expense) => expense.id !== id));
    } catch (err) {
      const formatted = formatSupabaseError(err, 'Xarajatni o‘chirishda xatolik yuz berdi.');
      setError(formatted.message);
      throw formatted;
    }
  };


  // ───────────────────────────────────────────────────────────────────────────
  // ATTENDANCE
  // ───────────────────────────────────────────────────────────────────────────

  const saveAttendance = async (
    newRecords: Omit<AttendanceRecord, 'id'>[]
  ): Promise<void> => {
    ensureSupabaseReady('Davomatni saqlash');

    const timestamp = Date.now();
    const existingByKey = new Map(
      attendanceRecords.map((record) => [`${record.studentId}__${record.date}`, record])
    );

    const formattedRecords: AttendanceRecord[] = newRecords.map((record, index) => {
      const key = `${record.studentId}__${record.date}`;
      const existingRecord = existingByKey.get(key);
      return {
        ...record,
        id: existingRecord?.id ?? `ATT-${timestamp}-${index}`,
      };
    });

    try {
      setError(null);
      await insertAttendanceRecords(formattedRecords);

      setAttendanceRecords((prev) => {
        const updatedKeys = new Set(
          formattedRecords.map((record) => `${record.studentId}__${record.date}`)
        );
        const untouchedRecords = prev.filter(
          (record) => !updatedKeys.has(`${record.studentId}__${record.date}`)
        );
        return [...formattedRecords, ...untouchedRecords];
      });
    } catch (err) {
      const formatted = formatSupabaseError(err, 'Davomatni bazaga saqlashda xatolik yuz berdi.');
      setError(formatted.message);
      throw formatted;
    }
  };


  // ───────────────────────────────────────────────────────────────────────────
  // NOTIFICATION READ
  // ───────────────────────────────────────────────────────────────────────────

  const markNotificationRead = async (id: string): Promise<void> => {
    if (!isSupabaseConfigured) return;

    try {
      await markNotificationReadInDb(id);
      setNotifications((prev) =>
        prev.map((notification) =>
          notification.id === id ? { ...notification, read: true } : notification
        )
      );
    } catch (err) {
      const formatted = formatSupabaseError(err, 'Bildirishnomani yangilashda xatolik yuz berdi.');
      setError(formatted.message);
      throw formatted;
    }
  };


  // ───────────────────────────────────────────────────────────────────────────
  // CLEAR NOTIFICATIONS
  // ───────────────────────────────────────────────────────────────────────────

  const clearAllNotifications = async (): Promise<void> => {
    ensureSupabaseReady('Bildirishnomalarni tozalash');

    try {
      setError(null);
      await clearAllNotificationsInDb();
      setNotifications([]);
    } catch (err) {
      const formatted = formatSupabaseError(err, 'Bildirishnomalarni tozalashda xatolik yuz berdi.');
      setError(formatted.message);
      throw formatted;
    }
  };


  // ───────────────────────────────────────────────────────────────────────────
  // FINANCIAL CALCULATIONS
  // ───────────────────────────────────────────────────────────────────────────

  const financials = useMemo(() => {
    const currentAcademicMonth = getCurrentAcademicMonth();
    const newStudentsThisMonth = students.filter((student) =>
      isCurrentCalendarMonth(student.joinedDate)
    ).length;

    const summary = calculateFinancialSummary(
      students,
      expenses,
      attendanceRecords,
      currentAcademicMonth
    );

    return {
      ...summary,
      newStudentsThisMonth,
      currentAcademicMonth,
    };
  }, [students, expenses, attendanceRecords]);


  // ───────────────────────────────────────────────────────────────────────────
  // PROVIDER VALUE
  // ───────────────────────────────────────────────────────────────────────────

  return (
    <CRMContext.Provider
      value={{
        activePage,
        setActivePage,

        searchQuery,
        setSearchQuery,

        isGlobalSearchOpen,
        setIsGlobalSearchOpen,

        isLoading,
        isInitialized,
        error,
        clearError,
        refreshData,

        settings,
        updateSettings,

        students,
        teachers,
        groups,

        expenses,

        notifications,
        calendarEvents,
        attendanceRecords,

        addStudent,
        addStudentsBulk,
        updateStudent,
        deleteStudent,
        recordPayment,

        addTeacher,
        updateTeacher,
        deleteTeacher,

        addGroup,
        updateGroup,
        deleteGroup,

        addExpense,
        updateExpense,
        deleteExpense,

        saveAttendance,

        markNotificationRead,
        clearAllNotifications,

        selectedStudentId,
        setSelectedStudentId,

        selectedTeacherId,
        setSelectedTeacherId,

        selectedGroupId,
        setSelectedGroupId,

        isAddStudentModalOpen,
        setIsAddStudentModalOpen,

        isImportStudentsModalOpen,
        setIsImportStudentsModalOpen,

        isReceivePaymentModalOpen,
        setIsReceivePaymentModalOpen,

        paymentModalDefaultStudentId,
        setPaymentModalDefaultStudentId,

        paymentModalDefaultMonth,
        setPaymentModalDefaultMonth,

        isAddTeacherModalOpen,
        setIsAddTeacherModalOpen,

        isAddGroupModalOpen,
        setIsAddGroupModalOpen,

        isAddExpenseModalOpen,
        setIsAddExpenseModalOpen,

        financials,

        branches,
        admins,
        selectedBranchFilter,
        setSelectedBranchFilter,
        addBranch,
        updateBranch,
        deleteBranch,
        addAdmin,
        updateAdmin,
        deleteAdmin,
      }}
    >
      {children}
    </CRMContext.Provider>
  );
};


// ─────────────────────────────────────────────────────────────────────────────
// HOOK
// ─────────────────────────────────────────────────────────────────────────────

export const useCRM = () => {

  const context =
    useContext(
      CRMContext
    );


  if (!context) {
    throw new Error(
      'useCRM must be used within a CRMProvider'
    );
  }


  return context;
};