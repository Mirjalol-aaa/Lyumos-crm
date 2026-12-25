import React, { useMemo, useState } from 'react';
import { useCRM } from '../../context/CRMContext';
import { useLMS } from '../../context/LMSContext';
import { HomeworkTask } from '../../types/lms';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Modal } from '../../components/ui/Modal';
import { formatSupabaseError } from '../../lib/crmUtils';
import {
  FileCheck2,
  Clock,
  CheckCircle2,
  Search,
  Users,
  Trash2,
  Eye,
  BookOpen,
  ExternalLink,
  AlertCircle,
  Loader2,
} from 'lucide-react';

export const AdminHomeworkPage: React.FC = () => {
  const { groups, teachers, students, isLoading } = useCRM();
  const { homeworkTasks, submissions, deleteHomeworkTask } = useLMS();

  const [searchQuery, setSearchQuery] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'graded' | 'empty'>('all');
  const [selectedTask, setSelectedTask] = useState<HomeworkTask | null>(null);
  const [taskToDelete, setTaskToDelete] = useState<HomeworkTask | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const enrichedTasks = useMemo(() => {
    return homeworkTasks.map((task) => {
      const group = groups.find((g) => g.id === task.groupId);
      const teacher = teachers.find(
        (t) => t.id === task.teacherId || t.id === group?.teacherId
      );
      const activeStudents = students.filter(
        (s) =>
          s.groupId === task.groupId &&
          (s.status === 'Active' || s.status === 'Trial')
      );
      const taskSubmissions = submissions.filter((s) => s.taskId === task.id);
      const gradedSubmissions = taskSubmissions.filter((s) => s.status === 'graded');
      const totalStudents = activeStudents.length;
      const completionRate =
        totalStudents > 0
          ? Math.min(100, Math.round((taskSubmissions.length / totalStudents) * 100))
          : 0;

      const isFullyGraded =
        taskSubmissions.length > 0 && gradedSubmissions.length === taskSubmissions.length;

      return {
        task,
        groupName: group?.name || 'Biriktirilmagan guruh',
        subject: group?.subject || 'Umumiy fan',
        teacherName: teacher?.fullName || group?.teacherName || 'Belgilanmagan ustoz',
        totalStudents,
        submissionsCount: taskSubmissions.length,
        gradedCount: gradedSubmissions.length,
        pendingCount: taskSubmissions.length - gradedSubmissions.length,
        completionRate,
        isFullyGraded,
        taskSubmissions,
      };
    });
  }, [homeworkTasks, submissions, groups, teachers, students]);

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedTasks.filter((item) => {
      if (groupFilter !== 'all' && item.task.groupId !== groupFilter) return false;
      if (statusFilter === 'active' && item.pendingCount === 0 && item.submissionsCount > 0) {
        return false;
      }
      if (statusFilter === 'graded' && !item.isFullyGraded) return false;
      if (statusFilter === 'empty' && item.submissionsCount > 0) return false;

      if (q) {
        const matches =
          item.task.title.toLowerCase().includes(q) ||
          item.task.description.toLowerCase().includes(q) ||
          item.groupName.toLowerCase().includes(q) ||
          item.teacherName.toLowerCase().includes(q) ||
          item.subject.toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [enrichedTasks, searchQuery, groupFilter, statusFilter]);

  const totals = useMemo(() => {
    const totalTasks = homeworkTasks.length;
    const totalSubs = submissions.length;
    const pendingSubs = submissions.filter((s) => s.status === 'pending').length;
    const gradedSubs = submissions.filter((s) => s.status === 'graded').length;
    return { totalTasks, totalSubs, pendingSubs, gradedSubs };
  }, [homeworkTasks, submissions]);

  const handleConfirmDelete = async () => {
    if (!taskToDelete) return;
    setIsDeleting(true);
    setActionError(null);
    try {
      await deleteHomeworkTask(taskToDelete.id);
      if (selectedTask?.id === taskToDelete.id) {
        setSelectedTask(null);
      }
      setTaskToDelete(null);
    } catch (err) {
      setActionError(
        formatSupabaseError(err, 'Vazifani o‘chirishda xatolik yuz berdi.').message
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const selectedDetail = useMemo(
    () => (selectedTask ? enrichedTasks.find((i) => i.task.id === selectedTask.id) || null : null),
    [selectedTask, enrichedTasks]
  );

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#C89B3C]/30 bg-[#F7F0E2] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#8A641C]">
            <BookOpen className="h-3 w-3 text-[#C89B3C]" />
            Akademik Nazorat
          </span>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#1F2937]">
            Uyga Vazifalar Nazorati
          </h1>
          <p className="mt-0.5 text-xs text-[#667085]">
            Barcha guruhlardagi uyga vazifalar, topshirish darajasi va ustozlar tekshiruvi holati.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <div className="rounded-xl border border-[#E7E1D8] bg-white px-3.5 py-2 text-center shadow-xs">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#98A2B3]">
              Vazifalar
            </p>
            <p className="text-lg font-bold text-[#1F2937]">{totals.totalTasks}</p>
          </div>
          <div className="rounded-xl border border-[#E7E1D8] bg-white px-3.5 py-2 text-center shadow-xs">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#98A2B3]">
              Tekshirilmagan
            </p>
            <p className="text-lg font-bold text-[#C89B3C]">{totals.pendingSubs}</p>
          </div>
          <div className="rounded-xl border border-[#E7E1D8] bg-white px-3.5 py-2 text-center shadow-xs">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-[#98A2B3]">
              Baholangan
            </p>
            <p className="text-lg font-bold text-[#16A36A]">{totals.gradedSubs}</p>
          </div>
        </div>
      </div>

      {actionError && (
        <div className="flex items-center gap-2.5 rounded-xl border border-[#C0392B]/25 bg-[#FDECEC] px-4 py-3 text-xs font-medium text-[#C0392B]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#E7E1D8] bg-white p-4 shadow-xs lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667085]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Vazifa nomi, guruh yoki ustoz bo‘yicha qidirish..."
            className="w-full rounded-xl border border-[#E7E1D8] bg-[#F8F6F2] py-2 pl-10 pr-4 text-xs text-[#1F2937] placeholder-[#98A2B3] focus:border-[#6F1028] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={groupFilter}
            onChange={(e) => setGroupFilter(e.target.value)}
            className="rounded-xl border border-[#E7E1D8] bg-white px-3 py-2 text-xs font-medium text-[#1F2937] focus:border-[#6F1028] focus:outline-none"
          >
            <option value="all">Barcha guruhlar</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>

          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[#E7E1D8] bg-[#F8F6F2] p-1">
            {([
              { id: 'all', label: 'Barchasi' },
              { id: 'active', label: 'Kutilmoqda' },
              { id: 'graded', label: 'Baholangan' },
              { id: 'empty', label: 'Topshirilmagan' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  statusFilter === tab.id
                    ? 'bg-[#6F1028] text-white'
                    : 'text-[#667085] hover:text-[#1F2937]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Loading / Empty / Cards */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E7E1D8] bg-white py-16 text-center">
          <Loader2 className="h-7 w-7 animate-spin text-[#6F1028]" />
          <p className="mt-3 text-xs font-medium text-[#667085]">
            Uyga vazifalar yuklanmoqda...
          </p>
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-[#E7E1D8] bg-white px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F7E9ED] text-[#6F1028]">
            <FileCheck2 className="h-6 w-6" />
          </div>
          <h3 className="mt-3 text-sm font-bold text-[#1F2937]">
            {homeworkTasks.length === 0
              ? 'Hali uyga vazifalar kiritilmagan'
              : 'Qidiruv mezoniga mos vazifa topilmadi'}
          </h3>
          <p className="mt-1 max-w-md text-xs text-[#667085]">
            {homeworkTasks.length === 0
              ? 'Ustozlar o‘z kabinetidan guruhlarga uyga vazifa qo‘shganda ularning topshirilish statistikasi shu yerda ko‘rinadi.'
              : 'Filtr yoki qidiruv so‘zini o‘zgartirib qayta urinib ko‘ring.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {filteredTasks.map((item) => {
            const { task } = item;
            return (
              <div
                key={task.id}
                className="flex flex-col justify-between space-y-4 rounded-2xl border border-[#E7E1D8] bg-white p-5 shadow-xs transition-colors hover:border-[#C89B3C]/50"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="gold" size="sm">
                      {item.subject}
                    </Badge>
                    <Badge
                      variant={
                        item.isFullyGraded
                          ? 'success'
                          : item.pendingCount > 0
                          ? 'warning'
                          : 'neutral'
                      }
                      size="sm"
                      hasDot
                    >
                      {item.isFullyGraded
                        ? 'Tekshirilgan'
                        : item.pendingCount > 0
                        ? `${item.pendingCount} ta kutilmoqda`
                        : 'Topshirilmagan'}
                    </Badge>
                  </div>

                  <div>
                    <h3 className="text-sm font-bold leading-snug text-[#1F2937]">
                      {task.title}
                    </h3>
                    <p className="mt-1 text-[11px] font-semibold text-[#6F1028]">
                      {item.groupName}
                    </p>
                    <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-[#667085]">
                      {task.description || 'Tavsif kiritilmagan.'}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-1 text-xs text-[#667085]">
                    <span className="font-medium text-[#1F2937]">{item.teacherName}</span>
                    <span className="flex items-center gap-1 text-[11px] text-[#98A2B3]">
                      <Clock className="h-3 w-3" />
                      {task.deadline
                        ? new Date(task.deadline).toLocaleDateString('uz-UZ')
                        : 'Muddatsiz'}
                    </span>
                  </div>
                </div>

                <div className="space-y-3 border-t border-[#E7E1D8] pt-3.5">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-[#667085]">Topshirildi:</span>
                      <span className="font-mono text-[#1F2937]">
                        {item.submissionsCount} / {item.totalStudents} ({item.completionRate}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#F3EEE7]">
                      <div
                        className="h-full rounded-full bg-[#6F1028] transition-all"
                        style={{ width: `${item.completionRate}%` }}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="secondary"
                      leftIcon={<Eye className="h-3.5 w-3.5" />}
                      onClick={() => setSelectedTask(task)}
                    >
                      Javoblar ({item.submissionsCount})
                    </Button>
                    <button
                      type="button"
                      onClick={() => setTaskToDelete(task)}
                      className="cursor-pointer rounded-lg border border-[#E7E1D8] p-1.5 text-[#667085] transition-colors hover:border-[#C0392B]/30 hover:bg-[#FDECEC] hover:text-[#C0392B]"
                      title="Vazifani o‘chirish"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Submissions Detail Modal */}
      <Modal
        isOpen={Boolean(selectedDetail)}
        onClose={() => setSelectedTask(null)}
        maxWidth="lg"
        title={selectedDetail?.task.title || 'Vazifa tafsilotlari'}
        icon={<FileCheck2 className="h-5 w-5 text-[#6F1028]" />}
      >
        {selectedDetail && (
          <div className="space-y-4">
            <div className="rounded-xl border border-[#E7E1D8] bg-[#F8F6F2] p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#1F2937]">
                  Guruh: {selectedDetail.groupName}
                </span>
                <span className="text-[#667085]">
                  Ustoz: {selectedDetail.teacherName} • Maks. ball: {selectedDetail.task.maxScore}
                </span>
              </div>
              {selectedDetail.task.description && (
                <p className="mt-2 text-[#667085]">{selectedDetail.task.description}</p>
              )}
              {selectedDetail.task.attachmentUrl && (
                <a
                  href={selectedDetail.task.attachmentUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-2 inline-flex items-center gap-1 font-semibold text-[#6F1028] hover:underline"
                >
                  Ilova materialni ochish
                  <ExternalLink className="h-3 w-3" />
                </a>
              )}
            </div>

            <div>
              <h4 className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#667085]">
                <Users className="h-3.5 w-3.5" />
                Topshirilgan ishlar ({selectedDetail.taskSubmissions.length})
              </h4>

              {selectedDetail.taskSubmissions.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[#E7E1D8] py-8 text-center text-xs text-[#98A2B3]">
                  Hali bu vazifa bo‘yicha o‘quvchilar javob yubormagan.
                </p>
              ) : (
                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {selectedDetail.taskSubmissions.map((sub) => {
                    const st = students.find((s) => s.id === sub.studentId);
                    return (
                      <div
                        key={sub.id}
                        className="flex items-start justify-between gap-3 rounded-xl border border-[#E7E1D8] bg-white p-3 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-[#1F2937]">
                            {st?.fullName || sub.studentId}
                          </p>
                          <p className="mt-0.5 text-[#667085]">
                            {sub.submissionText || 'Matnli javob kiritilmagan'}
                          </p>
                          {sub.teacherFeedback && (
                            <p className="mt-1 text-[11px] text-[#8A641C]">
                              Izoh: {sub.teacherFeedback}
                            </p>
                          )}
                        </div>
                        <div className="shrink-0 text-right">
                          {sub.status === 'graded' ? (
                            <Badge variant="success" size="sm">
                              <CheckCircle2 className="h-3 w-3" />
                              {sub.score} / {selectedDetail.task.maxScore}
                            </Badge>
                          ) : (
                            <Badge variant="warning" size="sm">
                              Tekshirilmoqda
                            </Badge>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(taskToDelete)}
        onClose={() => setTaskToDelete(null)}
        onConfirm={handleConfirmDelete}
        title="Uyga vazifani o‘chirish"
        message={`"${taskToDelete?.title || ''}" vazifasini o‘chirishni tasdiqlaysizmi?`}
        confirmLabel="O‘chirish"
        cancelLabel="Bekor qilish"
        variant="danger"
        isLoading={isDeleting}
      />
    </div>
  );
};
