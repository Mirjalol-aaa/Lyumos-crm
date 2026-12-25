import React from 'react';
import {
  AlertCircle,
  Award,
  Clock,
  FileCheck2,
  Globe,
  PlayCircle,
  TrendingUp,
  Trophy,
  ArrowRight,
} from 'lucide-react';
import { StudentPageType } from '../../components/student/StudentSidebar';
import { useCRM } from '../../context/CRMContext';
import { useLMS } from '../../context/LMSContext';

interface StudentDashboardPageProps {
  onNavigate: (page: StudentPageType) => void;
}

export const StudentDashboardPage: React.FC<StudentDashboardPageProps> = ({ onNavigate }) => {
  const { students, groups, attendanceRecords } = useCRM();
  const {
    currentRole,
    activeStudentId,
    setActiveStudentId,
    lessons,
    homeworkTasks,
    submissions,
    getLeaderboard,
  } = useLMS();

  const currentStudent = students.find((s) => s.id === activeStudentId) || null;
  const myGroup = groups.find((g) => g.id === currentStudent?.groupId);

  if (!currentStudent) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-10">
        <div className="bg-white border border-[#E7E1D8] rounded-2xl p-8 text-center space-y-3">
          <AlertCircle className="w-9 h-9 text-[#C89B3C] mx-auto" />
          <h2 className="text-lg font-bold text-[#1F2937]">
            O‘quvchi profili hisobga biriktirilmagan
          </h2>
          <p className="text-sm text-[#667085] max-w-md mx-auto">
            Shaxsiy kabinet ma’lumotlarini ko‘rish uchun hisobingizga o‘quvchi (`student_id`) bog‘langan bo‘lishi kerak.
          </p>
        </div>
      </div>
    );
  }

  const myLessons = lessons.filter((l) => l.groupId === currentStudent.groupId);
  const myTasks = homeworkTasks.filter((t) => t.groupId === currentStudent.groupId);
  const mySubmissions = submissions.filter((s) => s.studentId === currentStudent.id);
  const gradedSubmissions = mySubmissions.filter(
    (s) => s.status === 'graded' && s.score !== null && s.score !== undefined
  );

  const totalScore = gradedSubmissions.reduce((acc, curr) => acc + (curr.score || 0), 0);
  const averageScore =
    gradedSubmissions.length > 0 ? Math.round(totalScore / gradedSubmissions.length) : null;

  const myAttendance = attendanceRecords.filter((r) => r.studentId === currentStudent.id);
  const attendedCount = myAttendance.filter(
    (r) => r.status === 'Present' || r.status === 'Late'
  ).length;
  const attendancePercentage =
    myAttendance.length > 0 ? Math.round((attendedCount / myAttendance.length) * 100) : null;

  const groupLeaderboard = getLeaderboard(currentStudent.groupId);
  const myRank = groupLeaderboard.find((item) => item.studentId === currentStudent.id)?.rank || null;

  const submittedTaskIds = new Set(mySubmissions.map((s) => s.taskId));
  const pendingTasks = myTasks.filter((t) => !submittedTaskIds.has(t.id));

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 text-[#1F2937]">
      {/* Profile strip (only Admin sees switcher) */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E7E1D8] bg-white p-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-full bg-[#6F1028] text-white text-xs font-bold flex items-center justify-center">
            {currentStudent.fullName
              .split(/\s+/)
              .slice(0, 2)
              .map((w) => w[0])
              .join('')
              .toUpperCase()}
          </div>
          <div>
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#6F1028]">
              Talaba profili
            </h4>
            <p className="text-sm font-semibold text-[#1F2937]">
              {currentStudent.fullName} · {myGroup?.name || 'Guruh'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              window.location.hash = '#/landing';
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E7E1D8] bg-white px-3 py-1.5 text-xs font-semibold text-[#1F2937] hover:bg-[#F8F6F2] cursor-pointer"
          >
            <Globe className="h-3.5 w-3.5 text-[#6F1028]" />
            <span>Asosiy sayt</span>
          </button>

          {currentRole === 'admin' && students.length > 0 && (
            <select
              aria-label="Talabani tanlash"
              value={activeStudentId}
              onChange={(e) => setActiveStudentId(e.target.value)}
              className="rounded-xl border border-[#E7E1D8] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1F2937]"
            >
              {students.slice(0, 25).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.fullName} ({s.groupName || 'Guruh'})
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* Hero Banner */}
      <section className="rounded-3xl bg-[#4A0B1B] p-6 sm:p-8 text-white shadow-lg">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex items-center rounded-full bg-[#6F1028] border border-[#C89B3C]/40 px-3 py-1 text-xs font-semibold text-[#F7F0E2]">
              O‘quvchi shaxsiy kabineti
            </span>
            <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
              Salom, {currentStudent.fullName}!
            </h1>
            <p className="mt-2 text-xs sm:text-sm text-[#F7F0E2]/85">
              Guruh: <strong className="text-[#C89B3C]">{myGroup?.name || '—'}</strong> · Ustoz:{' '}
              <strong className="text-[#C89B3C]">{currentStudent.teacherName || '—'}</strong>
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => onNavigate('lessons')}
              className="flex items-center gap-2 rounded-xl bg-[#C89B3C] px-4 py-2.5 text-xs font-bold text-[#1F2937] hover:bg-[#B3872F] cursor-pointer"
            >
              <PlayCircle className="h-4 w-4" />
              <span>Dars videolari</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('homework')}
              className="flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
            >
              <FileCheck2 className="h-4 w-4" />
              <span>Topshiriqlar ({pendingTasks.length})</span>
            </button>
          </div>
        </div>
      </section>

      {/* Real KPI Stats Cards */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E7E1D8] bg-white p-5">
          <div className="flex items-center justify-between text-[#6F1028]">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
              O‘rtacha baho
            </span>
            <Award className="h-5 w-5" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#1F2937]">
              {averageScore !== null ? averageScore : '—'}
            </span>
            <span className="text-xs text-[#667085]">
              {averageScore !== null ? '/ 100 ball' : 'Baholanmagan'}
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E7E1D8] bg-white p-5">
          <div className="flex items-center justify-between text-[#8A641C]">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
              Guruhdagi o‘rni
            </span>
            <Trophy className="h-5 w-5" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#1F2937]">
              {myRank !== null ? `#${myRank}` : '—'}
            </span>
            <span className="text-xs text-[#667085]">Guruh reytingi</span>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E7E1D8] bg-white p-5">
          <div className="flex items-center justify-between text-[#16A36A]">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
              Davomat
            </span>
            <TrendingUp className="h-5 w-5" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#1F2937]">
              {attendancePercentage !== null ? `${attendancePercentage}%` : '—'}
            </span>
            <span className="text-xs text-[#667085]">
              {myAttendance.length} ta dars
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E7E1D8] bg-white p-5">
          <div className="flex items-center justify-between text-[#6F1028]">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
              Kutilayotgan vazifa
            </span>
            <FileCheck2 className="h-5 w-5" />
          </div>
          <div className="mt-3 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-[#1F2937]">{pendingTasks.length}</span>
            <span className="text-xs text-[#667085]">ta topshiriq</span>
          </div>
        </div>
      </section>

      {/* Schedule & Graded Feedback */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="rounded-2xl border border-[#E7E1D8] bg-white p-5">
            <h2 className="text-base font-bold text-[#1F2937]">Dars jadvali va guruh</h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl bg-[#F8F6F2] border border-[#E7E1D8] p-4">
                <div className="flex items-center gap-2 text-[#667085]">
                  <Clock className="h-4 w-4 text-[#C89B3C]" />
                  <span className="text-xs font-semibold">Dars kunlari va vaqti</span>
                </div>
                <p className="mt-2 text-sm font-bold text-[#1F2937]">
                  {myGroup?.scheduleDays || '—'} · {myGroup?.scheduleTime || '—'}
                </p>
                <p className="mt-1 text-xs text-[#667085]">Xona: {myGroup?.room || '—'}</p>
              </div>

              <div className="rounded-xl bg-[#F8F6F2] border border-[#E7E1D8] p-4">
                <div className="flex items-center gap-2 text-[#667085]">
                  <Award className="h-4 w-4 text-[#6F1028]" />
                  <span className="text-xs font-semibold">Fan va ustoz</span>
                </div>
                <p className="mt-2 text-sm font-bold text-[#1F2937]">
                  {myGroup?.subject || '—'} ({myGroup?.level || '—'})
                </p>
                <p className="mt-1 text-xs text-[#667085]">Ustoz: {currentStudent.teacherName}</p>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[#E7E1D8] pt-4">
              <span className="text-xs text-[#667085]">
                Jami {myLessons.length} ta dars materiallari
              </span>
              <button
                type="button"
                onClick={() => onNavigate('lessons')}
                className="flex items-center gap-1 text-xs font-bold text-[#6F1028] hover:underline cursor-pointer"
              >
                Darslarni ko‘rish <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-[#1F2937]">Baholangan vazifalarim</h2>
            <button
              type="button"
              onClick={() => onNavigate('homework')}
              className="text-xs font-bold text-[#6F1028] hover:underline cursor-pointer"
            >
              Barchasi
            </button>
          </div>

          <div className="rounded-2xl border border-[#E7E1D8] bg-white p-4">
            {gradedSubmissions.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#667085]">
                Hozircha baholangan vazifalar yo‘q.
              </p>
            ) : (
              <div className="space-y-3">
                {gradedSubmissions.slice(0, 4).map((sub) => (
                  <div
                    key={sub.id}
                    className="rounded-xl border border-[#E7E1D8] bg-[#F8F6F2] p-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-[#1F2937]">
                        {sub.taskTitle || 'Uyga vazifa'}
                      </span>
                      <span className="rounded-full bg-[#ECFDF5] px-2.5 py-0.5 text-xs font-bold text-[#16A36A]">
                        {sub.score} / {sub.maxScore || 100}
                      </span>
                    </div>
                    {sub.teacherFeedback && (
                      <p className="mt-2 text-xs text-[#667085] italic">
                        "{sub.teacherFeedback}"
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
