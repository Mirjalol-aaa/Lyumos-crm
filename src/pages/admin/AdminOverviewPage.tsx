import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  BookOpen,
  Building2,
  Calendar,
  CalendarCheck,
  ChevronRight,
  CreditCard,
  GraduationCap,
  Layers,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Button } from '../../components/ui/Button';
import { useCRM } from '../../context/CRMContext';
import { detectScheduleConflicts, formatUzs } from '../../lib/crmUtils';
import {
  askLumosAiAssistant,
  buildDeterministicOperationalSummary,
} from '../../services/aiService';

interface AdminOverviewPageProps {
  onNavigateTab: (tabId: string) => void;
}

const CHART_COLORS = ['#6F1028', '#C89B3C', '#4A0B1B', '#DFBC76', '#8A641C', '#9E2A45'];

export const AdminOverviewPage: React.FC<AdminOverviewPageProps> = ({ onNavigateTab }) => {
  const {
    branches,
    admins,
    teachers,
    groups,
    students,
    notifications,
    financials,
    isLoading,
    error,
    refreshData,
    setIsAddTeacherModalOpen,
    setIsAddStudentModalOpen,
    setIsAddGroupModalOpen,
    setIsReceivePaymentModalOpen,
    setSelectedStudentId,
  } = useCRM();

  const [growthRange, setGrowthRange] = useState<'3m' | '6m' | '1y'>('6m');
  const [aiQuestion, setAiQuestion] = useState('');
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [isAiLoading, setIsAiLoading] = useState(false);

  const activeTeachersCount = useMemo(
    () => teachers.filter((t) => t.status === 'Active').length,
    [teachers]
  );

  const activeGroupsCount = useMemo(
    () => groups.filter((g) => g.status !== 'Completed').length,
    [groups]
  );

  const scheduleConflicts = useMemo(() => detectScheduleConflicts(groups), [groups]);

  const aiSnapshot = useMemo(
    () => ({
      totalStudents: financials.totalStudents,
      activeStudents: financials.activeStudents,
      teachersCount: teachers.length,
      groupsCount: groups.length,
      paidIncome: financials.paidIncome,
      unpaidIncome: financials.unpaidIncome,
      unpaidCount: financials.unpaidCount,
      expensesTotal: financials.expensesTotal,
      netProfit: financials.netProfit,
      attendanceRate: financials.overallAttendancePercentage,
      conflictsCount: scheduleConflicts.length,
      academicMonth: financials.currentAcademicMonth,
    }),
    [financials, teachers.length, groups.length, scheduleConflicts.length]
  );

  const deterministicInsights = useMemo(
    () => buildDeterministicOperationalSummary(aiSnapshot, scheduleConflicts),
    [aiSnapshot, scheduleConflicts]
  );

  const handleAskAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiQuestion.trim() || isAiLoading) return;
    setIsAiLoading(true);
    setAiError(null);
    setAiAnswer(null);
    const res = await askLumosAiAssistant(aiQuestion, aiSnapshot);
    if (res.answer) {
      setAiAnswer(res.answer);
    } else {
      setAiError(res.error || 'AI xizmati javob bera olmadi.');
    }
    setIsAiLoading(false);
  };

  // Real student enrollment growth computed from students[].joinedDate
  const growthChartData = useMemo(() => {
    const monthsBack = growthRange === '3m' ? 3 : growthRange === '1y' ? 12 : 6;
    const now = new Date();
    const buckets: { key: string; label: string; students: number }[] = [];

    for (let i = monthsBack - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString('uz-UZ', { month: 'short' });
      buckets.push({ key, label, students: 0 });
    }

    // Cumulative active/total students enrolled up to end of each month bucket
    for (const bucket of buckets) {
      const countUpToMonth = students.filter((s) => {
        if (!s.joinedDate) return false;
        const ym = s.joinedDate.slice(0, 7);
        return ym <= bucket.key;
      }).length;
      bucket.students = countUpToMonth;
    }

    return buckets;
  }, [students, growthRange]);

  // Real distribution by group subject
  const subjectDistribution = useMemo(() => {
    const counts = new Map<string, number>();
    const groupSubjectMap = new Map<string, string>();
    groups.forEach((g) => {
      groupSubjectMap.set(g.id, g.subject || g.name);
    });

    students.forEach((s) => {
      if (s.status !== 'Active' && s.status !== 'Trial') return;
      const subject = groupSubjectMap.get(s.groupId) || s.groupName || 'Boshqa';
      counts.set(subject, (counts.get(subject) ?? 0) + 1);
    });

    const total = Array.from(counts.values()).reduce((sum, v) => sum + v, 0);
    if (total === 0) return [];

    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([name, count], idx) => ({
        name,
        count,
        value: Math.round((count / total) * 100),
        color: CHART_COLORS[idx % CHART_COLORS.length],
      }));
  }, [groups, students]);

  // Overdue / Unpaid students for current academic month
  const unpaidStudentsList = useMemo(() => {
    const month = financials.currentAcademicMonth;
    return students
      .filter((s) => {
        if (s.status !== 'Active' && s.status !== 'Trial') return false;
        const p = s.payments?.[month];
        return !p || p.status === 'Unpaid' || p.status === 'Overdue';
      })
      .slice(0, 6);
  }, [students, financials.currentAcademicMonth]);

  return (
    <div className="min-h-full bg-[#F8F6F2] text-[#1F2937] p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#1F2937]">
            Dashboard
          </h1>
          <p className="text-sm text-[#667085] mt-1">
            Lumos o‘quv markazining haqiqiy ko‘rsatkichlari ({financials.currentAcademicMonth} oyi)
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          size="md"
          onClick={() => void refreshData()}
          disabled={isLoading}
          leftIcon={<RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />}
        >
          Ma’lumotlarni yangilash
        </Button>
      </div>

      {/* Sync / Schedule Conflict Alerts */}
      {error && (
        <div
          role="alert"
          className="p-4 rounded-2xl bg-[#FDF2F2] border border-[#F5C6C2] text-[#C0392B] text-xs flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          <Button variant="outline" size="sm" onClick={() => void refreshData()}>
            Qayta urinish
          </Button>
        </div>
      )}

      {scheduleConflicts.length > 0 && (
        <div className="p-4 rounded-2xl bg-[#F7F0E2] border border-[#E8D8B8] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs text-[#8A641C]">
            <AlertTriangle className="w-4 h-4 text-[#C89B3C] shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">
                Dars jadvalida {scheduleConflicts.length} ta kesishuv aniqlandi
              </p>
              <p className="mt-0.5">
                Bir vaqtning o‘zida band qilingan xona yoki ustoz jadvallarini tekshiring.
              </p>
            </div>
          </div>
          <Button variant="gold" size="sm" onClick={() => onNavigateTab('schedule')}>
            Jadvalni tekshirish
          </Button>
        </div>
      )}

      {/* Primary KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <button
          type="button"
          onClick={() => onNavigateTab('branches')}
          className="text-left bg-white border border-[#E7E1D8] rounded-2xl p-4 flex items-center gap-3.5 hover:border-[#6F1028]/35 transition-colors cursor-pointer"
        >
          <div className="w-11 h-11 rounded-xl bg-[#F7E9ED] text-[#6F1028] flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xl font-bold text-[#1F2937]">{branches.length}</p>
            <p className="text-xs font-medium text-[#667085]">Markazlar (lokal)</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('credentials')}
          className="text-left bg-white border border-[#E7E1D8] rounded-2xl p-4 flex items-center gap-3.5 hover:border-[#6F1028]/35 transition-colors cursor-pointer"
        >
          <div className="w-11 h-11 rounded-xl bg-[#F7F0E2] text-[#8A641C] flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xl font-bold text-[#1F2937]">{admins.length}</p>
            <p className="text-xs font-medium text-[#667085]">Adminlar (lokal)</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('teachers')}
          className="text-left bg-white border border-[#E7E1D8] rounded-2xl p-4 flex items-center gap-3.5 hover:border-[#6F1028]/35 transition-colors cursor-pointer"
        >
          <div className="w-11 h-11 rounded-xl bg-[#F7E9ED] text-[#6F1028] flex items-center justify-center shrink-0">
            <GraduationCap className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xl font-bold text-[#1F2937]">{teachers.length}</p>
            <p className="text-xs font-medium text-[#667085]">
              O‘qituvchilar ({activeTeachersCount} faol)
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('groups')}
          className="text-left bg-white border border-[#E7E1D8] rounded-2xl p-4 flex items-center gap-3.5 hover:border-[#6F1028]/35 transition-colors cursor-pointer"
        >
          <div className="w-11 h-11 rounded-xl bg-[#F7F0E2] text-[#8A641C] flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xl font-bold text-[#1F2937]">{groups.length}</p>
            <p className="text-xs font-medium text-[#667085]">
              Guruhlar ({activeGroupsCount} faol)
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab('students')}
          className="col-span-2 lg:col-span-1 text-left bg-white border border-[#E7E1D8] rounded-2xl p-4 flex items-center gap-3.5 hover:border-[#6F1028]/35 transition-colors cursor-pointer"
        >
          <div className="w-11 h-11 rounded-xl bg-[#ECFDF5] text-[#16A36A] flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xl font-bold text-[#1F2937]">{financials.totalStudents}</p>
            <p className="text-xs font-medium text-[#667085]">
              O‘quvchilar ({financials.activeStudents} faol)
            </p>
          </div>
        </button>
      </div>

      {/* Real Financial & Attendance Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E7E1D8] rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-[#667085]">Joriy oy tushumi</p>
            <p className="text-lg font-bold text-[#16A36A] mt-1">
              {formatUzs(financials.paidIncome)}
            </p>
          </div>
          <Banknote className="w-5 h-5 text-[#16A36A]" />
        </div>

        <div className="bg-white border border-[#E7E1D8] rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-[#667085]">Qarzdorlik ({financials.unpaidCount} ta)</p>
            <p className="text-lg font-bold text-[#C0392B] mt-1">
              {formatUzs(financials.unpaidIncome)}
            </p>
          </div>
          <CreditCard className="w-5 h-5 text-[#C0392B]" />
        </div>

        <div className="bg-white border border-[#E7E1D8] rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-[#667085]">Jami xarajatlar</p>
            <p className="text-lg font-bold text-[#1F2937] mt-1">
              {formatUzs(financials.expensesTotal)}
            </p>
          </div>
          <Wallet className="w-5 h-5 text-[#8A641C]" />
        </div>

        <div className="bg-white border border-[#E7E1D8] rounded-2xl p-4 flex items-center justify-between">
          <div>
            <p className="text-xs text-[#667085]">Sof foyda · Davomat</p>
            <p className="text-lg font-bold text-[#6F1028] mt-1">
              {formatUzs(financials.netProfit)} · {financials.overallAttendancePercentage}%
            </p>
          </div>
          <TrendingUp className="w-5 h-5 text-[#6F1028]" />
        </div>
      </div>

      {/* Charts & Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* AreaChart: Real enrollment dynamics */}
        <div className="lg:col-span-5 bg-white border border-[#E7E1D8] rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between pb-3 border-b border-[#E7E1D8]">
            <div>
              <h3 className="text-sm font-bold text-[#1F2937]">O‘quvchilar dinamikasi</h3>
              <p className="text-[11px] text-[#667085] mt-0.5">
                Haqiqiy qo‘shilgan o‘quvchilar (`joinedDate`) bo‘yicha
              </p>
            </div>
            <select
              aria-label="Grafik davri"
              value={growthRange}
              onChange={(e) => setGrowthRange(e.target.value as '3m' | '6m' | '1y')}
              className="h-8 px-2.5 rounded-lg border border-[#E7E1D8] bg-white text-xs font-medium text-[#1F2937]"
            >
              <option value="3m">3 oy</option>
              <option value="6m">6 oy</option>
              <option value="1y">1 yil</option>
            </select>
          </div>

          <div className="mt-4 h-56 w-full">
            {students.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs text-[#667085]">
                Grafik uchun hali o‘quvchi yozuvlari mavjud emas.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={growthChartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="lumosArea" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6F1028" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#6F1028" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E7E1D8" vertical={false} />
                  <XAxis dataKey="label" stroke="#98A2B3" fontSize={11} tickLine={false} axisLine={false} />
                  <YAxis stroke="#98A2B3" fontSize={11} tickLine={false} axisLine={false} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      borderColor: '#E7E1D8',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                    formatter={(val: any) => [`${val} nafar`, 'Jami o‘quvchilar']}
                  />
                  <Area
                    type="monotone"
                    dataKey="students"
                    stroke="#6F1028"
                    strokeWidth={2.5}
                    fill="url(#lumosArea)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* DonutChart: Real distribution by subject */}
        <div className="lg:col-span-4 bg-white border border-[#E7E1D8] rounded-2xl p-5 flex flex-col justify-between">
          <div className="pb-3 border-b border-[#E7E1D8]">
            <h3 className="text-sm font-bold text-[#1F2937]">Fanlar bo‘yicha taqsimot</h3>
            <p className="text-[11px] text-[#667085] mt-0.5">
              Faol va sinovdagi o‘quvchilar ulushi
            </p>
          </div>

          {subjectDistribution.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-[#667085]">
              Taqsimot uchun faol guruh/o‘quvchi topilmadi.
            </div>
          ) : (
            <div className="mt-4 flex items-center justify-between gap-2">
              <div className="relative h-52 w-44 shrink-0">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={subjectDistribution}
                      cx="50%"
                      cy="50%"
                      innerRadius={50}
                      outerRadius={72}
                      paddingAngle={3}
                      dataKey="value"
                    >
                      {subjectDistribution.map((entry, idx) => (
                        <Cell key={entry.name + idx} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val: any) => [`${val}%`, 'Ulush']} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                  <span className="text-lg font-bold text-[#1F2937]">{financials.activeStudents}</span>
                  <span className="text-[10px] text-[#98A2B3]">Faol</span>
                </div>
              </div>

              <div className="flex-1 space-y-2">
                {subjectDistribution.map((item) => (
                  <div key={item.name} className="flex items-center justify-between text-xs gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <span className="text-[#667085] truncate">{item.name}</span>
                    </div>
                    <span className="font-bold text-[#1F2937] shrink-0">
                      {item.count} ({item.value}%)
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Quick Actions */}
        <div className="lg:col-span-3 bg-white border border-[#E7E1D8] rounded-2xl p-5 flex flex-col justify-between">
          <div className="pb-3 border-b border-[#E7E1D8]">
            <h3 className="text-sm font-bold text-[#1F2937]">Tezkor amallar</h3>
            <p className="text-[11px] text-[#667085] mt-0.5">Asosiy bo‘limlarga o‘tish</p>
          </div>

          <div className="mt-3.5 space-y-2">
            {[
              { label: 'O‘quvchi qo‘shish', icon: Users, onClick: () => setIsAddStudentModalOpen(true) },
              { label: 'To‘lov qabul qilish', icon: CreditCard, onClick: () => setIsReceivePaymentModalOpen(true) },
              { label: 'Guruh yaratish', icon: Layers, onClick: () => setIsAddGroupModalOpen(true) },
              { label: 'O‘qituvchi qo‘shish', icon: GraduationCap, onClick: () => setIsAddTeacherModalOpen(true) },
              { label: 'Davomat belgilash', icon: CalendarCheck, onClick: () => onNavigateTab('attendance') },
              { label: 'Hisobotlarni ko‘rish', icon: Calendar, onClick: () => onNavigateTab('reports') },
            ].map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className="w-full flex items-center justify-between rounded-xl p-2.5 bg-white border border-[#E7E1D8] hover:border-[#6F1028] hover:bg-[#FCF8F5] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2.5 text-xs font-semibold text-[#1F2937]">
                  <item.icon className="w-4 h-4 text-[#6F1028]" />
                  {item.label}
                </span>
                <ChevronRight className="w-4 h-4 text-[#98A2B3]" />
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Row: Unpaid Alerts & Real Notifications */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Overdue / Unpaid Students */}
        <div className="bg-white border border-[#E7E1D8] rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#F3EEE7] border-b border-[#E7E1D8] flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#1F2937]">
              To‘lov kutilayotgan o‘quvchilar ({financials.currentAcademicMonth})
            </h3>
            <button
              type="button"
              onClick={() => onNavigateTab('payments')}
              className="text-xs font-semibold text-[#6F1028] hover:underline cursor-pointer"
            >
              Barchasi
            </button>
          </div>

          <div className="divide-y divide-[#E7E1D8]">
            {unpaidStudentsList.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#667085]">
                Joriy oyda qarzdor o‘quvchilar topilmadi.
              </div>
            ) : (
              unpaidStudentsList.map((student) => (
                <div
                  key={student.id}
                  className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-[#FCF8F5]"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedStudentId(student.id);
                      onNavigateTab('students');
                    }}
                    className="text-left min-w-0 cursor-pointer"
                  >
                    <p className="text-sm font-semibold text-[#1F2937] truncate">
                      {student.fullName}
                    </p>
                    <p className="text-xs text-[#667085] truncate">
                      {student.groupName} · {student.parentPhone || student.phone}
                    </p>
                  </button>
                  <span className="text-xs font-bold text-[#C0392B] shrink-0">
                    {formatUzs(student.monthlyFee)}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Real Activity Feed from DB Notifications */}
        <div className="bg-white border border-[#E7E1D8] rounded-2xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#F3EEE7] border-b border-[#E7E1D8] flex items-center justify-between">
            <h3 className="text-sm font-bold text-[#1F2937]">So‘nggi tizim hodisalari</h3>
            <span className="text-xs text-[#667085]">{notifications.length} ta yozuv</span>
          </div>

          <div className="divide-y divide-[#E7E1D8]">
            {notifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#667085]">
                Bazadan so‘nggi faoliyat yozuvlari topilmadi.
              </div>
            ) : (
              notifications.slice(0, 5).map((n) => (
                <div key={n.id} className="px-5 py-3 flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold text-[#1F2937]">{n.title}</p>
                    <p className="text-xs text-[#667085] mt-0.5">{n.message}</p>
                  </div>
                  <span className="text-[11px] text-[#98A2B3] whitespace-nowrap">{n.time}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Deterministic Insights & Isolated AI Assistant */}
      <div className="bg-white border border-[#E7E1D8] rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-[#E7E1D8]">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-[#F7E9ED] text-[#6F1028] flex items-center justify-center">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#1F2937]">Tahliliy xulosa va AI yordamchi</h3>
              <p className="text-[11px] text-[#667085]">
                Faqat haqiqiy agregat ma’lumotlar asosida (server-side AI Edge Function orqali)
              </p>
            </div>
          </div>
        </div>

        <ul className="space-y-1.5 text-xs text-[#1F2937] list-disc pl-5">
          {deterministicInsights.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ul>

        <form onSubmit={handleAskAi} className="flex flex-col sm:flex-row gap-2 pt-2">
          <input
            type="text"
            value={aiQuestion}
            onChange={(e) => setAiQuestion(e.target.value)}
            placeholder="Masalan: Joriy oy moliyaviy holatni qisqacha baholang..."
            disabled={isAiLoading}
            className="flex-1 h-10 px-3.5 rounded-xl border border-[#E7E1D8] bg-white text-xs text-[#1F2937] placeholder:text-[#98A2B3] focus:outline-none focus:border-[#6F1028]"
          />
          <Button
            type="submit"
            variant="primary"
            size="sm"
            isLoading={isAiLoading}
            disabled={isAiLoading || !aiQuestion.trim()}
            leftIcon={<Send className="w-3.5 h-3.5" />}
          >
            AI dan so‘rash
          </Button>
        </form>

        {aiError && (
          <div className="p-3 rounded-xl bg-[#F7F0E2] border border-[#E8D8B8] text-xs text-[#8A641C]">
            {aiError}
          </div>
        )}
        {aiAnswer && (
          <div className="p-3.5 rounded-xl bg-[#F8F6F2] border border-[#E7E1D8] text-xs text-[#1F2937] whitespace-pre-line">
            {aiAnswer}
          </div>
        )}
      </div>
    </div>
  );
};
