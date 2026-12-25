import React from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  BookOpen,
  Clock,
  FileCheck2,
  Plus,
  Users,
  Video,
} from 'lucide-react';
import { TeacherPageType } from '../../components/teacher/TeacherSidebar';
import { useCRM } from '../../context/CRMContext';
import { useLMS } from '../../context/LMSContext';

interface TeacherDashboardPageProps {
  onNavigate: (page: TeacherPageType) => void;
  onOpenAddLesson?: () => void;
  onOpenAddHomework?: () => void;
}

export const TeacherDashboardPage: React.FC<TeacherDashboardPageProps> = ({
  onNavigate,
  onOpenAddLesson,
  onOpenAddHomework,
}) => {
  const { teachers, groups, students } = useCRM();
  const {
    currentRole,
    activeTeacherId,
    setActiveTeacherId,
    lessons,
    homeworkTasks,
    submissions,
  } = useLMS();

  const currentTeacher = teachers.find((t) => t.id === activeTeacherId) || null;

  if (!currentTeacher) {
    return (
      <div className="mx-auto w-full max-w-4xl px-4 py-10">
        <div className="bg-white border border-[#E7E1D8] rounded-2xl p-8 text-center space-y-3">
          <AlertCircle className="w-9 h-9 text-[#C89B3C] mx-auto" />
          <h2 className="text-lg font-bold text-[#1F2937]">
            Ustoz profili biriktirilmagan
          </h2>
          <p className="text-sm text-[#667085] max-w-md mx-auto">
            Guruhlaringiz va davomatingizni ko‘rish uchun foydalanuvchi hisobiga `teacher_id` bog‘langan bo‘lishi kerak.
          </p>
        </div>
      </div>
    );
  }

  const myGroups = groups.filter((g) => g.teacherId === currentTeacher.id);
  const myGroupIds = new Set(myGroups.map((g) => g.id));
  const myStudents = students.filter((s) => myGroupIds.has(s.groupId));
  const myLessons = lessons.filter((l) => l.teacherId === currentTeacher.id);
  const myTasks = homeworkTasks.filter((t) => t.teacherId === currentTeacher.id);
  const myTaskIds = new Set(myTasks.map((t) => t.id));

  const pendingSubmissions = submissions.filter(
    (s) => s.status === 'pending' && myTaskIds.has(s.taskId)
  );

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 text-[#1F2937]">
      {/* Header strip (admin switcher only) */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E7E1D8] bg-white p-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#6F1028]">
            Ustoz profili
          </p>
          <p className="text-sm font-semibold text-[#1F2937]">
            {currentTeacher.fullName} ({currentTeacher.subjects.join(', ')})
          </p>
        </div>

        {currentRole === 'admin' && teachers.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[#667085]">Ustoz:</span>
            <select
              aria-label="Ustozni tanlash"
              value={activeTeacherId}
              onChange={(e) => setActiveTeacherId(e.target.value)}
              className="rounded-xl border border-[#E7E1D8] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1F2937]"
            >
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.fullName} ({t.subjects[0] || 'Ustoz'})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Hero Banner */}
      <section className="rounded-3xl bg-[#4A0B1B] p-6 sm:p-8 text-white shadow-lg">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex items-center rounded-full bg-[#6F1028] border border-[#C89B3C]/40 px-3 py-1 text-xs font-semibold text-[#F7F0E2]">
              Ustoz boshqaruv markazi
            </span>
            <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
              Xush kelibsiz, {currentTeacher.fullName}!
            </h1>
            <p className="mt-2 text-xs sm:text-sm text-[#F7F0E2]/85">
              Sizda <strong className="text-[#C89B3C]">{myGroups.length} ta guruh</strong> va{' '}
              <strong className="text-[#C89B3C]">{myStudents.length} nafar o‘quvchi</strong> mavjud.
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => (onOpenAddLesson ? onOpenAddLesson() : onNavigate('lessons'))}
              className="flex items-center gap-2 rounded-xl bg-[#C89B3C] px-4 py-2.5 text-xs font-bold text-[#1F2937] hover:bg-[#B3872F] cursor-pointer"
            >
              <Video className="h-4 w-4" />
              <span>Dars qo‘shish</span>
            </button>
            <button
              type="button"
              onClick={() => (onOpenAddHomework ? onOpenAddHomework() : onNavigate('homework'))}
              className="flex items-center gap-2 rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/20 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Vazifa berish</span>
            </button>
          </div>
        </div>
      </section>

      {/* Stats */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E7E1D8] bg-white p-5">
          <div className="flex items-center justify-between text-[#6F1028]">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
              Guruhlarim
            </span>
            <BookOpen className="h-5 w-5" />
          </div>
          <p className="mt-3 text-2xl font-bold text-[#1F2937]">{myGroups.length}</p>
        </div>

        <div className="rounded-2xl border border-[#E7E1D8] bg-white p-5">
          <div className="flex items-center justify-between text-[#8A641C]">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
              O‘quvchilar
            </span>
            <Users className="h-5 w-5" />
          </div>
          <p className="mt-3 text-2xl font-bold text-[#1F2937]">{myStudents.length}</p>
        </div>

        <div className="rounded-2xl border border-[#E7E1D8] bg-white p-5">
          <div className="flex items-center justify-between text-[#16A36A]">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
              O‘tilgan darslar
            </span>
            <Video className="h-5 w-5" />
          </div>
          <p className="mt-3 text-2xl font-bold text-[#1F2937]">{myLessons.length}</p>
        </div>

        <div className="rounded-2xl border border-[#E7E1D8] bg-white p-5">
          <div className="flex items-center justify-between text-[#6F1028]">
            <span className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
              Tekshirilmagan
            </span>
            <FileCheck2 className="h-5 w-5" />
          </div>
          <p className="mt-3 text-2xl font-bold text-[#1F2937]">{pendingSubmissions.length}</p>
        </div>
      </section>

      {/* Groups & Pending Submissions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#1F2937]">Mening faol guruhlarim</h2>
            <button
              type="button"
              onClick={() => onNavigate('lessons')}
              className="flex items-center gap-1 text-xs font-bold text-[#6F1028] hover:underline cursor-pointer"
            >
              Barcha darslar <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {myGroups.map((group) => {
              const groupStudents = students.filter((s) => s.groupId === group.id);
              const groupLessons = lessons.filter((l) => l.groupId === group.id);

              return (
                <div
                  key={group.id}
                  className="flex flex-col justify-between rounded-2xl border border-[#E7E1D8] bg-white p-5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="rounded-lg bg-[#F7E9ED] px-2.5 py-1 text-[11px] font-bold text-[#6F1028]">
                        {group.subject}
                      </span>
                      <span className="text-xs text-[#667085]">{group.level}</span>
                    </div>
                    <h3 className="mt-3 text-base font-bold text-[#1F2937]">{group.name}</h3>
                    <div className="mt-2 space-y-1.5 text-xs text-[#667085]">
                      <div className="flex items-center gap-2">
                        <Clock className="h-3.5 w-3.5 text-[#C89B3C]" />
                        <span>
                          {group.scheduleDays} · {group.scheduleTime}
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Users className="h-3.5 w-3.5" />
                        <span>
                          {groupStudents.length} / {group.maxCapacity} nafar
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between border-t border-[#E7E1D8] pt-3">
                    <span className="text-xs text-[#667085]">{groupLessons.length} ta dars</span>
                    <button
                      type="button"
                      onClick={() => onNavigate('attendance')}
                      className="rounded-lg bg-[#F7E9ED] px-3 py-1.5 text-xs font-bold text-[#6F1028] hover:bg-[#6F1028] hover:text-white transition-colors cursor-pointer"
                    >
                      Davomat
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#1F2937]">Vazifalarni tekshirish</h2>
            <button
              type="button"
              onClick={() => onNavigate('homework')}
              className="text-xs font-bold text-[#6F1028] hover:underline cursor-pointer"
            >
              Barchasi ({submissions.length})
            </button>
          </div>

          <div className="rounded-2xl border border-[#E7E1D8] bg-white p-4">
            {pendingSubmissions.length === 0 ? (
              <div className="py-8 text-center">
                <Award className="h-8 w-8 text-[#16A36A] mx-auto" />
                <p className="mt-2 text-sm font-bold text-[#1F2937]">
                  Kutilayotgan vazifalar yo‘q
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {pendingSubmissions.slice(0, 4).map((sub) => (
                  <div
                    key={sub.id}
                    className="rounded-xl border border-[#E7E1D8] bg-[#F8F6F2] p-3 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-[#1F2937]">{sub.studentName}</span>
                      <span className="rounded-full bg-[#F7F0E2] px-2 py-0.5 text-[10px] font-bold text-[#8A641C]">
                        Kutilmoqda
                      </span>
                    </div>
                    <p className="text-xs text-[#667085] truncate">{sub.taskTitle}</p>
                    <button
                      type="button"
                      onClick={() => onNavigate('homework')}
                      className="w-full rounded-lg bg-[#6F1028] py-1.5 text-[11px] font-bold text-white hover:bg-[#4A0B1B] cursor-pointer"
                    >
                      Baholash
                    </button>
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
