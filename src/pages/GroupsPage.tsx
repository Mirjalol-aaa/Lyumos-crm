import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  Banknote,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Clock,
  Edit2,
  Eye,
  FilterX,
  Layers,
  LayoutGrid,
  LayoutList,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { showToast } from '../components/common/Toast';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Select';
import { useCRM } from '../context/CRMContext';
import { Group } from '../types/crm';

type GroupStatusWithLegacy = Group['status'] | 'Inactive';
type StatusFilter = 'all' | GroupStatusWithLegacy;
type SortOption =
  | 'name_asc'
  | 'name_desc'
  | 'students_desc'
  | 'fill_desc'
  | 'fee_desc'
  | 'fee_asc';
type ViewMode = 'table' | 'cards';

interface EditFormState {
  name: string;
  subject: string;
  level: string;
  teacherId: string;
  scheduleDays: string;
  scheduleTime: string;
  room: string;
  monthlyFee: string;
  maxCapacity: string;
  status: GroupStatusWithLegacy;
}

type EditFieldErrors = Partial<Record<keyof EditFormState, string>>;

const DAY_PRESETS = [
  'Du / Chor / Jum',
  'Se / Pay / Shan',
  'Har kuni (Du - Shan)',
];

const formatUzs = (amount: number): string => {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${new Intl.NumberFormat('uz-UZ').format(safe)} so‘m`;
};

const getInitials = (name: string): string => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

const getStatusBadgeConfig = (
  status: string
): {
  label: string;
  variant: 'success' | 'gold' | 'neutral' | 'danger';
} => {
  switch (status) {
    case 'Active':
      return { label: 'Faol', variant: 'success' };
    case 'Enrolling':
      return { label: 'Qabul ochiq', variant: 'gold' };
    case 'Completed':
      return { label: 'Yakunlangan', variant: 'neutral' };
    case 'Inactive':
      return { label: 'Nofaol', variant: 'danger' };
    default:
      return { label: status || 'Noma’lum', variant: 'neutral' };
  }
};

export const GroupsPage: React.FC = () => {
  const {
    groups,
    students,
    teachers,
    isLoading,
    error,
    refreshData,
    setIsAddGroupModalOpen,
    updateGroup,
    deleteGroup,
    setSelectedGroupId,
  } = useCRM();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [teacherFilter, setTeacherFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<SortOption>('name_asc');
  const [viewMode, setViewMode] = useState<ViewMode>('table');

  const [editingGroup, setEditingGroup] = useState<Group | null>(null);
  const [viewingGroup, setViewingGroup] = useState<Group | null>(null);
  const [deletingGroup, setDeletingGroup] = useState<Group | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Live student count per group derived from real CRM students
  const studentCountByGroup = useMemo(() => {
    const map = new Map<string, number>();
    students.forEach((student) => {
      if (
        student.groupId &&
        (student.status === 'Active' || student.status === 'Trial')
      ) {
        map.set(student.groupId, (map.get(student.groupId) ?? 0) + 1);
      }
    });
    return map;
  }, [students]);

  const getGroupStudentCount = (group: Group): number => {
    if (students.length > 0) {
      return studentCountByGroup.get(group.id) ?? 0;
    }
    return group.currentStudentsCount ?? 0;
  };

  // Teacher lookup and filter options built strictly from live teachers + group references
  const teacherFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    teachers.forEach((t) => {
      map.set(t.id, t.fullName);
    });
    groups.forEach((g) => {
      if (g.teacherId && g.teacherName && !map.has(g.teacherId)) {
        map.set(g.teacherId, g.teacherName);
      }
    });

    return [
      { value: 'all', label: 'Barcha ustozlar' },
      ...Array.from(map.entries())
        .sort((a, b) => a[1].localeCompare(b[1], 'uz'))
        .map(([id, name]) => ({ value: id, label: name })),
    ];
  }, [teachers, groups]);

  const hasLegacyInactive = useMemo(
    () => groups.some((g) => (g.status as string) === 'Inactive'),
    [groups]
  );

  const statusOptions = useMemo(() => {
    const base = [
      { value: 'all', label: 'Barcha holatlar' },
      { value: 'Active', label: 'Faol' },
      { value: 'Enrolling', label: 'Qabul ochiq' },
      { value: 'Completed', label: 'Yakunlangan' },
    ];
    if (hasLegacyInactive) {
      base.push({ value: 'Inactive', label: 'Nofaol' });
    }
    return base;
  }, [hasLegacyInactive]);

  const filteredGroups = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const matched = groups.filter((group) => {
      const matchesSearch =
        !q ||
        group.name.toLowerCase().includes(q) ||
        group.subject.toLowerCase().includes(q) ||
        group.level.toLowerCase().includes(q) ||
        group.teacherName.toLowerCase().includes(q) ||
        group.room.toLowerCase().includes(q) ||
        group.scheduleDays.toLowerCase().includes(q);

      const matchesStatus =
        statusFilter === 'all' || (group.status as string) === statusFilter;

      const matchesTeacher =
        teacherFilter === 'all' || group.teacherId === teacherFilter;

      return matchesSearch && matchesStatus && matchesTeacher;
    });

    return [...matched].sort((a, b) => {
      const aCount = getGroupStudentCount(a);
      const bCount = getGroupStudentCount(b);
      const aFill = a.maxCapacity > 0 ? aCount / a.maxCapacity : 0;
      const bFill = b.maxCapacity > 0 ? bCount / b.maxCapacity : 0;

      switch (sortBy) {
        case 'name_asc':
          return a.name.localeCompare(b.name, 'uz');
        case 'name_desc':
          return b.name.localeCompare(a.name, 'uz');
        case 'students_desc':
          return bCount - aCount || a.name.localeCompare(b.name, 'uz');
        case 'fill_desc':
          return bFill - aFill || a.name.localeCompare(b.name, 'uz');
        case 'fee_desc':
          return b.monthlyFee - a.monthlyFee;
        case 'fee_asc':
          return a.monthlyFee - b.monthlyFee;
        default:
          return 0;
      }
    });
  }, [groups, searchQuery, statusFilter, teacherFilter, sortBy, studentCountByGroup, students.length]);

  const kpis = useMemo(() => {
    const total = groups.length;
    const activeCount = groups.filter((g) => g.status === 'Active').length;
    const enrollingCount = groups.filter((g) => g.status === 'Enrolling').length;
    const totalEnrolled = groups.reduce((sum, g) => sum + getGroupStudentCount(g), 0);
    const totalCapacity = groups.reduce((sum, g) => sum + Math.max(0, g.maxCapacity), 0);
    const fillRate = totalCapacity > 0 ? Math.round((totalEnrolled / totalCapacity) * 100) : 0;
    const avgFee =
      total > 0
        ? Math.round(groups.reduce((sum, g) => sum + (g.monthlyFee || 0), 0) / total)
        : 0;

    return {
      total,
      activeCount,
      enrollingCount,
      totalEnrolled,
      totalCapacity,
      fillRate,
      avgFee,
    };
  }, [groups, studentCountByGroup, students.length]);

  const hasActiveFilters =
    searchQuery.trim() !== '' || statusFilter !== 'all' || teacherFilter !== 'all';

  const resetFilters = () => {
    setSearchQuery('');
    setStatusFilter('all');
    setTeacherFilter('all');
  };

  const handleOpenDelete = (group: Group) => {
    setDeleteError(null);
    setDeletingGroup(group);
  };

  const handleCloseDelete = () => {
    if (isDeleting) return;
    setDeletingGroup(null);
    setDeleteError(null);
  };

  const handleConfirmDelete = async () => {
    if (!deletingGroup || isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);

    try {
      const targetName = deletingGroup.name;
      await deleteGroup(deletingGroup.id);
      showToast({
        type: 'success',
        title: 'Guruh o‘chirildi',
        message: `${targetName} guruhi bazadan o‘chirildi.`,
      });
      setDeletingGroup(null);
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Guruhni o‘chirishda xatolik yuz berdi.';
      setDeleteError(message);
      showToast({
        type: 'error',
        title: 'O‘chirish amalga oshmadi',
        message,
      });
    } finally {
      setIsDeleting(false);
    }
  };

  const viewingGroupStudents = useMemo(() => {
    if (!viewingGroup) return [];
    return students.filter((s) => s.groupId === viewingGroup.id);
  }, [viewingGroup, students]);

  return (
    <div className="min-h-full bg-[#F8F6F2] text-[#1F2937] space-y-5">
      {/* Page Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1F2937]">
            Guruhlar
          </h1>
          <p className="text-sm text-[#667085] mt-1">
            O‘quv guruhlari, dars jadvali, ustozlar biriktiruvi va sig‘im nazorati
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center bg-white border border-[#E7E1D8] rounded-xl p-1 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                viewMode === 'table'
                  ? 'bg-[#6F1028] text-white'
                  : 'text-[#667085] hover:text-[#1F2937]'
              }`}
            >
              <LayoutList className="w-3.5 h-3.5" />
              Jadval
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                viewMode === 'cards'
                  ? 'bg-[#6F1028] text-white'
                  : 'text-[#667085] hover:text-[#1F2937]'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Kartalar
            </button>
          </div>

          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={() => void refreshData()}
            disabled={isLoading}
            leftIcon={
              <RefreshCw
                className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`}
              />
            }
          >
            Yangilash
          </Button>

          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={() => setIsAddGroupModalOpen(true)}
            leftIcon={<Plus className="w-4 h-4" />}
          >
            Guruh qo‘shish
          </Button>
        </div>
      </div>

      {/* Backend Error Banner */}
      {error && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 rounded-2xl bg-[#FDF2F2] border border-[#F5C6C2] text-[#C0392B]"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold">
                Ma’lumotlarni yuklash yoki saqlashda xatolik
              </p>
              <p className="text-xs text-[#9B2C21] mt-0.5">{error}</p>
            </div>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refreshData()}
            disabled={isLoading}
            className="shrink-0 bg-white border-[#F5C6C2] text-[#C0392B] hover:bg-[#FCE8E6]"
          >
            Qayta urinish
          </Button>
        </div>
      )}

      {/* Loading Skeleton */}
      {isLoading && groups.length === 0 ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {[1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="bg-white border border-[#E7E1D8] rounded-2xl p-5 animate-pulse space-y-3"
              >
                <div className="h-3.5 w-28 bg-[#EFEAE2] rounded" />
                <div className="h-7 w-20 bg-[#E7E1D8] rounded" />
                <div className="h-3 w-36 bg-[#F3EEE7] rounded" />
              </div>
            ))}
          </div>

          <div className="bg-white border border-[#E7E1D8] rounded-2xl p-5 animate-pulse space-y-4">
            <div className="h-10 bg-[#F3EEE7] rounded-xl" />
            {[1, 2, 3, 4].map((row) => (
              <div key={row} className="h-14 bg-[#F8F6F2] rounded-xl" />
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="bg-white border border-[#E7E1D8] rounded-2xl p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-[#667085]">
                  Jami guruhlar
                </p>
                <p className="text-2xl font-bold text-[#1F2937] mt-1.5">
                  {kpis.total} ta
                </p>
                <p className="text-xs text-[#667085] mt-1">
                  Qabul ochiq: {kpis.enrollingCount} ta
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-[#F7E9ED] text-[#6F1028] flex items-center justify-center shrink-0">
                <BookOpen className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white border border-[#E7E1D8] rounded-2xl p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-[#667085]">
                  Faol guruhlar
                </p>
                <p className="text-2xl font-bold text-[#1F2937] mt-1.5">
                  {kpis.activeCount} ta
                </p>
                <p className="text-xs text-[#16A36A] font-medium mt-1">
                  Dars jarayonida
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-[#ECFDF5] text-[#16A36A] flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white border border-[#E7E1D8] rounded-2xl p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-[#667085]">
                  O‘quvchilar / Sig‘im
                </p>
                <p className="text-2xl font-bold text-[#1F2937] mt-1.5">
                  {kpis.totalEnrolled}{' '}
                  <span className="text-base font-medium text-[#667085]">
                    / {kpis.totalCapacity}
                  </span>
                </p>
                <p className="text-xs text-[#8A641C] font-medium mt-1">
                  Bandlik darajasi: {kpis.fillRate}%
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-[#F7F0E2] text-[#8A641C] flex items-center justify-center shrink-0">
                <Users className="w-5 h-5" />
              </div>
            </div>

            <div className="bg-white border border-[#E7E1D8] rounded-2xl p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-[#667085]">
                  O‘rtacha oylik narx
                </p>
                <p className="text-2xl font-bold text-[#1F2937] mt-1.5">
                  {formatUzs(kpis.avgFee)}
                </p>
                <p className="text-xs text-[#667085] mt-1">
                  Bir o‘quvchi uchun o‘rtacha
                </p>
              </div>
              <div className="w-10 h-10 rounded-xl bg-[#F7F0E2] text-[#6F1028] flex items-center justify-center shrink-0">
                <Banknote className="w-5 h-5" />
              </div>
            </div>
          </div>

          {/* Search & Filters Bar */}
          <div className="bg-white border border-[#E7E1D8] rounded-2xl p-4 shadow-[0_1px_2px_rgba(16,24,40,0.04)] space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-3 items-center">
              <div className="xl:col-span-5 relative">
                <Search className="w-4 h-4 text-[#667085] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Guruh nomi, fan, ustoz yoki xona bo‘yicha qidirish..."
                  className="w-full h-10 pl-10 pr-9 rounded-xl bg-white border border-[#E7E1D8] text-sm text-[#1F2937] placeholder:text-[#98A2B3] focus:outline-none focus:border-[#6F1028] focus:ring-2 focus:ring-[#6F1028]/15 transition-colors"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Qidiruvni tozalash"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#98A2B3] hover:text-[#1F2937]"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              <div className="xl:col-span-2">
                <select
                  aria-label="Guruh holati bo‘yicha filtr"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#E7E1D8] text-sm text-[#1F2937] focus:outline-none focus:border-[#6F1028] focus:ring-2 focus:ring-[#6F1028]/15 transition-colors"
                >
                  {statusOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="xl:col-span-3">
                <select
                  aria-label="Ustoz bo‘yicha filtr"
                  value={teacherFilter}
                  onChange={(e) => setTeacherFilter(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl bg-white border border-[#E7E1D8] text-sm text-[#1F2937] focus:outline-none focus:border-[#6F1028] focus:ring-2 focus:ring-[#6F1028]/15 transition-colors"
                >
                  {teacherFilterOptions.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="xl:col-span-2 relative">
                <ArrowUpDown className="w-3.5 h-3.5 text-[#667085] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <select
                  aria-label="Saralash tartibi"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  className="w-full h-10 pl-8 pr-3 rounded-xl bg-white border border-[#E7E1D8] text-sm text-[#1F2937] focus:outline-none focus:border-[#6F1028] focus:ring-2 focus:ring-[#6F1028]/15 transition-colors"
                >
                  <option value="name_asc">Nomi (A–Z)</option>
                  <option value="name_desc">Nomi (Z–A)</option>
                  <option value="students_desc">O‘quvchi soni (ko‘p)</option>
                  <option value="fill_desc">Sig‘im to‘lishi (%)</option>
                  <option value="fee_desc">Narx (yuqoridan)</option>
                  <option value="fee_asc">Narx (pastdan)</option>
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs text-[#667085]">
              <span>
                Ko‘rsatilmoqda:{' '}
                <strong className="text-[#1F2937] font-semibold">
                  {filteredGroups.length}
                </strong>{' '}
                / {groups.length} ta guruh
              </span>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6F1028] hover:text-[#4A0B1B] transition-colors"
                >
                  <FilterX className="w-3.5 h-3.5" />
                  Filtrlarni tozalash
                </button>
              )}
            </div>
          </div>

          {/* Empty Database State vs Empty Filter State */}
          {groups.length === 0 ? (
            <div className="bg-white border border-[#E7E1D8] rounded-2xl p-10 text-center shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
              <div className="w-12 h-12 rounded-2xl bg-[#F7E9ED] text-[#6F1028] flex items-center justify-center mx-auto mb-3">
                <BookOpen className="w-6 h-6" />
              </div>
              <h2 className="text-base font-semibold text-[#1F2937]">
                {error
                  ? 'Guruhlarni yuklab bo‘lmadi'
                  : 'Hozircha guruhlar mavjud emas'}
              </h2>
              <p className="text-sm text-[#667085] max-w-md mx-auto mt-1">
                {error
                  ? 'Ma’lumotlar bazasiga ulanishni tekshirib, qayta urinish tugmasini bosing.'
                  : 'Bazadan birorta ham o‘quv guruhi topilmadi. Yangi guruh yaratishdan boshlang.'}
              </p>
              <div className="mt-5 flex items-center justify-center gap-3">
                {error ? (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void refreshData()}
                    leftIcon={<RefreshCw className="w-4 h-4" />}
                  >
                    Qayta yuklash
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="primary"
                    onClick={() => setIsAddGroupModalOpen(true)}
                    leftIcon={<Plus className="w-4 h-4" />}
                  >
                    Birinchi guruhni qo‘shish
                  </Button>
                )}
              </div>
            </div>
          ) : filteredGroups.length === 0 ? (
            <div className="bg-white border border-[#E7E1D8] rounded-2xl p-10 text-center shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
              <div className="w-12 h-12 rounded-2xl bg-[#F7F0E2] text-[#8A641C] flex items-center justify-center mx-auto mb-3">
                <Search className="w-5 h-5" />
              </div>
              <h2 className="text-base font-semibold text-[#1F2937]">
                Mos guruhlar topilmadi
              </h2>
              <p className="text-sm text-[#667085] max-w-md mx-auto mt-1">
                Kiritilgan qidiruv so‘zi yoki tanlangan filtrlar bo‘yicha guruh mavjud emas.
              </p>
              <div className="mt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={resetFilters}
                  leftIcon={<FilterX className="w-4 h-4" />}
                >
                  Filtrlarni tozalash
                </Button>
              </div>
            </div>
          ) : viewMode === 'table' ? (
            <div className="bg-white border border-[#E7E1D8] rounded-2xl overflow-hidden shadow-[0_1px_3px_rgba(16,24,40,0.05)]">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[920px] text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F3EEE7] border-b border-[#E7E1D8] text-[11px] font-semibold uppercase tracking-wider text-[#1F2937]">
                      <th className="py-3.5 pl-5 pr-3 w-12">№</th>
                      <th className="py-3.5 px-3">Guruh va fan</th>
                      <th className="py-3.5 px-3">Ustoz</th>
                      <th className="py-3.5 px-3">Dars jadvali va xona</th>
                      <th className="py-3.5 px-3">Sig‘im</th>
                      <th className="py-3.5 px-3">Oylik narx</th>
                      <th className="py-3.5 px-3">Holat</th>
                      <th className="py-3.5 pl-3 pr-5 text-right">Amallar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E1D8] bg-white">
                    {filteredGroups.map((group, idx) => {
                      const count = getGroupStudentCount(group);
                      const maxCap = Math.max(1, group.maxCapacity || 1);
                      const pct = Math.min(100, Math.round((count / maxCap) * 100));
                      const isOverOrFull = count >= group.maxCapacity;
                      const badge = getStatusBadgeConfig(group.status);

                      return (
                        <tr
                          key={group.id}
                          className="hover:bg-[#FCF8F5] transition-colors"
                        >
                          <td className="py-3.5 pl-5 pr-3 text-xs font-medium text-[#667085]">
                            {idx + 1}
                          </td>

                          <td className="py-3.5 px-3">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedGroupId(group.id);
                                setViewingGroup(group);
                              }}
                              className="text-left group focus:outline-none"
                            >
                              <div className="font-semibold text-sm text-[#1F2937] group-hover:text-[#6F1028] transition-colors">
                                {group.name}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                <span className="text-xs text-[#667085]">
                                  {group.subject}
                                </span>
                                {group.level && (
                                  <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#F7E9ED] text-[#6F1028]">
                                    {group.level}
                                  </span>
                                )}
                              </div>
                            </button>
                          </td>

                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-2.5">
                              <div className="w-8 h-8 rounded-full bg-[#6F1028] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                                {getInitials(group.teacherName || 'U')}
                              </div>
                              <span className="text-sm font-medium text-[#1F2937]">
                                {group.teacherName || 'Biriktirilmagan'}
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-3 text-xs text-[#667085] space-y-1">
                            <div className="flex items-center gap-1.5 text-[#1F2937] font-medium">
                              <CalendarDays className="w-3.5 h-3.5 text-[#C89B3C] shrink-0" />
                              <span>{group.scheduleDays}</span>
                            </div>
                            <div className="flex flex-wrap items-center gap-3">
                              <span className="inline-flex items-center gap-1">
                                <Clock className="w-3.5 h-3.5 text-[#667085]" />
                                {group.scheduleTime}
                              </span>
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5 text-[#667085]" />
                                {group.room}
                              </span>
                            </div>
                          </td>

                          <td className="py-3.5 px-3 min-w-[140px]">
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span className="font-semibold text-[#1F2937]">
                                {count} / {group.maxCapacity}
                              </span>
                              <span
                                className={`font-medium ${
                                  isOverOrFull
                                    ? 'text-[#C0392B]'
                                    : pct >= 80
                                      ? 'text-[#8A641C]'
                                      : 'text-[#667085]'
                                }`}
                              >
                                {pct}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full bg-[#F3EEE7] rounded-full overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${
                                  isOverOrFull
                                    ? 'bg-[#C0392B]'
                                    : pct >= 80
                                      ? 'bg-[#C89B3C]'
                                      : 'bg-[#6F1028]'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </td>

                          <td className="py-3.5 px-3">
                            <span className="text-sm font-semibold text-[#1F2937] whitespace-nowrap">
                              {formatUzs(group.monthlyFee)}
                            </span>
                          </td>

                          <td className="py-3.5 px-3">
                            <Badge variant={badge.variant} hasDot size="sm">
                              {badge.label}
                            </Badge>
                          </td>

                          <td className="py-3.5 pl-3 pr-5 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedGroupId(group.id);
                                  setViewingGroup(group);
                                }}
                                title="Batafsil ko‘rish"
                                className="p-2 rounded-lg text-[#667085] hover:text-[#6F1028] hover:bg-[#F7E9ED] transition-colors"
                              >
                                <Eye className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingGroup(group)}
                                title="Tahrirlash"
                                className="p-2 rounded-lg text-[#667085] hover:text-[#6F1028] hover:bg-[#F7E9ED] transition-colors"
                              >
                                <Edit2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleOpenDelete(group)}
                                title="O‘chirish"
                                className="p-2 rounded-lg text-[#667085] hover:text-[#C0392B] hover:bg-[#FDF2F2] transition-colors"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          ) : (
            /* Cards Grid View */
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredGroups.map((group) => {
                const count = getGroupStudentCount(group);
                const maxCap = Math.max(1, group.maxCapacity || 1);
                const pct = Math.min(100, Math.round((count / maxCap) * 100));
                const isOverOrFull = count >= group.maxCapacity;
                const badge = getStatusBadgeConfig(group.status);

                return (
                  <div
                    key={group.id}
                    className="bg-white border border-[#E7E1D8] rounded-2xl p-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)] hover:border-[#6F1028]/30 transition-colors flex flex-col justify-between gap-4"
                  >
                    <div className="space-y-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 mb-1.5">
                            <Badge variant={badge.variant} hasDot size="sm">
                              {badge.label}
                            </Badge>
                            {group.level && (
                              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium bg-[#F7E9ED] text-[#6F1028]">
                                {group.level}
                              </span>
                            )}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedGroupId(group.id);
                              setViewingGroup(group);
                            }}
                            className="text-left focus:outline-none"
                          >
                            <h3 className="text-base font-bold text-[#1F2937] hover:text-[#6F1028] transition-colors truncate">
                              {group.name}
                            </h3>
                          </button>
                          <p className="text-xs text-[#667085] mt-0.5">
                            {group.subject}
                          </p>
                        </div>

                        <div className="inline-flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setEditingGroup(group)}
                            title="Tahrirlash"
                            className="p-1.5 rounded-lg text-[#667085] hover:text-[#6F1028] hover:bg-[#F7E9ED] transition-colors"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleOpenDelete(group)}
                            title="O‘chirish"
                            className="p-1.5 rounded-lg text-[#667085] hover:text-[#C0392B] hover:bg-[#FDF2F2] transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 p-2.5 rounded-xl bg-[#F8F6F2] border border-[#E7E1D8]">
                        <div className="w-8 h-8 rounded-full bg-[#6F1028] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                          {getInitials(group.teacherName || 'U')}
                        </div>
                        <div className="min-w-0">
                          <p className="text-[11px] text-[#667085]">Mas’ul ustoz</p>
                          <p className="text-sm font-medium text-[#1F2937] truncate">
                            {group.teacherName || 'Biriktirilmagan'}
                          </p>
                        </div>
                      </div>

                      <div className="space-y-2 text-xs text-[#667085]">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[#1F2937] font-medium">
                            <CalendarDays className="w-3.5 h-3.5 text-[#C89B3C]" />
                            {group.scheduleDays}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-[#667085]" />
                            {group.scheduleTime}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-[#667085]" />
                            {group.room}
                          </span>
                          <span className="font-semibold text-[#1F2937]">
                            {formatUzs(group.monthlyFee)} / oy
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="pt-3 border-t border-[#E7E1D8] space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#667085] inline-flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-[#6F1028]" />
                          O‘quvchilar sig‘imi
                        </span>
                        <span className="font-semibold text-[#1F2937]">
                          {count} / {group.maxCapacity} ({pct}%)
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-[#F3EEE7] rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            isOverOrFull
                              ? 'bg-[#C0392B]'
                              : pct >= 80
                                ? 'bg-[#C89B3C]'
                                : 'bg-[#6F1028]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Group Details Modal */}
      {viewingGroup && (
        <Modal
          isOpen={Boolean(viewingGroup)}
          onClose={() => setViewingGroup(null)}
          title={viewingGroup.name}
          subtitle={`${viewingGroup.subject}${viewingGroup.level ? ` · ${viewingGroup.level}` : ''}`}
          icon={<BookOpen className="w-5 h-5" />}
          maxWidth="xl"
          footer={
            <div className="flex justify-end gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setViewingGroup(null)}
              >
                Yopish
              </Button>
              <Button
                type="button"
                variant="primary"
                leftIcon={<Edit2 className="w-4 h-4" />}
                onClick={() => {
                  const target = viewingGroup;
                  setViewingGroup(null);
                  setEditingGroup(target);
                }}
              >
                Tahrirlash
              </Button>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div className="p-3 rounded-xl bg-[#F8F6F2] border border-[#E7E1D8]">
                <p className="text-xs text-[#667085]">Mas’ul ustoz</p>
                <p className="font-semibold text-[#1F2937] mt-0.5">
                  {viewingGroup.teacherName || 'Biriktirilmagan'}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#F8F6F2] border border-[#E7E1D8]">
                <p className="text-xs text-[#667085]">Oylik to‘lov</p>
                <p className="font-semibold text-[#1F2937] mt-0.5">
                  {formatUzs(viewingGroup.monthlyFee)}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#F8F6F2] border border-[#E7E1D8]">
                <p className="text-xs text-[#667085]">Dars jadvali</p>
                <p className="font-semibold text-[#1F2937] mt-0.5">
                  {viewingGroup.scheduleDays} · {viewingGroup.scheduleTime}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#F8F6F2] border border-[#E7E1D8]">
                <p className="text-xs text-[#667085]">Xona va holat</p>
                <div className="flex items-center justify-between gap-2 mt-0.5">
                  <span className="font-semibold text-[#1F2937]">
                    {viewingGroup.room}
                  </span>
                  <Badge
                    variant={getStatusBadgeConfig(viewingGroup.status).variant}
                    hasDot
                    size="sm"
                  >
                    {getStatusBadgeConfig(viewingGroup.status).label}
                  </Badge>
                </div>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#667085] mb-2">
                Guruh o‘quvchilari ({viewingGroupStudents.length} / {viewingGroup.maxCapacity})
              </h4>
              {viewingGroupStudents.length === 0 ? (
                <div className="p-4 rounded-xl bg-[#F8F6F2] border border-[#E7E1D8] text-xs text-[#667085] text-center">
                  Ushbu guruhga hozircha o‘quvchi biriktirilmagan.
                </div>
              ) : (
                <div className="max-h-56 overflow-y-auto border border-[#E7E1D8] rounded-xl divide-y divide-[#E7E1D8]">
                  {viewingGroupStudents.map((student) => (
                    <div
                      key={student.id}
                      className="flex items-center justify-between px-3.5 py-2.5 text-sm bg-white"
                    >
                      <div>
                        <p className="font-medium text-[#1F2937]">
                          {student.fullName}
                        </p>
                        <p className="text-xs text-[#667085]">
                          {student.phone || 'Telefon kiritilmagan'}
                        </p>
                      </div>
                      <Badge
                        variant={
                          student.status === 'Active'
                            ? 'success'
                            : student.status === 'Trial'
                              ? 'gold'
                              : 'neutral'
                        }
                        size="sm"
                      >
                        {student.status === 'Active'
                          ? 'Faol'
                          : student.status === 'Trial'
                            ? 'Sinov'
                            : student.status}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* Edit Group Modal */}
      {editingGroup && (
        <GroupEditModal
          group={editingGroup}
          liveStudentCount={getGroupStudentCount(editingGroup)}
          teachers={teachers}
          onClose={() => setEditingGroup(null)}
          onSave={updateGroup}
        />
      )}

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={Boolean(deletingGroup)}
        onClose={handleCloseDelete}
        onConfirm={() => void handleConfirmDelete()}
        variant="danger"
        isLoading={isDeleting}
        title="Guruhni o‘chirish"
        confirmLabel="Ha, o‘chirish"
        cancelLabel="Bekor qilish"
        message={
          deletingGroup ? (
            <div className="space-y-3">
              <p>
                Siz rostdan ham{' '}
                <strong className="text-[#1F2937]">
                  «{deletingGroup.name}»
                </strong>{' '}
                guruhini o‘chirmoqchimisiz?
              </p>

              {getGroupStudentCount(deletingGroup) > 0 && (
                <div className="p-3 rounded-xl bg-[#F7F0E2] border border-[#E8D8B8] text-xs text-[#8A641C] text-left">
                  Bu guruhga hozirda{' '}
                  <strong>{getGroupStudentCount(deletingGroup)} nafar</strong>{' '}
                  faol o‘quvchi biriktirilgan. O‘quvchilar yoki davomat yozuvlari
                  bog‘langan bo‘lsa, ma’lumotlar bazasi o‘chirishga ruxsat
                  bermasligi mumkin.
                </div>
              )}

              {deleteError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-[#FDF2F2] border border-[#F5C6C2] text-xs text-[#C0392B] text-left"
                >
                  {deleteError}
                </div>
              )}
            </div>
          ) : (
            ''
          )
        }
      />
    </div>
  );
};

interface GroupEditModalProps {
  group: Group;
  liveStudentCount: number;
  teachers: ReturnType<typeof useCRM>['teachers'];
  onClose: () => void;
  onSave: (id: string, updated: Partial<Group>) => Promise<void>;
}

const GroupEditModal: React.FC<GroupEditModalProps> = ({
  group,
  liveStudentCount,
  teachers,
  onClose,
  onSave,
}) => {
  const [form, setForm] = useState<EditFormState>({
    name: group.name,
    subject: group.subject,
    level: group.level,
    teacherId: group.teacherId,
    scheduleDays: group.scheduleDays,
    scheduleTime: group.scheduleTime,
    room: group.room,
    monthlyFee: String(group.monthlyFee ?? 0),
    maxCapacity: String(group.maxCapacity ?? 15),
    status: group.status,
  });
  const [fieldErrors, setFieldErrors] = useState<EditFieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    setForm({
      name: group.name,
      subject: group.subject,
      level: group.level,
      teacherId: group.teacherId,
      scheduleDays: group.scheduleDays,
      scheduleTime: group.scheduleTime,
      room: group.room,
      monthlyFee: String(group.monthlyFee ?? 0),
      maxCapacity: String(group.maxCapacity ?? 15),
      status: group.status,
    });
    setFieldErrors({});
    setSubmitError(null);
  }, [group]);

  const updateField = <K extends keyof EditFormState>(
    field: K,
    value: EditFormState[K]
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (submitError) {
      setSubmitError(null);
    }
  };

  const teacherOptions = useMemo(() => {
    const opts = teachers.map((t) => ({
      value: t.id,
      label: `${t.fullName}${t.subjects?.length ? ` — ${t.subjects.join(', ')}` : ''}`,
    }));
    const hasCurrent = teachers.some((t) => t.id === form.teacherId);
    if (!hasCurrent && form.teacherId) {
      opts.unshift({
        value: form.teacherId,
        label: `${group.teacherName || 'Joriy ustoz'} (bazadan topilmadi)`,
      });
    }
    if (opts.length === 0) {
      opts.push({ value: '', label: 'Bazadan ustoz topilmadi' });
    }
    return opts;
  }, [teachers, form.teacherId, group.teacherName]);

  const statusOptions = useMemo(() => {
    const base = [
      { value: 'Enrolling', label: 'Qabul ochiq' },
      { value: 'Active', label: 'Faol' },
      { value: 'Completed', label: 'Yakunlangan' },
    ];
    if ((group.status as string) === 'Inactive' || form.status === 'Inactive') {
      base.push({ value: 'Inactive', label: 'Nofaol' });
    }
    return base;
  }, [group.status, form.status]);

  const validate = (): boolean => {
    const errors: EditFieldErrors = {};

    if (!form.name.trim()) {
      errors.name = 'Guruh nomini kiriting';
    } else if (form.name.trim().length > 120) {
      errors.name = 'Guruh nomi 120 ta belgidan oshmasligi kerak';
    }

    if (!form.subject.trim()) {
      errors.subject = 'Fan nomini kiriting';
    }

    if (!form.level.trim()) {
      errors.level = 'Darajani kiriting';
    }

    if (!teachers.some((t) => t.id === form.teacherId)) {
      errors.teacherId =
        teachers.length === 0
          ? 'Bazadan ustoz topilmadi'
          : 'Mavjud ustozlardan birini tanlang';
    }

    if (!form.scheduleDays.trim()) {
      errors.scheduleDays = 'Dars kunlarini kiriting';
    }

    if (!form.scheduleTime.trim()) {
      errors.scheduleTime = 'Dars vaqtini kiriting';
    }

    if (!form.room.trim()) {
      errors.room = 'Xona nomini kiriting';
    }

    const parsedFee = Number(form.monthlyFee);
    if (!form.monthlyFee.trim() || !Number.isFinite(parsedFee) || parsedFee < 0) {
      errors.monthlyFee = 'Oylik narx 0 yoki undan katta son bo‘lishi kerak';
    }

    const parsedCap = Number(form.maxCapacity);
    if (
      !form.maxCapacity.trim() ||
      !Number.isFinite(parsedCap) ||
      !Number.isInteger(parsedCap) ||
      parsedCap < 1 ||
      parsedCap > 500
    ) {
      errors.maxCapacity = 'Sig‘im 1 dan 500 gacha butun son bo‘lishi kerak';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    if (!validate()) {
      setSubmitError('Iltimos, barcha majburiy maydonlarni to‘g‘ri to‘ldiring.');
      return;
    }

    const matchedTeacher = teachers.find((t) => t.id === form.teacherId);
    if (!matchedTeacher) {
      setSubmitError('Tanlangan ustoz topilmadi.');
      return;
    }

    setIsSaving(true);
    setSubmitError(null);

    try {
      await onSave(group.id, {
        name: form.name.trim(),
        subject: form.subject.trim(),
        level: form.level.trim(),
        teacherId: matchedTeacher.id,
        teacherName: matchedTeacher.fullName,
        scheduleDays: form.scheduleDays.trim(),
        scheduleTime: form.scheduleTime.trim(),
        room: form.room.trim(),
        monthlyFee: Math.round(Number(form.monthlyFee)),
        maxCapacity: Number(form.maxCapacity),
        status: form.status as Group['status'],
      });

      showToast({
        type: 'success',
        title: 'Guruh yangilandi',
        message: `${form.name.trim()} ma’lumotlari muvaffaqiyatli saqlandi.`,
      });
      onClose();
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Guruh ma’lumotlarini yangilashda xatolik yuz berdi.';
      setSubmitError(message);
      showToast({
        type: 'error',
        title: 'Saqlashda xatolik',
        message,
      });
    } finally {
      setIsSaving(false);
    }
  };

  const parsedFeeNum = Number(form.monthlyFee);
  const formattedFeePreview =
    form.monthlyFee.trim() && Number.isFinite(parsedFeeNum) && parsedFeeNum >= 0
      ? formatUzs(parsedFeeNum)
      : '—';
  const parsedCapNum = Number(form.maxCapacity);
  const capacityBelowEnrolled =
    Number.isInteger(parsedCapNum) &&
    parsedCapNum >= 1 &&
    parsedCapNum < liveStudentCount;

  return (
    <Modal
      isOpen
      onClose={() => {
        if (!isSaving) onClose();
      }}
      title="Guruhni tahrirlash"
      subtitle={`${group.name} guruhi ma’lumotlarini yangilash`}
      icon={<Edit2 className="w-5 h-5" />}
      maxWidth="2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {submitError && (
          <div
            role="alert"
            className="flex items-start gap-3 p-3.5 rounded-xl bg-[#FDF2F2] border border-[#F5C6C2] text-[#C0392B] text-sm"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{submitError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <Input
              label="Guruh nomi"
              required
              value={form.name}
              onChange={(e) => updateField('name', e.target.value)}
              error={fieldErrors.name}
              leftIcon={<BookOpen className="w-4 h-4" />}
              disabled={isSaving}
            />
          </div>

          <Input
            label="Fan / Yo‘nalish"
            required
            value={form.subject}
            onChange={(e) => updateField('subject', e.target.value)}
            error={fieldErrors.subject}
            leftIcon={<Layers className="w-4 h-4" />}
            disabled={isSaving}
          />

          <Input
            label="Daraja"
            required
            value={form.level}
            onChange={(e) => updateField('level', e.target.value)}
            error={fieldErrors.level}
            disabled={isSaving}
          />

          <Select
            label="Mas’ul ustoz"
            required
            value={form.teacherId}
            onChange={(e) => updateField('teacherId', e.target.value)}
            options={teacherOptions}
            error={fieldErrors.teacherId}
            disabled={isSaving || teachers.length === 0}
          />

          <Select
            label="Guruh holati"
            required
            value={form.status}
            onChange={(e) =>
              updateField('status', e.target.value as GroupStatusWithLegacy)
            }
            options={statusOptions}
            disabled={isSaving}
          />
        </div>

        <div className="p-4 rounded-xl bg-[#F8F6F2] border border-[#E7E1D8] space-y-4">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <span className="text-xs font-medium text-[#667085]">
                Tezkor kun tanlash:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {DAY_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    disabled={isSaving}
                    onClick={() => updateField('scheduleDays', preset)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-colors ${
                      form.scheduleDays === preset
                        ? 'bg-[#6F1028] text-white border-[#6F1028]'
                        : 'bg-white text-[#667085] border-[#E7E1D8] hover:border-[#6F1028]/40 hover:text-[#1F2937]'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <Input
              label="Dars kunlari"
              required
              value={form.scheduleDays}
              onChange={(e) => updateField('scheduleDays', e.target.value)}
              error={fieldErrors.scheduleDays}
              leftIcon={<CalendarDays className="w-4 h-4" />}
              disabled={isSaving}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Dars vaqti"
              required
              value={form.scheduleTime}
              onChange={(e) => updateField('scheduleTime', e.target.value)}
              error={fieldErrors.scheduleTime}
              leftIcon={<Clock className="w-4 h-4" />}
              disabled={isSaving}
            />

            <Input
              label="Xona"
              required
              value={form.room}
              onChange={(e) => updateField('room', e.target.value)}
              error={fieldErrors.room}
              leftIcon={<MapPin className="w-4 h-4" />}
              disabled={isSaving}
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Input
            label="Oylik narx (so‘m)"
            required
            type="number"
            min={0}
            step={1000}
            value={form.monthlyFee}
            onChange={(e) => updateField('monthlyFee', e.target.value)}
            error={fieldErrors.monthlyFee}
            helperText={`Ko‘rinishi: ${formattedFeePreview}`}
            leftIcon={<Banknote className="w-4 h-4" />}
            disabled={isSaving}
          />

          <Input
            label="Maksimal sig‘im (o‘quvchi)"
            required
            type="number"
            min={1}
            max={500}
            step={1}
            value={form.maxCapacity}
            onChange={(e) => updateField('maxCapacity', e.target.value)}
            error={fieldErrors.maxCapacity}
            helperText={
              capacityBelowEnrolled
                ? `Diqqat: hozir guruhda ${liveStudentCount} nafar o‘quvchi bor`
                : `Hozirgi o‘quvchilar: ${liveStudentCount} nafar`
            }
            leftIcon={<Users className="w-4 h-4" />}
            disabled={isSaving}
          />
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-4 border-t border-[#E7E1D8]">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={isSaving}
          >
            Bekor qilish
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={isSaving}
            disabled={isSaving}
          >
            O‘zgarishlarni saqlash
          </Button>
        </div>
      </form>
    </Modal>
  );
};
