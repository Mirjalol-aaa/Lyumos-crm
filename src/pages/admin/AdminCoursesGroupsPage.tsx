import React, { useState, useMemo } from 'react';
import { useCRM } from '../../context/CRMContext';
import { INITIAL_COURSES } from '../../data/coursesData';
import { Course } from '../../types/admin';
import { Group } from '../../types/crm';
import { DataTable, Column } from '../../components/ui/DataTable';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader, CardContent } from '../../components/ui/Card';
import {
  BookOpen,
  Plus,
  Users,
  Clock,
  Calendar,
  Sparkles,
  Layers,
  ArrowRight,
  UserCheck,
  Building,
} from 'lucide-react';

export const AdminCoursesGroupsPage: React.FC = () => {
  const { groups, teachers, students, setIsAddGroupModalOpen } = useCRM();
  const [activeView, setActiveView] = useState<'groups' | 'courses'>('groups');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const groupsTableData = useMemo(() => {
    return groups.map(group => {
      const studentCount = students.filter(s => s.groupId === group.id).length;
      const fillPercentage = Math.round((studentCount / (group.maxCapacity || 16)) * 100);

      return {
        ...group,
        actualStudentsCount: studentCount,
        fillPercentage,
      };
    });
  }, [groups, students]);

  const groupColumns: Column<typeof groupsTableData[0]>[] = [
    {
      key: 'name',
      header: 'Guruh Nomi & Fan',
      sortable: true,
      render: (g) => (
        <div>
          <span className="font-bold text-slate-900 dark:text-white">{g.name}</span>
          <p className="text-[10px] text-slate-400">
            {g.subject} • {g.level}
          </p>
        </div>
      ),
    },
    {
      key: 'teacherName',
      header: 'Biriktirilgan Ustoz',
      sortable: true,
      render: (g) => (
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-full bg-[#FAF0F2] text-[11px] font-bold text-[#5A0B1C] dark:bg-[#5A0B1C]/20 dark:text-[#D9A62E]">
            {g.teacherName?.slice(0, 2) || 'UT'}
          </div>
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            {g.teacherName}
          </span>
        </div>
      ),
    },
    {
      key: 'scheduleTime',
      header: 'Dars Jadvali & Xona',
      render: (g) => (
        <div className="text-xs">
          <span className="font-bold text-slate-800 dark:text-slate-200">
            {g.scheduleDays}
          </span>
          <p className="text-[10px] text-slate-400">
            {g.scheduleTime} • {g.room || 'Xona 201'}
          </p>
        </div>
      ),
    },
    {
      key: 'fillPercentage',
      header: 'Sig‘im (To‘lganlik %)',
      sortable: true,
      render: (g) => (
        <div className="min-w-[120px] space-y-1">
          <div className="flex items-center justify-between text-[11px] font-bold">
            <span className="text-slate-600 dark:text-slate-400">
              {g.actualStudentsCount} / {g.maxCapacity} talaba
            </span>
            <span
              className={
                g.fillPercentage >= 95
                  ? 'text-rose-600'
                  : g.fillPercentage <= 50
                  ? 'text-amber-600'
                  : 'text-emerald-600'
              }
            >
              {g.fillPercentage}%
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F3EEE7]">
            <div
              className={`h-full rounded-full ${
                g.fillPercentage >= 95
                  ? 'bg-[#C0392B]'
                  : g.fillPercentage <= 50
                  ? 'bg-[#C89B3C]'
                  : 'bg-[#16A36A]'
              }`}
              style={{ width: `${g.fillPercentage}%` }}
            />
          </div>
        </div>
      ),
    },
    {
      key: 'monthlyFee',
      header: 'Oylik To‘lov',
      sortable: true,
      align: 'right',
      render: (g) => (
        <span className="font-mono font-bold text-[#1F2937]">
          {Number(g.monthlyFee || 0).toLocaleString('uz-UZ')} so‘m
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Holat',
      align: 'center',
      render: (g) => (
        <Badge variant={g.status === 'Active' ? 'success' : 'neutral'} hasDot>
          {g.status}
        </Badge>
      ),
    },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* Top Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded-lg border border-[#C89B3C]/30 bg-[#F7F0E2] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#8A641C]">
              Akademik Arxitektura
            </span>
            <span className="text-xs text-[#667085]">Jami {groups.length} ta guruh</span>
          </div>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#1F2937]">
            Guruhlar & Kurslar Boshqaruvi
          </h1>
          <p className="text-xs text-[#667085]">
            Kurslar katalogi, o‘quv rejalari va guruhlar sig‘imini nazorat qiling.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="primary"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => setIsAddGroupModalOpen(true)}
          >
            Yangi Guruh Ochish
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-[#E7E1D8] pb-3">
        <button
          type="button"
          onClick={() => setActiveView('groups')}
          className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-bold transition-all ${
            activeView === 'groups'
              ? 'bg-[#6F1028] text-white shadow-xs'
              : 'border border-[#E7E1D8] bg-white text-[#667085] hover:bg-[#FCF8F5] hover:text-[#1F2937]'
          }`}
        >
          Guruhlar Boshqaruvi ({groups.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveView('courses')}
          className={`cursor-pointer rounded-xl px-4 py-2 text-xs font-bold transition-all ${
            activeView === 'courses'
              ? 'bg-[#6F1028] text-white shadow-xs'
              : 'border border-[#E7E1D8] bg-white text-[#667085] hover:bg-[#FCF8F5] hover:text-[#1F2937]'
          }`}
        >
          Kurslar Katalogi & Sillabus ({INITIAL_COURSES.length})
        </button>
      </div>

      {/* View 1: Groups Data Table */}
      {activeView === 'groups' && (
        <DataTable
          data={groupsTableData}
          columns={groupColumns}
          searchPlaceholder="Guruh nomi, fan yoki ustoz bo‘yicha qidiruv..."
        />
      )}

      {/* View 2: Courses Catalog Grid */}
      {activeView === 'courses' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#E8D8B8] bg-[#F7F0E2] px-4 py-2.5 text-xs text-[#6F1028]">
            <strong>Ma’lumot uchun:</strong> Kurslar katalogi o‘quv reja shabloni sifatida ko‘rsatilmoqda; har bir yo‘nalishdagi faol guruhlar soni real CRM guruhlaridan hisoblanadi.
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {INITIAL_COURSES.map((course) => {
              const matchedActiveGroupsCount = groups.filter((g) => {
                if (g.status !== 'Active') return false;
                const subj = (g.subject || '').toLowerCase();
                const cat = (course.category || '').toLowerCase();
                const title = (course.title || '').toLowerCase();
                return (cat && subj.includes(cat)) || (subj && title.includes(subj));
              }).length;

              return (
                <Card key={course.id} isHoverable className="flex flex-col justify-between">
                  <div>
                    <CardHeader
                      title={course.title}
                      subtitle={`${course.category} • ${course.level}`}
                      action={
                        <Badge variant="gold">
                          {Number(course.pricePerMonth || 0).toLocaleString('uz-UZ')} so‘m / oy
                        </Badge>
                      }
                    />
                    <CardContent className="space-y-3">
                      <p className="text-xs leading-relaxed text-[#667085]">
                        {course.description}
                      </p>

                      <div className="rounded-xl border border-[#E7E1D8] bg-[#F8F6F2] p-3">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-[#98A2B3]">
                          O‘quv Dasturi (Sillabus):
                        </p>
                        <ul className="mt-1.5 space-y-1 text-xs text-[#1F2937]">
                          {course.syllabus.map((item, i) => (
                            <li key={i} className="flex items-center gap-1.5">
                              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#C89B3C]" />
                              <span className="truncate">{item}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </CardContent>
                  </div>

                  <div className="flex items-center justify-between border-t border-[#E7E1D8] p-4 text-xs">
                    <span className="text-[#667085]">
                      Davomiyligi: <strong className="text-[#1F2937]">{course.durationMonths} oy</strong> ({course.lessonsCount} dars)
                    </span>
                    <span className="font-bold text-[#16A36A]">
                      {matchedActiveGroupsCount} ta faol guruh
                    </span>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
