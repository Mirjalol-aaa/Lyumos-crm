import type {
  AttendanceRecord,
  Expense,
  Group,
  Student,
  Teacher,
} from '../types/crm';

export type DayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export const DAY_LABELS_UZ: Record<DayKey, string> = {
  mon: 'Dushanba',
  tue: 'Seshanba',
  wed: 'Chorshanba',
  thu: 'Payshanba',
  fri: 'Juma',
  sat: 'Shanba',
  sun: 'Yakshanba',
};

export interface ScheduleConflict {
  type: 'teacher' | 'room';
  resourceName: string;
  day: DayKey;
  groupA: Group;
  groupB: Group;
  timeOverlap: string;
}

export function formatUzs(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${new Intl.NumberFormat('uz-UZ').format(safe)} so‘m`;
}

export function cleanUzbekPhone(phone: string): string {
  const digits = (phone || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.length === 9) return `+998${digits}`;
  if (digits.length === 10 && digits.startsWith('0')) return `+998${digits.slice(1)}`;
  if (digits.length === 12 && digits.startsWith('998')) return `+${digits}`;
  return phone.trim();
}

export function isValidUzbekPhone(phone: string): boolean {
  const normalized = cleanUzbekPhone(phone).replace(/[^\d]/g, '');
  return normalized.length === 12 && normalized.startsWith('998');
}

export function normalizeDayToken(rawToken: string): DayKey | null {
  const t = rawToken.trim().toLowerCase().replace(/['‘’`ʻ.]/g, '');
  if (!t) return null;

  if (t.startsWith('du') || t.startsWith('mon') || t === 'пн') return 'mon';
  if (t.startsWith('se') || t.startsWith('tue') || t === 'вт') return 'tue';
  if (t.startsWith('ch') || t.startsWith('wed') || t === 'ср') return 'wed';
  if (t.startsWith('pa') || t.startsWith('thu') || t === 'чт') return 'thu';
  if (t.startsWith('ju') || t.startsWith('fri') || t === 'пт') return 'fri';
  if (t.startsWith('sh') || t.startsWith('sat') || t === 'сб') return 'sat';
  if (t.startsWith('ya') || t.startsWith('sun') || t === 'вс') return 'sun';

  return null;
}

export function parseScheduleDays(scheduleDays: string): DayKey[] {
  const raw = (scheduleDays || '').trim().toLowerCase();
  if (!raw) return [];

  if (raw.includes('har kuni') || raw.includes('daily') || raw.includes('du - shan') || raw.includes('du-shan')) {
    return ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  }
  if (raw.includes('toq') || raw.includes('odd')) {
    return ['mon', 'wed', 'fri'];
  }
  if (raw.includes('juft') || raw.includes('even')) {
    return ['tue', 'thu', 'sat'];
  }

  const parts = raw.split(/[/,;|\s]+/).filter(Boolean);
  const found: DayKey[] = [];
  for (const part of parts) {
    const day = normalizeDayToken(part);
    if (day && !found.includes(day)) {
      found.push(day);
    }
  }
  return found;
}

export function parseTimeRangeMinutes(scheduleTime: string): { start: number; end: number } | null {
  const matches = (scheduleTime || '').match(/(\d{1,2}):(\d{2})/g);
  if (!matches || matches.length < 2) {
    if (matches && matches.length === 1) {
      const [h, m] = matches[0].split(':').map(Number);
      if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
        const start = h * 60 + m;
        return { start, end: start + 90 };
      }
    }
    return null;
  }

  const [sh, sm] = matches[0].split(':').map(Number);
  const [eh, em] = matches[1].split(':').map(Number);
  if (
    sh < 0 || sh > 23 || sm < 0 || sm > 59 ||
    eh < 0 || eh > 23 || em < 0 || em > 59
  ) {
    return null;
  }

  const start = sh * 60 + sm;
  const end = eh * 60 + em;
  if (end <= start) return null;

  return { start, end };
}

export function detectScheduleConflicts(groups: Group[]): ScheduleConflict[] {
  const activeGroups = groups.filter((g) => g.status !== 'Completed');
  const conflicts: ScheduleConflict[] = [];

  for (let i = 0; i < activeGroups.length; i++) {
    for (let j = i + 1; j < activeGroups.length; j++) {
      const a = activeGroups[i];
      const b = activeGroups[j];

      const aDays = parseScheduleDays(a.scheduleDays);
      const bDays = parseScheduleDays(b.scheduleDays);
      const sharedDays = aDays.filter((d) => bDays.includes(d));
      if (sharedDays.length === 0) continue;

      const aTime = parseTimeRangeMinutes(a.scheduleTime);
      const bTime = parseTimeRangeMinutes(b.scheduleTime);
      if (!aTime || !bTime) continue;

      const overlaps = aTime.start < bTime.end && bTime.start < aTime.end;
      if (!overlaps) continue;

      const overlapStart = Math.max(aTime.start, bTime.start);
      const overlapEnd = Math.min(aTime.end, bTime.end);
      const fmt = (mins: number) =>
        `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
      const timeOverlap = `${fmt(overlapStart)} - ${fmt(overlapEnd)}`;

      const sameTeacher =
        Boolean(a.teacherId && b.teacherId && a.teacherId === b.teacherId) ||
        Boolean(
          a.teacherName &&
            b.teacherName &&
            a.teacherName.trim().toLowerCase() === b.teacherName.trim().toLowerCase()
        );

      if (sameTeacher) {
        for (const day of sharedDays) {
          conflicts.push({
            type: 'teacher',
            resourceName: a.teacherName || b.teacherName,
            day,
            groupA: a,
            groupB: b,
            timeOverlap,
          });
        }
      }

      const roomA = (a.room || '').trim().toLowerCase();
      const roomB = (b.room || '').trim().toLowerCase();
      if (roomA && roomB && roomA === roomB) {
        for (const day of sharedDays) {
          conflicts.push({
            type: 'room',
            resourceName: a.room,
            day,
            groupA: a,
            groupB: b,
            timeOverlap,
          });
        }
      }
    }
  }

  return conflicts;
}

export function calculateTeacherWeeklyHours(groups: Group[], teacherId: string, teacherName?: string): number {
  const assigned = groups.filter(
    (g) =>
      g.status !== 'Completed' &&
      (g.teacherId === teacherId ||
        (teacherName &&
          g.teacherName.trim().toLowerCase() === teacherName.trim().toLowerCase()))
  );

  let totalMinutes = 0;
  for (const g of assigned) {
    const days = parseScheduleDays(g.scheduleDays);
    const range = parseTimeRangeMinutes(g.scheduleTime);
    const sessionMins = range ? range.end - range.start : 90;
    const dayCount = days.length > 0 ? days.length : 3;
    totalMinutes += sessionMins * dayCount;
  }

  return Math.round((totalMinutes / 60) * 10) / 10;
}

export function checkGroupCapacity(
  group: Group | undefined,
  students: Student[],
  additionalCount = 1,
  excludeStudentId?: string
): { ok: boolean; enrolled: number; maxCapacity: number; remaining: number; message?: string } {
  if (!group) {
    return {
      ok: false,
      enrolled: 0,
      maxCapacity: 0,
      remaining: 0,
      message: 'Tanlangan guruh topilmadi.',
    };
  }

  const enrolled = students.filter(
    (s) =>
      s.id !== excludeStudentId &&
      s.groupId === group.id &&
      (s.status === 'Active' || s.status === 'Trial')
  ).length;

  const maxCapacity = Math.max(0, group.maxCapacity || 0);
  const remaining = Math.max(0, maxCapacity - enrolled);

  if (maxCapacity > 0 && enrolled + additionalCount > maxCapacity) {
    return {
      ok: false,
      enrolled,
      maxCapacity,
      remaining,
      message: `«${group.name}» guruhi sig‘imi to‘lgan (${enrolled}/${maxCapacity} o‘quvchi).`,
    };
  }

  return { ok: true, enrolled, maxCapacity, remaining };
}

export function formatSupabaseError(err: unknown, fallback: string): Error {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  const lower = raw.toLowerCase();

  if (lower.includes('23503') || lower.includes('foreign key')) {
    if (lower.includes('students')) {
      return new Error('Bog‘langan o‘quvchilar mavjudligi sababli amalni bajarib bo‘lmadi.');
    }
    if (lower.includes('attendance')) {
      return new Error('Bog‘langan davomat yozuvlari mavjudligi sababli o‘chirib bo‘lmadi.');
    }
    if (lower.includes('payments')) {
      return new Error('Bog‘langan to‘lov yozuvlari mavjudligi sababli o‘chirib bo‘lmadi.');
    }
    return new Error('Ushbu yozuv boshqa ma’lumotlarga bog‘langanligi sababli o‘chirib bo‘lmadi.');
  }

  if (
    lower.includes('42501') ||
    lower.includes('row-level security') ||
    lower.includes('permission denied')
  ) {
    return new Error('Ma’lumotlar bazasida ruxsat yetarli emas (RLS). Tizimga kirish huquqini tekshiring.');
  }

  if (lower.includes('22p02') || lower.includes('invalid input syntax for type uuid')) {
    return new Error('Bog‘langan ma’lumot identifikatori bazada topilmadi.');
  }

  if (lower.includes('23505') || lower.includes('duplicate key')) {
    return new Error('Bunday noyob kod yoki yozuv bazada allaqachon mavjud.');
  }

  if (lower.includes('failed to fetch') || lower.includes('network')) {
    return new Error('Tarmoq xatosi: Supabase serveriga ulanib bo‘lmadi.');
  }

  return new Error(raw || fallback);
}

export function calculateFinancialSummary(
  students: Student[],
  expenses: Expense[],
  attendanceRecords: AttendanceRecord[],
  currentAcademicMonth: string
) {
  const totalStudents = students.length;
  const activeStudents = students.filter((s) => s.status === 'Active').length;

  let monthlyExpectedIncome = 0;
  let paidIncome = 0;
  let unpaidIncome = 0;
  let unpaidCount = 0;

  for (const student of students) {
    if (student.status !== 'Active' && student.status !== 'Trial') continue;

    const fee = Math.max(0, Number(student.monthlyFee) || 0);
    monthlyExpectedIncome += fee;

    const paymentInfo = student.payments?.[currentAcademicMonth];
    if (paymentInfo) {
      if (paymentInfo.status === 'Paid' || paymentInfo.status === 'Discount') {
        paidIncome += Math.max(0, Number(paymentInfo.amountPaid) || 0);
      } else if (paymentInfo.status === 'Unpaid' || paymentInfo.status === 'Overdue') {
        unpaidIncome += fee;
        unpaidCount += 1;
      }
    } else if (fee > 0) {
      unpaidIncome += fee;
      unpaidCount += 1;
    }
  }

  const expensesTotal = expenses.reduce(
    (sum, e) => sum + (Number(e.amount) || 0),
    0
  );
  const netProfit = paidIncome - expensesTotal;

  let overallAttendancePercentage = 0;
  if (attendanceRecords.length > 0) {
    const present = attendanceRecords.filter(
      (r) => r.status === 'Present' || r.status === 'Late'
    ).length;
    overallAttendancePercentage =
      Math.round((present / attendanceRecords.length) * 1000) / 10;
  }

  return {
    totalStudents,
    activeStudents,
    monthlyExpectedIncome,
    paidIncome,
    unpaidIncome,
    expensesTotal,
    netProfit,
    overallAttendancePercentage,
    unpaidCount,
  };
}

export function getTeacherStats(
  teacher: Teacher,
  groups: Group[],
  students: Student[],
  attendanceRecords: AttendanceRecord[]
) {
  const assignedGroups = groups.filter(
    (g) =>
      g.teacherId === teacher.id ||
      g.teacherName.trim().toLowerCase() === teacher.fullName.trim().toLowerCase()
  );
  const groupIds = new Set(assignedGroups.map((g) => g.id));
  const assignedStudents = students.filter(
    (s) =>
      (s.status === 'Active' || s.status === 'Trial') &&
      (groupIds.has(s.groupId) || s.teacherId === teacher.id)
  );
  const relatedAttendance = attendanceRecords.filter((r) => groupIds.has(r.groupId));
  const presentCount = relatedAttendance.filter(
    (r) => r.status === 'Present' || r.status === 'Late'
  ).length;
  const attendanceRate =
    relatedAttendance.length > 0
      ? Math.round((presentCount / relatedAttendance.length) * 100)
      : 0;

  return {
    groupsCount: assignedGroups.length,
    studentsCount: assignedStudents.length,
    weeklyHours: calculateTeacherWeeklyHours(groups, teacher.id, teacher.fullName),
    attendanceRate,
    hasAttendanceData: relatedAttendance.length > 0,
    assignedGroups,
    assignedStudents,
  };
}

export type ReportTimeframe = 'Daily' | 'Weekly' | 'Monthly' | 'Yearly';

export interface TimeframeReportSummary {
  timeframe: ReportTimeframe;
  fromDate: string;
  toDate: string;
  paidIncome: number;
  paymentTransactionsCount: number;
  unpaidIncome: number;
  unpaidCount: number;
  expensesTotal: number;
  expensesCount: number;
  netProfit: number;
  attendanceCount: number;
  attendanceRate: number;
  filteredExpenses: Expense[];
}

export function calculateReportByTimeframe(
  students: Student[],
  expenses: Expense[],
  attendanceRecords: AttendanceRecord[],
  timeframe: ReportTimeframe,
  currentAcademicMonth: string,
  referenceDate = new Date()
): TimeframeReportSummary {
  const end = new Date(referenceDate);
  end.setHours(23, 59, 59, 999);

  const start = new Date(referenceDate);
  start.setHours(0, 0, 0, 0);

  if (timeframe === 'Weekly') {
    start.setDate(start.getDate() - 6);
  } else if (timeframe === 'Monthly') {
    start.setDate(1);
  } else if (timeframe === 'Yearly') {
    start.setMonth(0, 1);
  }

  const toIsoDay = (d: Date) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  };

  const fromDate = toIsoDay(start);
  const toDate = toIsoDay(end);

  let paidIncome = 0;
  let paymentTransactionsCount = 0;
  let unpaidIncome = 0;
  let unpaidCount = 0;

  for (const student of students) {
    const active = student.status === 'Active' || student.status === 'Trial';
    const currentMonthPayment = student.payments?.[currentAcademicMonth];

    if (active) {
      if (
        !currentMonthPayment ||
        currentMonthPayment.status === 'Unpaid' ||
        currentMonthPayment.status === 'Overdue'
      ) {
        unpaidIncome += Math.max(0, Number(student.monthlyFee) || 0);
        unpaidCount += 1;
      }
    }

    for (const [monthKey, p] of Object.entries(student.payments || {})) {
      if (!p || (p.status !== 'Paid' && p.status !== 'Discount')) continue;

      if (p.paymentDate) {
        const payDay = p.paymentDate.slice(0, 10);
        if (payDay >= fromDate && payDay <= toDate) {
          paidIncome += Math.max(0, Number(p.amountPaid) || 0);
          paymentTransactionsCount += 1;
        }
      } else if (timeframe === 'Monthly' && monthKey === currentAcademicMonth) {
        paidIncome += Math.max(0, Number(p.amountPaid) || 0);
        paymentTransactionsCount += 1;
      }
    }
  }

  const filteredExpenses = expenses.filter((e) => {
    const d = (e.date || '').slice(0, 10);
    return Boolean(d) && d >= fromDate && d <= toDate;
  });

  const expensesTotal = filteredExpenses.reduce(
    (sum, e) => sum + (Number(e.amount) || 0),
    0
  );

  const filteredAttendance = attendanceRecords.filter((r) => {
    const d = (r.date || '').slice(0, 10);
    return Boolean(d) && d >= fromDate && d <= toDate;
  });

  const attended = filteredAttendance.filter(
    (r) => r.status === 'Present' || r.status === 'Late'
  ).length;
  const attendanceRate =
    filteredAttendance.length > 0
      ? Math.round((attended / filteredAttendance.length) * 1000) / 10
      : 0;

  return {
    timeframe,
    fromDate,
    toDate,
    paidIncome,
    paymentTransactionsCount,
    unpaidIncome,
    unpaidCount,
    expensesTotal,
    expensesCount: filteredExpenses.length,
    netProfit: paidIncome - expensesTotal,
    attendanceCount: filteredAttendance.length,
    attendanceRate,
    filteredExpenses,
  };
}

