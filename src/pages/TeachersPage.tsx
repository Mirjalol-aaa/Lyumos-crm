import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit2,
  Eye,
  GraduationCap,
  Mail,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { showToast } from '../components/common/Toast';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { ConfirmDialog } from '../components/ui/ConfirmDialog';
import { Input } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { Select } from '../components/ui/Select';
import { useCRM } from '../context/CRMContext';
import { cleanUzbekPhone, formatUzs, getTeacherStats, isValidUzbekPhone } from '../lib/crmUtils';
import { Teacher } from '../types/crm';

type SortField = 'fullName' | 'groupsCount' | 'studentsCount' | 'weeklyHours' | 'attendanceRate' | 'baseSalary';

interface TeacherRow {
  teacher: Teacher;
  groupsCount: number;
  studentsCount: number;
  weeklyHours: number;
  attendanceRate: number;
  hasAttendanceData: boolean;
  assignedGroups: ReturnType<typeof getTeacherStats>['assignedGroups'];
}

interface TeacherFormState {
  fullName: string;
  subjectsText: string;
  phone: string;
  email: string;
  baseSalary: string;
  bonusPerStudent: string;
  schedule: string;
  joinedDate: string;
  status: Teacher['status'];
}

const DEFAULT_FORM: TeacherFormState = {
  fullName: '',
  subjectsText: '',
  phone: '+998',
  email: '',
  baseSalary: '4000000',
  bonusPerStudent: '25000',
  schedule: 'Du / Chor / Jum · 09:00 - 17:00',
  joinedDate: new Date().toISOString().split('T')[0],
  status: 'Active',
};

const STATUS_BADGE: Record<Teacher['status'], { label: string; variant: 'success' | 'gold' | 'danger' }> = {
  Active: { label: 'Faol', variant: 'success' },
  'On Leave': { label: 'Ta’tilda', variant: 'gold' },
  Inactive: { label: 'Nofaol', variant: 'danger' },
};

const getInitials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

export const TeachersPage: React.FC = () => {
  const {
    teachers,
    groups,
    students,
    attendanceRecords,
    isLoading,
    error,
    refreshData,
    addTeacher,
    updateTeacher,
    deleteTeacher,
    setActivePage,
    setSelectedGroupId,
  } = useCRM();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSubject, setSelectedSubject] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [sortField, setSortField] = useState<SortField>('studentsCount');
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc');
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 10;

  // Modals
  const [viewingTeacherId, setViewingTeacherId] = useState<string | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<Teacher | null>(null);
  const [deletingTeacher, setDeletingTeacher] = useState<Teacher | null>(null);

  const [form, setForm] = useState<TeacherFormState>(DEFAULT_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Build real enriched teacher rows from CRMContext
  const teacherRows = useMemo<TeacherRow[]>(() => {
    return teachers.map((teacher) => {
      const stats = getTeacherStats(teacher, groups, students, attendanceRecords);
      return {
        teacher,
        groupsCount: stats.groupsCount,
        studentsCount: stats.studentsCount,
        weeklyHours: stats.weeklyHours,
        attendanceRate: stats.attendanceRate,
        hasAttendanceData: stats.hasAttendanceData,
        assignedGroups: stats.assignedGroups,
      };
    });
  }, [teachers, groups, students, attendanceRecords]);

  const subjectOptions = useMemo(() => {
    const set = new Set<string>();
    teachers.forEach((t) => {
      t.subjects?.forEach((sub) => {
        if (sub.trim()) set.add(sub.trim());
      });
    });
    return [
      { value: 'all', label: 'Barcha fanlar' },
      ...Array.from(set)
        .sort((a, b) => a.localeCompare(b, 'uz'))
        .map((sub) => ({ value: sub, label: sub })),
    ];
  }, [teachers]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return teacherRows.filter(({ teacher }) => {
      const matchesSearch =
        !q ||
        teacher.fullName.toLowerCase().includes(q) ||
        teacher.email.toLowerCase().includes(q) ||
        teacher.phone.includes(searchQuery.trim()) ||
        teacher.subjects.some((s) => s.toLowerCase().includes(q));

      const matchesSubject =
        selectedSubject === 'all' ||
        teacher.subjects.some((s) => s.trim() === selectedSubject);

      const matchesStatus =
        selectedStatus === 'all' || teacher.status === selectedStatus;

      return matchesSearch && matchesSubject && matchesStatus;
    });
  }, [teacherRows, searchQuery, selectedSubject, selectedStatus]);

  const sortedRows = useMemo(() => {
    return [...filteredRows].sort((a, b) => {
      let cmp = 0;
      switch (sortField) {
        case 'fullName':
          cmp = a.teacher.fullName.localeCompare(b.teacher.fullName, 'uz');
          break;
        case 'groupsCount':
          cmp = a.groupsCount - b.groupsCount;
          break;
        case 'studentsCount':
          cmp = a.studentsCount - b.studentsCount;
          break;
        case 'weeklyHours':
          cmp = a.weeklyHours - b.weeklyHours;
          break;
        case 'attendanceRate':
          cmp = a.attendanceRate - b.attendanceRate;
          break;
        case 'baseSalary':
          cmp = a.teacher.baseSalary - b.teacher.baseSalary;
          break;
      }
      return sortDirection === 'asc' ? cmp : -cmp;
    });
  }, [filteredRows, sortField, sortDirection]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedRows = sortedRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const kpis = useMemo(() => {
    const totalTeachers = teachers.length;
    const activeTeachers = teachers.filter((t) => t.status === 'Active').length;
    const totalAssignedGroups = teacherRows.reduce((s, r) => s + r.groupsCount, 0);
    const totalAssignedStudents = teacherRows.reduce((s, r) => s + r.studentsCount, 0);
    const totalWeeklyHours = Math.round(teacherRows.reduce((s, r) => s + r.weeklyHours, 0) * 10) / 10;

    const withAttendance = teacherRows.filter((r) => r.hasAttendanceData);
    const avgAttendance =
      withAttendance.length > 0
        ? Math.round(
            withAttendance.reduce((s, r) => s + r.attendanceRate, 0) / withAttendance.length
          )
        : null;

    return {
      totalTeachers,
      activeTeachers,
      activePct: totalTeachers > 0 ? Math.round((activeTeachers / totalTeachers) * 100) : 0,
      totalAssignedGroups,
      totalAssignedStudents,
      totalWeeklyHours,
      avgAttendance,
    };
  }, [teachers, teacherRows]);

  const viewingRow = useMemo(
    () => teacherRows.find((r) => r.teacher.id === viewingTeacherId) || null,
    [teacherRows, viewingTeacherId]
  );

  const hasActiveFilters =
    Boolean(searchQuery.trim()) || selectedSubject !== 'all' || selectedStatus !== 'all';

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('desc');
    }
  };

  const openAddModal = () => {
    setForm(DEFAULT_FORM);
    setFormError(null);
    setIsAddModalOpen(true);
  };

  const openEditModal = (teacher: Teacher) => {
    setEditingTeacher(teacher);
    setFormError(null);
    setForm({
      fullName: teacher.fullName,
      subjectsText: teacher.subjects.join(', '),
      phone: teacher.phone || '+998',
      email: teacher.email || '',
      baseSalary: String(teacher.baseSalary ?? 0),
      bonusPerStudent: String(teacher.bonusPerStudent ?? 0),
      schedule: teacher.schedule || '',
      joinedDate: teacher.joinedDate || new Date().toISOString().split('T')[0],
      status: teacher.status,
    });
  };

  const validateAndBuildTeacherPayload = (): Omit<Teacher, 'id' | 'groupsCount' | 'studentsCount' | 'rating'> | null => {
    if (!form.fullName.trim()) {
      setFormError('O‘qituvchining F.I.O.sini kiriting.');
      return null;
    }

    const subjects = form.subjectsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (subjects.length === 0) {
      setFormError('Kamida bitta fan kiriting (masalan: Matematika).');
      return null;
    }

    if (!form.phone.trim() || !isValidUzbekPhone(form.phone)) {
      setFormError('Telefon raqamni to‘g‘ri O‘zbekiston formatida kiriting (+998901234567).');
      return null;
    }

    if (form.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
      setFormError('Email manzil formati noto‘g‘ri.');
      return null;
    }

    const baseSalary = Number(form.baseSalary);
    const bonusPerStudent = Number(form.bonusPerStudent);
    if (!Number.isFinite(baseSalary) || baseSalary < 0 || !Number.isFinite(bonusPerStudent) || bonusPerStudent < 0) {
      setFormError('Maosh va bonus summalari manfiy bo‘lmagan son bo‘lishi kerak.');
      return null;
    }

    return {
      fullName: form.fullName.trim(),
      avatar: editingTeacher?.avatar || '',
      phone: cleanUzbekPhone(form.phone),
      email: form.email.trim().toLowerCase(),
      subjects,
      baseSalary: Math.round(baseSalary),
      bonusPerStudent: Math.round(bonusPerStudent),
      joinedDate: form.joinedDate || new Date().toISOString().split('T')[0],
      schedule: form.schedule.trim() || 'Jadval guruhlar bo‘yicha',
      status: form.status,
    };
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setFormError(null);

    const payload = validateAndBuildTeacherPayload();
    if (!payload) return;

    setIsSaving(true);
    try {
      if (editingTeacher) {
        await updateTeacher(editingTeacher.id, payload);
        showToast({
          type: 'success',
          title: 'Ma’lumot yangilandi',
          message: `${payload.fullName} ma’lumotlari bazaga saqlandi.`,
        });
        setEditingTeacher(null);
      } else {
        await addTeacher(payload);
        showToast({
          type: 'success',
          title: 'O‘qituvchi qo‘shildi',
          message: `${payload.fullName} tizimga muvaffaqiyatli qo‘shildi.`,
        });
        setIsAddModalOpen(false);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Saqlashda xatolik yuz berdi.';
      setFormError(msg);
      showToast({ type: 'error', title: 'Saqlash amalga oshmadi', message: msg });
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingTeacher || isDeleting) return;
    setIsDeleting(true);
    setDeleteError(null);

    try {
      const name = deletingTeacher.fullName;
      await deleteTeacher(deletingTeacher.id);
      showToast({
        type: 'success',
        title: 'O‘qituvchi o‘chirildi',
        message: `${name} ro‘yxatdan olib tashlandi.`,
      });
      setDeletingTeacher(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'O‘chirishda xatolik yuz berdi.';
      setDeleteError(msg);
      showToast({ type: 'error', title: 'O‘chirib bo‘lmadi', message: msg });
    } finally {
      setIsDeleting(false);
    }
  };

  const renderSubjectBadge = (subject: string) => {
    const lower = subject.toLowerCase();
    if (lower.includes('matematika') || lower.includes('math')) {
      return (
        <span
          key={subject}
          className="inline-flex items-center rounded-lg bg-[#F7E9ED] border border-[#6F1028]/15 px-2 py-0.5 text-[11px] font-semibold text-[#6F1028]"
        >
          {subject}
        </span>
      );
    }
    return (
      <span
        key={subject}
        className="inline-flex items-center rounded-lg bg-[#F7F0E2] border border-[#E8D8B8] px-2 py-0.5 text-[11px] font-semibold text-[#8A641C]"
      >
        {subject}
      </span>
    );
  };

  return (
    <div className="min-h-full bg-[#F8F6F2] text-[#1F2937] p-4 sm:p-6 lg:p-8 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1F2937] tracking-tight">O‘qituvchilar</h1>
          <p className="text-sm text-[#667085] mt-1">
            Bazadagi barcha o‘qituvchilar, guruhlar soni va haqiqiy haftalik yuklama
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={() => void refreshData()}
            disabled={isLoading}
            leftIcon={<RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />}
          >
            Yangilash
          </Button>
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={openAddModal}
            leftIcon={<Plus className="w-4 h-4" />}
          >
            O‘qituvchi qo‘shish
          </Button>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div
          role="alert"
          className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-4 rounded-2xl bg-[#FDF2F2] border border-[#F5C6C2] text-[#C0392B]"
        >
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <p className="text-xs font-medium">{error}</p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void refreshData()}
            className="bg-white border-[#F5C6C2] text-[#C0392B]"
          >
            Qayta urinish
          </Button>
        </div>
      )}

      {/* Loading Skeleton */}
      {isLoading && teachers.length === 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {[1, 2, 3, 4, 5].map((n) => (
            <div
              key={n}
              className="bg-white border border-[#E7E1D8] rounded-2xl p-4 animate-pulse space-y-2.5"
            >
              <div className="h-3 w-24 bg-[#EFEAE2] rounded" />
              <div className="h-7 w-16 bg-[#E7E1D8] rounded" />
              <div className="h-3 w-28 bg-[#F3EEE7] rounded" />
            </div>
          ))}
        </div>
      ) : (
        <>
          {/* KPI Row */}
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
            <div className="bg-white border border-[#E7E1D8] rounded-2xl p-4">
              <div className="flex items-center justify-between text-[#6F1028] mb-2">
                <span className="text-[11px] font-semibold text-[#667085]">Jami ustozlar</span>
                <GraduationCap className="w-4 h-4" />
              </div>
              <p className="text-2xl font-bold text-[#1F2937]">{kpis.totalTeachers}</p>
              <p className="text-[11px] text-[#16A36A] font-medium mt-1">
                {kpis.activeTeachers} ta faol
              </p>
            </div>

            <div className="bg-white border border-[#E7E1D8] rounded-2xl p-4">
              <div className="flex items-center justify-between text-[#8A641C] mb-2">
                <span className="text-[11px] font-semibold text-[#667085]">Biriktirilgan guruh</span>
                <BookOpen className="w-4 h-4" />
              </div>
              <p className="text-2xl font-bold text-[#1F2937]">{kpis.totalAssignedGroups}</p>
              <p className="text-[11px] text-[#667085] mt-1">Haqiqiy jadvaldan</p>
            </div>

            <div className="bg-white border border-[#E7E1D8] rounded-2xl p-4">
              <div className="flex items-center justify-between text-[#6F1028] mb-2">
                <span className="text-[11px] font-semibold text-[#667085]">Jami o‘quvchilar</span>
                <Users className="w-4 h-4" />
              </div>
              <p className="text-2xl font-bold text-[#1F2937]">{kpis.totalAssignedStudents}</p>
              <p className="text-[11px] text-[#667085] mt-1">Faol va sinovdagi</p>
            </div>

            <div className="bg-white border border-[#E7E1D8] rounded-2xl p-4">
              <div className="flex items-center justify-between text-[#8A641C] mb-2">
                <span className="text-[11px] font-semibold text-[#667085]">Haftalik yuklama</span>
                <Clock className="w-4 h-4" />
              </div>
              <p className="text-2xl font-bold text-[#1F2937]">{kpis.totalWeeklyHours} s</p>
              <p className="text-[11px] text-[#667085] mt-1">Dars soatlari yig‘indisi</p>
            </div>

            <div className="bg-white border border-[#E7E1D8] rounded-2xl p-4">
              <div className="flex items-center justify-between text-[#16A36A] mb-2">
                <span className="text-[11px] font-semibold text-[#667085]">O‘rtacha davomat</span>
                <CalendarCheck className="w-4 h-4" />
              </div>
              <p className="text-2xl font-bold text-[#1F2937]">
                {kpis.avgAttendance !== null ? `${kpis.avgAttendance}%` : '—'}
              </p>
              <p className="text-[11px] text-[#667085] mt-1">
                {kpis.avgAttendance !== null ? 'Davomat yozuvlari asosida' : 'Hali yozuv yo‘q'}
              </p>
            </div>

            <div className="bg-white border border-[#E7E1D8] rounded-2xl p-4">
              <div className="flex items-center justify-between text-[#16A36A] mb-2">
                <span className="text-[11px] font-semibold text-[#667085]">Faol ulushi</span>
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <p className="text-2xl font-bold text-[#1F2937]">{kpis.activePct}%</p>
              <p className="text-[11px] text-[#667085] mt-1">Ish jarayonida</p>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="bg-white border border-[#E7E1D8] rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#667085] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="F.I.O, fan, telefon yoki email bo‘yicha qidirish..."
                className="w-full h-10 pl-10 pr-3 rounded-xl bg-white border border-[#E7E1D8] text-sm text-[#1F2937] placeholder:text-[#98A2B3] focus:outline-none focus:border-[#6F1028] focus:ring-2 focus:ring-[#6F1028]/15"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Fan bo‘yicha filtr"
                value={selectedSubject}
                onChange={(e) => {
                  setSelectedSubject(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-10 px-3 rounded-xl bg-white border border-[#E7E1D8] text-sm text-[#1F2937] focus:outline-none focus:border-[#6F1028]"
              >
                {subjectOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>

              <select
                aria-label="Holat bo‘yicha filtr"
                value={selectedStatus}
                onChange={(e) => {
                  setSelectedStatus(e.target.value);
                  setCurrentPage(1);
                }}
                className="h-10 px-3 rounded-xl bg-white border border-[#E7E1D8] text-sm text-[#1F2937] focus:outline-none focus:border-[#6F1028]"
              >
                <option value="all">Barcha holatlar</option>
                <option value="Active">Faol</option>
                <option value="On Leave">Ta’tilda</option>
                <option value="Inactive">Nofaol</option>
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedSubject('all');
                    setSelectedStatus('all');
                    setCurrentPage(1);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 h-10 rounded-xl border border-[#E7E1D8] text-xs font-semibold text-[#6F1028] hover:bg-[#F7E9ED] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Tozalash
                </button>
              )}
            </div>
          </div>

          {/* Empty State or Table */}
          {teachers.length === 0 ? (
            <div className="bg-white border border-[#E7E1D8] rounded-2xl p-10 text-center space-y-3">
              <GraduationCap className="w-10 h-10 text-[#6F1028] mx-auto" />
              <h2 className="text-base font-bold text-[#1F2937]">Bazadan o‘qituvchilar topilmadi</h2>
              <p className="text-sm text-[#667085] max-w-md mx-auto">
                Yangi o‘qituvchi qo‘shish tugmasini bosing yoki ulanishni qayta yuklang.
              </p>
              <div className="pt-2">
                <Button variant="primary" onClick={openAddModal} leftIcon={<Plus className="w-4 h-4" />}>
                  Birinchi o‘qituvchini qo‘shish
                </Button>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-[#E7E1D8] rounded-2xl overflow-hidden shadow-xs">
              <div className="px-5 py-3.5 border-b border-[#E7E1D8] flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#1F2937]">
                  O‘qituvchilar ro‘yxati ({sortedRows.length})
                </h2>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full min-w-[920px] text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F3EEE7] border-b border-[#E7E1D8] text-[11px] font-semibold uppercase tracking-wider text-[#1F2937]">
                      <th className="py-3 pl-5 pr-3 w-12">№</th>
                      <th className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => handleSort('fullName')}
                          className="inline-flex items-center gap-1 hover:text-[#6F1028] cursor-pointer"
                        >
                          F.I.O <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3">Fanlar</th>
                      <th className="py-3 px-3">Aloqa</th>
                      <th className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => handleSort('groupsCount')}
                          className="inline-flex items-center gap-1 hover:text-[#6F1028] cursor-pointer"
                        >
                          Guruhlar <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => handleSort('studentsCount')}
                          className="inline-flex items-center gap-1 hover:text-[#6F1028] cursor-pointer"
                        >
                          O‘quvchilar <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => handleSort('weeklyHours')}
                          className="inline-flex items-center gap-1 hover:text-[#6F1028] cursor-pointer"
                        >
                          Yuklama <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3">
                        <button
                          type="button"
                          onClick={() => handleSort('baseSalary')}
                          className="inline-flex items-center gap-1 hover:text-[#6F1028] cursor-pointer"
                        >
                          Oylik baza <ArrowUpDown className="w-3 h-3" />
                        </button>
                      </th>
                      <th className="py-3 px-3">Holat</th>
                      <th className="py-3 pl-3 pr-5 text-right">Amallar</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E1D8]">
                    {paginatedRows.length === 0 ? (
                      <tr>
                        <td colSpan={10} className="py-10 text-center text-sm text-[#667085]">
                          Filtr bo‘yicha o‘qituvchi topilmadi.
                        </td>
                      </tr>
                    ) : (
                      paginatedRows.map((row, idx) => {
                        const { teacher } = row;
                        const statusCfg = STATUS_BADGE[teacher.status] || {
                          label: teacher.status,
                          variant: 'neutral' as const,
                        };
                        return (
                          <tr key={teacher.id} className="hover:bg-[#FCF8F5] transition-colors">
                            <td className="py-3.5 pl-5 pr-3 text-xs text-[#667085]">
                              {(safePage - 1) * pageSize + idx + 1}
                            </td>
                            <td className="py-3.5 px-3">
                              <button
                                type="button"
                                onClick={() => setViewingTeacherId(teacher.id)}
                                className="flex items-center gap-2.5 text-left group cursor-pointer"
                              >
                                <div className="w-9 h-9 rounded-full bg-[#6F1028] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                                  {getInitials(teacher.fullName)}
                                </div>
                                <div>
                                  <p className="text-sm font-semibold text-[#1F2937] group-hover:text-[#6F1028]">
                                    {teacher.fullName}
                                  </p>
                                  <p className="text-[11px] text-[#667085]">
                                    {teacher.email || teacher.id}
                                  </p>
                                </div>
                              </button>
                            </td>
                            <td className="py-3.5 px-3">
                              <div className="flex flex-wrap gap-1">
                                {teacher.subjects.map(renderSubjectBadge)}
                              </div>
                            </td>
                            <td className="py-3.5 px-3 text-xs text-[#667085]">
                              <div className="flex items-center gap-1.5 text-[#1F2937]">
                                <Phone className="w-3.5 h-3.5 text-[#667085]" />
                                <span>{teacher.phone || '—'}</span>
                              </div>
                            </td>
                            <td className="py-3.5 px-3 text-sm font-semibold text-[#1F2937]">
                              {row.groupsCount} ta
                            </td>
                            <td className="py-3.5 px-3 text-sm font-semibold text-[#1F2937]">
                              {row.studentsCount} nafar
                            </td>
                            <td className="py-3.5 px-3 text-xs font-medium text-[#1F2937]">
                              {row.weeklyHours} soat/hafta
                            </td>
                            <td className="py-3.5 px-3 text-sm font-semibold text-[#1F2937] whitespace-nowrap">
                              {formatUzs(teacher.baseSalary)}
                            </td>
                            <td className="py-3.5 px-3">
                              <Badge variant={statusCfg.variant} hasDot size="sm">
                                {statusCfg.label}
                              </Badge>
                            </td>
                            <td className="py-3.5 pl-3 pr-5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  title="Ko‘rish"
                                  onClick={() => setViewingTeacherId(teacher.id)}
                                  className="p-2 rounded-lg text-[#667085] hover:text-[#6F1028] hover:bg-[#F7E9ED] transition-colors cursor-pointer"
                                >
                                  <Eye className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  title="Tahrirlash"
                                  onClick={() => openEditModal(teacher)}
                                  className="p-2 rounded-lg text-[#667085] hover:text-[#6F1028] hover:bg-[#F7E9ED] transition-colors cursor-pointer"
                                >
                                  <Edit2 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  title="O‘chirish"
                                  onClick={() => {
                                    setDeleteError(null);
                                    setDeletingTeacher(teacher);
                                  }}
                                  className="p-2 rounded-lg text-[#667085] hover:text-[#C0392B] hover:bg-[#FDF2F2] transition-colors cursor-pointer"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <div className="px-5 py-3 border-t border-[#E7E1D8] flex items-center justify-between text-xs text-[#667085]">
                  <span>
                    Sahifa {safePage} / {totalPages}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="p-1.5 rounded-lg border border-[#E7E1D8] disabled:opacity-40 hover:bg-[#F3EEE7] cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      className="p-1.5 rounded-lg border border-[#E7E1D8] disabled:opacity-40 hover:bg-[#F3EEE7] cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* View Teacher Modal */}
      {viewingRow && (
        <Modal
          isOpen
          onClose={() => setViewingTeacherId(null)}
          title={viewingRow.teacher.fullName}
          subtitle={`${viewingRow.teacher.subjects.join(', ')} · Haqiqiy profil va guruhlar`}
          icon={<GraduationCap className="w-5 h-5" />}
          maxWidth="2xl"
          footer={
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setViewingTeacherId(null)}>
                Yopish
              </Button>
              <Button
                variant="primary"
                leftIcon={<Edit2 className="w-4 h-4" />}
                onClick={() => {
                  const target = viewingRow.teacher;
                  setViewingTeacherId(null);
                  openEditModal(target);
                }}
              >
                Tahrirlash
              </Button>
            </div>
          }
        >
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-[#F8F6F2] border border-[#E7E1D8]">
                <p className="text-[11px] text-[#667085]">Guruhlar</p>
                <p className="text-lg font-bold text-[#1F2937]">{viewingRow.groupsCount} ta</p>
              </div>
              <div className="p-3 rounded-xl bg-[#F8F6F2] border border-[#E7E1D8]">
                <p className="text-[11px] text-[#667085]">O‘quvchilar</p>
                <p className="text-lg font-bold text-[#1F2937]">{viewingRow.studentsCount} nafar</p>
              </div>
              <div className="p-3 rounded-xl bg-[#F8F6F2] border border-[#E7E1D8]">
                <p className="text-[11px] text-[#667085]">Haftalik yuklama</p>
                <p className="text-lg font-bold text-[#1F2937]">{viewingRow.weeklyHours} soat</p>
              </div>
              <div className="p-3 rounded-xl bg-[#F8F6F2] border border-[#E7E1D8]">
                <p className="text-[11px] text-[#667085]">Davomat</p>
                <p className="text-lg font-bold text-[#1F2937]">
                  {viewingRow.hasAttendanceData ? `${viewingRow.attendanceRate}%` : '—'}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl border border-[#E7E1D8] flex items-center gap-2">
                <Phone className="w-4 h-4 text-[#6F1028]" />
                <span>{viewingRow.teacher.phone || 'Kiritilmagan'}</span>
              </div>
              <div className="p-3 rounded-xl border border-[#E7E1D8] flex items-center gap-2">
                <Mail className="w-4 h-4 text-[#C89B3C]" />
                <span>{viewingRow.teacher.email || 'Kiritilmagan'}</span>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#667085] mb-2">
                Biriktirilgan guruhlar ({viewingRow.assignedGroups.length})
              </h4>
              {viewingRow.assignedGroups.length === 0 ? (
                <div className="p-4 rounded-xl bg-[#F8F6F2] border border-[#E7E1D8] text-xs text-[#667085] text-center">
                  Ustozga hozircha guruh biriktirilmagan.
                </div>
              ) : (
                <div className="border border-[#E7E1D8] rounded-xl divide-y divide-[#E7E1D8]">
                  {viewingRow.assignedGroups.map((g) => (
                    <div
                      key={g.id}
                      className="p-3 flex items-center justify-between text-xs hover:bg-[#FCF8F5]"
                    >
                      <div>
                        <p className="font-bold text-[#1F2937]">{g.name}</p>
                        <p className="text-[#667085]">
                          {g.scheduleDays} · {g.scheduleTime} · {g.room}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setViewingTeacherId(null);
                          setSelectedGroupId(g.id);
                          setActivePage('groups');
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#F7E9ED] text-[#6F1028] font-semibold hover:bg-[#6F1028] hover:text-white transition-colors cursor-pointer"
                      >
                        Guruhga o‘tish
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* Add / Edit Teacher Modal */}
      {(isAddModalOpen || editingTeacher) && (
        <Modal
          isOpen
          onClose={() => {
            if (isSaving) return;
            setIsAddModalOpen(false);
            setEditingTeacher(null);
          }}
          title={editingTeacher ? 'O‘qituvchini tahrirlash' : 'Yangi o‘qituvchi qo‘shish'}
          subtitle="Ma’lumotlar to‘g‘ridan-to‘g‘ri Supabase bazasida saqlanadi"
          icon={<GraduationCap className="w-5 h-5" />}
          maxWidth="xl"
        >
          <form onSubmit={handleSaveForm} className="space-y-4" noValidate>
            {formError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#FDF2F2] border border-[#F5C6C2] text-xs text-[#C0392B]"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="F.I.O."
                required
                placeholder="Diyorbek Rustamov"
                value={form.fullName}
                onChange={(e) => setForm((f) => ({ ...f, fullName: e.target.value }))}
                disabled={isSaving}
              />

              <Input
                label="Fanlar (vergul bilan)"
                required
                placeholder="Matematika, Fizika"
                value={form.subjectsText}
                onChange={(e) => setForm((f) => ({ ...f, subjectsText: e.target.value }))}
                disabled={isSaving}
              />

              <Input
                label="Telefon raqami"
                required
                placeholder="+998901234567"
                value={form.phone}
                onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                disabled={isSaving}
              />

              <Input
                label="Email"
                type="email"
                placeholder="ustoz@lumos.uz"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                disabled={isSaving}
              />

              <Input
                label="Oylik asosiy maosh (so‘m)"
                type="number"
                min={0}
                step={100000}
                value={form.baseSalary}
                onChange={(e) => setForm((f) => ({ ...f, baseSalary: e.target.value }))}
                helperText={`Ko‘rinishi: ${formatUzs(Number(form.baseSalary) || 0)}`}
                disabled={isSaving}
              />

              <Input
                label="Har bir o‘quvchi uchun bonus (so‘m)"
                type="number"
                min={0}
                step={5000}
                value={form.bonusPerStudent}
                onChange={(e) => setForm((f) => ({ ...f, bonusPerStudent: e.target.value }))}
                disabled={isSaving}
              />

              <Input
                label="Ish jadvali izohi"
                value={form.schedule}
                onChange={(e) => setForm((f) => ({ ...f, schedule: e.target.value }))}
                disabled={isSaving}
              />

              <Select
                label="Holat"
                value={form.status}
                onChange={(e) =>
                  setForm((f) => ({ ...f, status: e.target.value as Teacher['status'] }))
                }
                options={[
                  { value: 'Active', label: 'Faol' },
                  { value: 'On Leave', label: 'Ta’tilda' },
                  { value: 'Inactive', label: 'Nofaol' },
                ]}
                disabled={isSaving}
              />
            </div>

            <div className="flex justify-end gap-3 pt-4 border-t border-[#E7E1D8]">
              <Button
                type="button"
                variant="outline"
                disabled={isSaving}
                onClick={() => {
                  setIsAddModalOpen(false);
                  setEditingTeacher(null);
                }}
              >
                Bekor qilish
              </Button>
              <Button type="submit" variant="primary" isLoading={isSaving} disabled={isSaving}>
                {editingTeacher ? 'O‘zgarishlarni saqlash' : 'O‘qituvchini qo‘shish'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Delete Confirm */}
      <ConfirmDialog
        isOpen={Boolean(deletingTeacher)}
        onClose={() => {
          if (!isDeleting) {
            setDeletingTeacher(null);
            setDeleteError(null);
          }
        }}
        onConfirm={() => void handleConfirmDelete()}
        variant="danger"
        isLoading={isDeleting}
        title="O‘qituvchini o‘chirish"
        confirmLabel="Ha, o‘chirish"
        cancelLabel="Bekor qilish"
        message={
          deletingTeacher ? (
            <div className="space-y-3">
              <p>
                Siz rostdan ham <strong>«{deletingTeacher.fullName}»</strong> ni tizimdan o‘chirmoqchimisiz?
              </p>
              {deleteError && (
                <div className="p-3 rounded-xl bg-[#FDF2F2] border border-[#F5C6C2] text-xs text-[#C0392B]">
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
