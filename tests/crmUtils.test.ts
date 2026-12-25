import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateFinancialSummary,
  calculateReportByTimeframe,
  calculateTeacherWeeklyHours,
  checkGroupCapacity,
  cleanUzbekPhone,
  detectScheduleConflicts,
  formatSupabaseError,
  formatUzs,
  getTeacherStats,
  isValidUzbekPhone,
  parseScheduleDays,
  parseTimeRangeMinutes,
} from '../src/lib/crmUtils.ts';
import type { AttendanceRecord, Expense, Group, Student, Teacher } from '../src/types/crm.ts';

test('formatUzs formats currency in Uzbek soum cleanly', () => {
  assert.match(formatUzs(250000), /^250[\s\u00a0]000 so‘m$/);
  assert.equal(formatUzs(Number.NaN), '0 so‘m');
});

test('cleanUzbekPhone and isValidUzbekPhone normalize local and full numbers', () => {
  assert.equal(cleanUzbekPhone('901234567'), '+998901234567');
  assert.equal(cleanUzbekPhone('090 123 45 67'), '+998901234567');
  assert.equal(cleanUzbekPhone('+998 (91) 234-56-78'), '+998912345678');
  assert.equal(isValidUzbekPhone('901234567'), true);
  assert.equal(isValidUzbekPhone('12345'), false);
});

test('parseScheduleDays and parseTimeRangeMinutes handle Uzbek and English formats', () => {
  assert.deepEqual(parseScheduleDays('Du / Chor / Jum'), ['mon', 'wed', 'fri']);
  assert.deepEqual(parseScheduleDays('Se / Pay / Shan'), ['tue', 'thu', 'sat']);
  assert.deepEqual(parseScheduleDays('Har kuni'), ['mon', 'tue', 'wed', 'thu', 'fri', 'sat']);
  assert.deepEqual(parseTimeRangeMinutes('14:00 - 15:30'), { start: 840, end: 930 });
  assert.equal(parseTimeRangeMinutes('18:00 - 17:00'), null);
});

test('detectScheduleConflicts flags both room and teacher overlaps accurately', () => {
  const baseGroups: Group[] = [
    {
      id: 'GRP-1',
      name: 'IELTS A',
      subject: 'Ingliz tili',
      level: 'B2',
      teacherId: 'TCH-1',
      teacherName: 'Hasanboy Karimov',
      scheduleDays: 'Du / Chor / Jum',
      scheduleTime: '14:00 - 15:30',
      room: '101-xona',
      monthlyFee: 350000,
      maxCapacity: 15,
      currentStudentsCount: 10,
      status: 'Active',
    },
    {
      id: 'GRP-2',
      name: 'General English',
      subject: 'Ingliz tili',
      level: 'B1',
      teacherId: 'TCH-1',
      teacherName: 'Hasanboy Karimov',
      scheduleDays: 'Du / Chor / Jum',
      scheduleTime: '15:00 - 16:30',
      room: '102-xona',
      monthlyFee: 300000,
      maxCapacity: 15,
      currentStudentsCount: 8,
      status: 'Active',
    },
    {
      id: 'GRP-3',
      name: 'Matematika Pro',
      subject: 'Matematika',
      level: 'Oliy',
      teacherId: 'TCH-2',
      teacherName: 'Hadicha Saidova',
      scheduleDays: 'Du / Chor / Jum',
      scheduleTime: '14:30 - 16:00',
      room: '101-xona',
      monthlyFee: 320000,
      maxCapacity: 16,
      currentStudentsCount: 12,
      status: 'Enrolling',
    },
    {
      id: 'GRP-4',
      name: 'Arxiv guruh',
      subject: 'Matematika',
      level: 'A1',
      teacherId: 'TCH-1',
      teacherName: 'Hasanboy Karimov',
      scheduleDays: 'Du / Chor / Jum',
      scheduleTime: '14:00 - 15:30',
      room: '101-xona',
      monthlyFee: 200000,
      maxCapacity: 12,
      currentStudentsCount: 0,
      status: 'Completed',
    },
  ];

  const conflicts = detectScheduleConflicts(baseGroups);
  assert.equal(conflicts.some((c) => c.type === 'teacher' && c.day === 'mon'), true);
  assert.equal(conflicts.some((c) => c.type === 'room' && c.day === 'wed'), true);
  assert.equal(conflicts.some((c) => c.groupA.id === 'GRP-4' || c.groupB.id === 'GRP-4'), false);
});

test('calculateTeacherWeeklyHours sums assigned active group hours', () => {
  const groups: Group[] = [
    {
      id: 'G1',
      name: '5-A',
      subject: 'Matematika',
      level: 'A1',
      teacherId: 'T1',
      teacherName: 'Ali',
      scheduleDays: 'Du / Chor / Jum',
      scheduleTime: '09:00 - 11:00',
      room: '101',
      monthlyFee: 250000,
      maxCapacity: 15,
      currentStudentsCount: 5,
      status: 'Active',
    },
    {
      id: 'G2',
      name: '5-B',
      subject: 'Matematika',
      level: 'A2',
      teacherId: 'T1',
      teacherName: 'Ali',
      scheduleDays: 'Se / Pay',
      scheduleTime: '14:00 - 15:30',
      room: '101',
      monthlyFee: 250000,
      maxCapacity: 15,
      currentStudentsCount: 5,
      status: 'Active',
    },
  ];
  assert.equal(calculateTeacherWeeklyHours(groups, 'T1'), 9);
});

test('checkGroupCapacity enforces capacity limits cleanly', () => {
  const group: Group = {
    id: 'G1',
    name: 'Test Group',
    subject: 'Math',
    level: 'B1',
    teacherId: 'T1',
    teacherName: 'Teacher',
    scheduleDays: 'Du / Chor / Jum',
    scheduleTime: '10:00 - 11:30',
    room: '1',
    monthlyFee: 250000,
    maxCapacity: 2,
    currentStudentsCount: 2,
    status: 'Active',
  };

  const students: Partial<Student>[] = [
    { id: 'S1', groupId: 'G1', status: 'Active' },
    { id: 'S2', groupId: 'G1', status: 'Trial' },
    { id: 'S3', groupId: 'G1', status: 'Graduated' },
  ];

  const full = checkGroupCapacity(group, students as Student[], 1);
  assert.equal(full.ok, false);
  assert.equal(full.enrolled, 2);

  const editExisting = checkGroupCapacity(group, students as Student[], 1, 'S1');
  assert.equal(editExisting.ok, true);
});

test('calculateFinancialSummary and getTeacherStats compute accurate metrics', () => {
  const students: Student[] = [
    {
      id: 'S1',
      fullName: 'Student One',
      avatar: '',
      birthDate: '2010-01-01',
      gender: 'Male',
      phone: '+998901112233',
      email: '',
      parentName: 'Parent',
      parentPhone: '+998901112234',
      groupId: 'G1',
      groupName: 'G1',
      teacherId: 'T1',
      teacherName: 'Teacher',
      monthlyFee: 400000,
      status: 'Active',
      joinedDate: '2026-09-01',
      payments: {
        September: { status: 'Paid', amountPaid: 400000, discount: 0 },
      },
    },
    {
      id: 'S2',
      fullName: 'Student Two',
      avatar: '',
      birthDate: '2010-02-02',
      gender: 'Female',
      phone: '+998901112235',
      email: '',
      parentName: 'Parent 2',
      parentPhone: '+998901112236',
      groupId: 'G1',
      groupName: 'G1',
      teacherId: 'T1',
      teacherName: 'Teacher',
      monthlyFee: 400000,
      status: 'Trial',
      joinedDate: '2026-09-02',
      payments: {
        September: { status: 'Unpaid', amountPaid: 0, discount: 0 },
      },
    },
  ];

  const expenses: Expense[] = [
    {
      id: 'E1',
      title: 'Ijara',
      category: 'Rent',
      amount: 150000,
      date: '2026-09-05',
      paymentMethod: 'Cash',
      requestedBy: 'Admin',
    },
  ];

  const attendance: AttendanceRecord[] = [
    { id: 'A1', date: '2026-09-05', groupId: 'G1', studentId: 'S1', studentName: 'S1', status: 'Present' },
    { id: 'A2', date: '2026-09-05', groupId: 'G1', studentId: 'S2', studentName: 'S2', status: 'Absent' },
  ];

  const fin = calculateFinancialSummary(students, expenses, attendance, 'September');
  assert.equal(fin.monthlyExpectedIncome, 800000);
  assert.equal(fin.paidIncome, 400000);
  assert.equal(fin.unpaidIncome, 400000);
  assert.equal(fin.expensesTotal, 150000);
  assert.equal(fin.netProfit, 250000);
  assert.equal(fin.overallAttendancePercentage, 50);

  const teacher: Teacher = {
    id: 'T1',
    fullName: 'Teacher',
    avatar: '',
    phone: '',
    email: '',
    subjects: ['Math'],
    baseSalary: 3000000,
    bonusPerStudent: 50000,
    groupsCount: 1,
    studentsCount: 2,
    joinedDate: '2025-01-01',
    rating: 5,
    schedule: '',
    status: 'Active',
  };
  const tStats = getTeacherStats(
    teacher,
    [
      {
        id: 'G1',
        name: 'G1',
        subject: 'Math',
        level: 'A1',
        teacherId: 'T1',
        teacherName: 'Teacher',
        scheduleDays: 'Du / Chor / Jum',
        scheduleTime: '14:00 - 16:00',
        room: '101',
        monthlyFee: 400000,
        maxCapacity: 15,
        currentStudentsCount: 2,
        status: 'Active',
      },
    ],
    students,
    attendance
  );
  assert.equal(tStats.groupsCount, 1);
  assert.equal(tStats.studentsCount, 2);
  assert.equal(tStats.weeklyHours, 6);
  assert.equal(tStats.attendanceRate, 50);
});

test('formatSupabaseError translates Postgres/RLS errors clearly', () => {
  assert.match(formatSupabaseError(new Error('42501 row-level security'), 'fallback').message, /RLS/i);
  assert.match(formatSupabaseError(new Error('23503 foreign key students'), 'fallback').message, /o‘quvchilar/);
  assert.match(formatSupabaseError(new Error('23505 duplicate key'), 'fallback').message, /allaqachon/);
});

test('calculateReportByTimeframe filters payments, expenses, and attendance accurately', () => {
  const refDate = new Date('2026-09-15T12:00:00Z');
  const students: Student[] = [
    {
      id: 'S1',
      fullName: 'Alisher',
      avatar: '',
      birthDate: '2010-01-01',
      gender: 'Male',
      phone: '+998901112233',
      email: '',
      parentName: 'Parent',
      parentPhone: '+998901112234',
      groupId: 'G1',
      groupName: 'G1',
      teacherId: 'T1',
      teacherName: 'T1',
      monthlyFee: 300000,
      status: 'Active',
      joinedDate: '2026-08-10',
      payments: {
        August: { status: 'Paid', amountPaid: 300000, discount: 0, paymentDate: '2026-08-20' },
        September: { status: 'Paid', amountPaid: 300000, discount: 0, paymentDate: '2026-09-15' },
      },
    },
    {
      id: 'S2',
      fullName: 'Madina',
      avatar: '',
      birthDate: '2010-03-03',
      gender: 'Female',
      phone: '+998901112299',
      email: '',
      parentName: 'Parent 2',
      parentPhone: '+998901112298',
      groupId: 'G1',
      groupName: 'G1',
      teacherId: 'T1',
      teacherName: 'T1',
      monthlyFee: 350000,
      status: 'Active',
      joinedDate: '2026-09-01',
      payments: {
        September: { status: 'Unpaid', amountPaid: 0, discount: 0 },
      },
    },
  ];

  const expenses: Expense[] = [
    { id: 'E1', title: 'Today', category: 'Office', amount: 50000, date: '2026-09-15', paymentMethod: 'Cash', requestedBy: 'Admin' },
    { id: 'E2', title: 'Old Aug', category: 'Rent', amount: 200000, date: '2026-08-15', paymentMethod: 'Card', requestedBy: 'Admin' },
  ];

  const attendance: AttendanceRecord[] = [
    { id: 'A1', date: '2026-09-15', groupId: 'G1', studentId: 'S1', studentName: 'Alisher', status: 'Present' },
    { id: 'A2', date: '2026-09-10', groupId: 'G1', studentId: 'S2', studentName: 'Madina', status: 'Absent' },
  ];

  const daily = calculateReportByTimeframe(students, expenses, attendance, 'Daily', 'September', refDate);
  assert.equal(daily.paidIncome, 300000);
  assert.equal(daily.expensesTotal, 50000);
  assert.equal(daily.netProfit, 250000);
  assert.equal(daily.attendanceCount, 1);
  assert.equal(daily.attendanceRate, 100);
  assert.equal(daily.unpaidCount, 1);

  const yearly = calculateReportByTimeframe(students, expenses, attendance, 'Yearly', 'September', refDate);
  assert.equal(yearly.paidIncome, 600000);
  assert.equal(yearly.expensesTotal, 250000);
  assert.equal(yearly.netProfit, 350000);
  assert.equal(yearly.attendanceCount, 2);
  assert.equal(yearly.attendanceRate, 50);
});
