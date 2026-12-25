import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  Clock,
  CreditCard,
  GraduationCap,
  Users,
} from 'lucide-react';
import { Badge } from '../../components/ui/Badge';
import { useCRM } from '../../context/CRMContext';
import { useLMS } from '../../context/LMSContext';
import { formatUzs } from '../../lib/crmUtils';
import { ACADEMIC_MONTHS } from '../../constants/academic';

export const ParentDashboardPage: React.FC = () => {
  const { students, groups, attendanceRecords, financials } = useCRM();
  const { currentUser, homeworkTasks, submissions } = useLMS();

  const linkedIds = useMemo(() => {
    const ids = new Set<string>();
    if (currentUser?.studentId) ids.add(currentUser.studentId);
    currentUser?.studentIds?.forEach((id) => ids.add(id));
    return ids;
  }, [currentUser]);

  const linkedChildren = useMemo(
    () => students.filter((s) => linkedIds.has(s.id)),
    [students, linkedIds]
  );

  const [selectedChildId, setSelectedChildId] = useState<string>('');
  const activeChild =
    linkedChildren.find((c) => c.id === selectedChildId) || linkedChildren[0] || null;

  const childGroup = useMemo(
    () => groups.find((g) => g.id === activeChild?.groupId) || null,
    [groups, activeChild]
  );

  const childAttendance = useMemo(
    () =>
      activeChild
        ? attendanceRecords
            .filter((r) => r.studentId === activeChild.id)
            .sort((a, b) => b.date.localeCompare(a.date))
        : [],
    [attendanceRecords, activeChild]
  );

  const attendancePct = useMemo(() => {
    if (childAttendance.length === 0) return null;
    const present = childAttendance.filter(
      (r) => r.status === 'Present' || r.status === 'Late'
    ).length;
    return Math.round((present / childAttendance.length) * 100);
  }, [childAttendance]);

  const childSubmissions = useMemo(() => {
    if (!activeChild) return [];
    const taskMap = new Map(homeworkTasks.map((t) => [t.id, t]));
    return submissions
      .filter((s) => s.studentId === activeChild.id)
      .map((s) => ({
        ...s,
        taskTitle: s.taskTitle || taskMap.get(s.taskId)?.title || 'Uyga vazifa',
        maxScore: s.maxScore || taskMap.get(s.taskId)?.maxScore || 100,
      }));
  }, [activeChild, submissions, homeworkTasks]);

  const paymentSummary = useMemo(() => {
    if (!activeChild) return { paid: 0, due: 0, rows: [] as { month: string; status: string; amount: number }[] };
    let paid = 0;
    let due = 0;
    const rows = ACADEMIC_MONTHS.map((month) => {
      const p = activeChild.payments?.[month];
      const status = p?.status || 'Unpaid';
      const amount =
        status === 'Paid' || status === 'Discount'
          ? Number(p?.amountPaid || activeChild.monthlyFee || 0)
          : Number(activeChild.monthlyFee || 0);
      if (status === 'Paid' || status === 'Discount') paid += amount;
      else if (status === 'Unpaid' || status === 'Overdue') due += amount;
      return { month, status, amount };
    });
    return { paid, due, rows };
  }, [activeChild]);

  if (!activeChild) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-10">
        <div className="bg-white border border-[#E7E1D8] rounded-2xl p-8 text-center space-y-3">
          <AlertCircle className="w-9 h-9 text-[#C89B3C] mx-auto" />
          <h2 className="text-lg font-bold text-[#1F2937]">
            Farzand profili biriktirilmagan
          </h2>
          <p className="text-sm text-[#667085] max-w-md mx-auto">
            Ota-ona hisobingizga o‘quvchi profili (`profiles.student_id` yoki `profiles.student_ids`) hali bog‘lanmagan. Markaz administratoriga murojaat qiling.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 text-[#1F2937]">
      {/* Header & Child Switcher (only for parent's own linked children) */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white border border-[#E7E1D8] rounded-2xl p-5">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-[#6F1028] text-white font-bold flex items-center justify-center shrink-0">
            <Users className="w-6 h-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#8A641C]">
              Ota-ona kabineti
            </p>
            <h1 className="text-xl font-bold text-[#1F2937]">
              {activeChild.fullName} — o‘qish holati
            </h1>
            <p className="text-xs text-[#667085]">
              {childGroup?.name || activeChild.groupName} · Ustoz: {activeChild.teacherName}
            </p>
          </div>
        </div>

        {linkedChildren.length > 1 && (
          <select
            aria-label="Farzandni tanlash"
            value={activeChild.id}
            onChange={(e) => setSelectedChildId(e.target.value)}
            className="h-10 px-3 rounded-xl border border-[#E7E1D8] bg-white text-xs font-semibold text-[#1F2937]"
          >
            {linkedChildren.map((child) => (
              <option key={child.id} value={child.id}>
                {child.fullName} ({child.groupName})
              </option>
            ))}
          </select>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E7E1D8] rounded-2xl p-5">
          <div className="flex items-center justify-between text-[#6F1028]">
            <span className="text-xs font-semibold text-[#667085]">Davomat</span>
            <CalendarCheck className="w-4 h-4" />
          </div>
          <p className="text-2xl font-bold text-[#1F2937] mt-2">
            {attendancePct !== null ? `${attendancePct}%` : '—'}
          </p>
          <p className="text-xs text-[#667085] mt-1">
            {childAttendance.length} ta dars yozuvi
          </p>
        </div>

        <div className="bg-white border border-[#E7E1D8] rounded-2xl p-5">
          <div className="flex items-center justify-between text-[#8A641C]">
            <span className="text-xs font-semibold text-[#667085]">Topshirilgan vazifalar</span>
            <Award className="w-4 h-4" />
          </div>
          <p className="text-2xl font-bold text-[#1F2937] mt-2">{childSubmissions.length}</p>
          <p className="text-xs text-[#667085] mt-1">
            Baholangan: {childSubmissions.filter((s) => s.status === 'graded').length} ta
          </p>
        </div>

        <div className="bg-white border border-[#E7E1D8] rounded-2xl p-5">
          <div className="flex items-center justify-between text-[#16A36A]">
            <span className="text-xs font-semibold text-[#667085]">To‘langan summa</span>
            <CheckCircle2 className="w-4 h-4" />
          </div>
          <p className="text-2xl font-bold text-[#16A36A] mt-2">
            {formatUzs(paymentSummary.paid)}
          </p>
          <p className="text-xs text-[#667085] mt-1">Joriy o‘quv yili bo‘yicha</p>
        </div>

        <div className="bg-white border border-[#E7E1D8] rounded-2xl p-5">
          <div className="flex items-center justify-between text-[#C0392B]">
            <span className="text-xs font-semibold text-[#667085]">Qarzdorlik ({financials.currentAcademicMonth})</span>
            <CreditCard className="w-4 h-4" />
          </div>
          <p className="text-2xl font-bold text-[#C0392B] mt-2">
            {formatUzs(paymentSummary.due)}
          </p>
          <p className="text-xs text-[#667085] mt-1">
            Oylik tarif: {formatUzs(activeChild.monthlyFee)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Schedule & Recent Attendance */}
        <div className="lg:col-span-2 space-y-5">
          <div className="bg-white border border-[#E7E1D8] rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#1F2937] flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#6F1028]" />
              Dars jadvali va guruh ma’lumotlari
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 rounded-xl bg-[#F8F6F2] border border-[#E7E1D8]">
                <p className="text-[#667085] flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-[#C89B3C]" /> Jadval
                </p>
                <p className="font-bold text-[#1F2937] mt-1">
                  {childGroup?.scheduleDays || 'Belgilanmagan'} · {childGroup?.scheduleTime || '—'}
                </p>
                <p className="text-[#667085] mt-0.5">Xona: {childGroup?.room || '—'}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-[#F8F6F2] border border-[#E7E1D8]">
                <p className="text-[#667085] flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5 text-[#6F1028]" /> Fan va ustoz
                </p>
                <p className="font-bold text-[#1F2937] mt-1">
                  {childGroup?.subject || '—'} ({childGroup?.level || '—'})
                </p>
                <p className="text-[#667085] mt-0.5">Ustoz: {activeChild.teacherName}</p>
              </div>
            </div>
          </div>

          <div className="bg-white border border-[#E7E1D8] rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F3EEE7] border-b border-[#E7E1D8]">
              <h3 className="text-sm font-bold text-[#1F2937]">So‘nggi davomat tarixi</h3>
            </div>
            <div className="divide-y divide-[#E7E1D8]">
              {childAttendance.length === 0 ? (
                <p className="p-6 text-center text-xs text-[#667085]">
                  Hali davomat yozuvlari kiritilmagan.
                </p>
              ) : (
                childAttendance.slice(0, 10).map((r) => (
                  <div key={r.id} className="px-5 py-3 flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#1F2937]">{r.date}</span>
                    <Badge
                      variant={
                        r.status === 'Present'
                          ? 'success'
                          : r.status === 'Late'
                            ? 'gold'
                            : r.status === 'Excused'
                              ? 'info'
                              : 'danger'
                      }
                      size="sm"
                    >
                      {r.status === 'Present'
                        ? 'Keldi'
                        : r.status === 'Late'
                          ? 'Kechikdi'
                          : r.status === 'Excused'
                            ? 'Sababli'
                            : 'Kelmagan'}
                    </Badge>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Grades & Payments */}
        <div className="space-y-5">
          <div className="bg-white border border-[#E7E1D8] rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F3EEE7] border-b border-[#E7E1D8]">
              <h3 className="text-sm font-bold text-[#1F2937]">Vazifa natijalari</h3>
            </div>
            <div className="p-4 space-y-2.5">
              {childSubmissions.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#667085]">
                  Topshirilgan vazifalar yo‘q.
                </p>
              ) : (
                childSubmissions.slice(0, 5).map((sub) => (
                  <div key={sub.id} className="p-3 rounded-xl bg-[#F8F6F2] border border-[#E7E1D8] text-xs">
                    <div className="flex justify-between gap-2">
                      <span className="font-bold text-[#1F2937]">{sub.taskTitle}</span>
                      <span className="font-bold text-[#6F1028]">
                        {sub.status === 'graded' ? `${sub.score}/${sub.maxScore}` : 'Kutilmoqda'}
                      </span>
                    </div>
                    {sub.teacherFeedback && (
                      <p className="text-[#667085] mt-1 italic">{sub.teacherFeedback}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white border border-[#E7E1D8] rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 bg-[#F3EEE7] border-b border-[#E7E1D8]">
              <h3 className="text-sm font-bold text-[#1F2937]">Oylik to‘lovlar</h3>
            </div>
            <div className="divide-y divide-[#E7E1D8] max-h-72 overflow-y-auto">
              {paymentSummary.rows.map((row) => (
                <div key={row.month} className="px-4 py-2.5 flex items-center justify-between text-xs">
                  <span className="font-medium text-[#1F2937]">{row.month}</span>
                  <Badge
                    variant={
                      row.status === 'Paid' || row.status === 'Discount'
                        ? 'success'
                        : row.status === 'Overdue'
                          ? 'danger'
                          : 'gold'
                    }
                    size="sm"
                  >
                    {row.status === 'Paid' || row.status === 'Discount'
                      ? 'To‘langan'
                      : row.status === 'Overdue'
                        ? 'Qarzdor'
                        : 'Kutilmoqda'}
                  </Badge>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
