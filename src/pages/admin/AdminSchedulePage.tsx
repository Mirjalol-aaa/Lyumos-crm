import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck,
  Clock,
  Edit2,
  Filter,
  MapPin,
  RefreshCw,
  Users,
} from 'lucide-react';
import { showToast } from '../../components/common/Toast';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { useCRM } from '../../context/CRMContext';
import {
  DAY_LABELS_UZ,
  DayKey,
  detectScheduleConflicts,
  parseScheduleDays,
} from '../../lib/crmUtils';
import { Group } from '../../types/crm';

type ViewMode = 'week' | 'day';

const WEEK_DAYS: { id: DayKey; label: string }[] = [
  { id: 'mon', label: 'Dushanba' },
  { id: 'tue', label: 'Seshanba' },
  { id: 'wed', label: 'Chorshanba' },
  { id: 'thu', label: 'Payshanba' },
  { id: 'fri', label: 'Juma' },
  { id: 'sat', label: 'Shanba' },
  { id: 'sun', label: 'Yakshanba' },
];

export const AdminSchedulePage: React.FC = () => {
  const {
    groups,
    teachers,
    students,
    isLoading,
    refreshData,
    updateGroup,
    setActivePage,
    setSelectedGroupId,
  } = useCRM();

  const [viewMode, setViewMode] = useState<ViewMode>('week');
  const [selectedDay, setSelectedDay] = useState<DayKey>('mon');
  const [teacherFilter, setTeacherFilter] = useState<string>('all');

  const [editingGroup, setEditingGroup] = useState<Group | null>(null);
  const [scheduleDaysInput, setScheduleDaysInput] = useState('');
  const [scheduleTimeInput, setScheduleTimeInput] = useState('');
  const [roomInput, setRoomInput] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const studentCounts = useMemo(() => {
    const map = new Map<string, number>();
    students.forEach((s) => {
      if (s.groupId && (s.status === 'Active' || s.status === 'Trial')) {
        map.set(s.groupId, (map.get(s.groupId) ?? 0) + 1);
      }
    });
    return map;
  }, [students]);

  const activeGroups = useMemo(
    () => groups.filter((g) => g.status !== 'Completed'),
    [groups]
  );

  const filteredGroups = useMemo(() => {
    if (teacherFilter === 'all') return activeGroups;
    return activeGroups.filter((g) => g.teacherId === teacherFilter);
  }, [activeGroups, teacherFilter]);

  const conflicts = useMemo(() => detectScheduleConflicts(activeGroups), [activeGroups]);

  const teacherOptions = useMemo(() => {
    const map = new Map<string, string>();
    teachers.forEach((t) => map.set(t.id, t.fullName));
    activeGroups.forEach((g) => {
      if (g.teacherId && g.teacherName && !map.has(g.teacherId)) {
        map.set(g.teacherId, g.teacherName);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [teachers, activeGroups]);

  const openScheduleEdit = (group: Group) => {
    setEditingGroup(group);
    setScheduleDaysInput(group.scheduleDays);
    setScheduleTimeInput(group.scheduleTime);
    setRoomInput(group.room);
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGroup || isSaving) return;
    if (!scheduleDaysInput.trim() || !scheduleTimeInput.trim() || !roomInput.trim()) {
      showToast({
        type: 'warning',
        title: 'Maydonlar to‘ldirilmagan',
        message: 'Kunlar, vaqt va xonani kiriting.',
      });
      return;
    }

    setIsSaving(true);
    try {
      await updateGroup(editingGroup.id, {
        scheduleDays: scheduleDaysInput.trim(),
        scheduleTime: scheduleTimeInput.trim(),
        room: roomInput.trim(),
      });
      showToast({
        type: 'success',
        title: 'Jadval yangilandi',
        message: `${editingGroup.name} dars jadvali saqlandi.`,
      });
      setEditingGroup(null);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'Xatolik',
        message: err instanceof Error ? err.message : 'Jadvalni saqlab bo‘lmadi.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const renderGroupCard = (group: Group) => {
    const count = students.length > 0 ? studentCounts.get(group.id) ?? 0 : group.currentStudentsCount;
    return (
      <div
        key={group.id}
        className="p-3.5 rounded-xl bg-[#FCF8F5] border border-[#E7E1D8] hover:border-[#6F1028]/40 transition-colors space-y-2"
      >
        <div className="flex items-start justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setSelectedGroupId(group.id);
              setActivePage('groups');
            }}
            className="text-left min-w-0 cursor-pointer"
          >
            <p className="text-xs font-bold text-[#6F1028] truncate">{group.name}</p>
            <p className="text-[11px] text-[#667085] truncate">{group.subject}</p>
          </button>

          <button
            type="button"
            title="Jadvalni tahrirlash"
            onClick={() => openScheduleEdit(group)}
            className="p-1 rounded-lg text-[#667085] hover:text-[#6F1028] hover:bg-[#F7E9ED] cursor-pointer"
          >
            <Edit2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <p className="text-xs font-semibold text-[#1F2937]">{group.teacherName}</p>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#667085]">
          <span className="inline-flex items-center gap-1">
            <Clock className="w-3 h-3 text-[#C89B3C]" />
            {group.scheduleTime}
          </span>
          <span className="inline-flex items-center gap-1">
            <MapPin className="w-3 h-3" />
            {group.room}
          </span>
        </div>

        <div className="flex items-center justify-between pt-1 border-t border-[#E7E1D8] text-[11px]">
          <span className="inline-flex items-center gap-1 text-[#667085]">
            <Users className="w-3 h-3" />
            {count} / {group.maxCapacity}
          </span>
          <Badge variant={group.status === 'Active' ? 'success' : 'gold'} size="sm">
            {group.status === 'Active' ? 'Faol' : 'Qabul'}
          </Badge>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-full bg-[#F8F6F2] text-[#1F2937] p-4 sm:p-6 lg:p-8 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#1F2937] tracking-tight">Dars jadvali</h1>
          <p className="text-sm text-[#667085] mt-1">
            Barcha faol guruhlarning haqiqiy haftalik jadvali va xona/ustoz nazorati
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex rounded-xl border border-[#E7E1D8] bg-white p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
                viewMode === 'week' ? 'bg-[#6F1028] text-white' : 'text-[#667085] hover:text-[#1F2937]'
              }`}
            >
              Haftalik
            </button>
            <button
              type="button"
              onClick={() => setViewMode('day')}
              className={`rounded-lg px-3 py-1.5 transition-colors cursor-pointer ${
                viewMode === 'day' ? 'bg-[#6F1028] text-white' : 'text-[#667085] hover:text-[#1F2937]'
              }`}
            >
              Kunlik
            </button>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={() => void refreshData()}
            disabled={isLoading}
            leftIcon={<RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />}
          >
            Yangilash
          </Button>

          <Button
            variant="primary"
            size="sm"
            onClick={() => setActivePage('attendance')}
            leftIcon={<CalendarCheck className="w-4 h-4" />}
          >
            Davomatga o‘tish
          </Button>
        </div>
      </div>

      {/* Real Conflict Detection Banner */}
      {conflicts.length > 0 && (
        <div className="bg-[#FDF2F2] border border-[#F5C6C2] rounded-2xl p-4 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-[#C0392B]">
            <AlertTriangle className="w-4 h-4" />
            <span>Jadvalda {conflicts.length} ta to‘qnashuv aniqlandi</span>
          </div>
          <ul className="space-y-1 text-xs text-[#9B2C21] pl-6 list-disc">
            {conflicts.slice(0, 5).map((c, idx) => (
              <li key={idx}>
                <strong>{DAY_LABELS_UZ[c.day]}</strong> ({c.timeOverlap}) —{' '}
                {c.type === 'room' ? `Xona «${c.resourceName}»` : `Ustoz «${c.resourceName}»`}:{' '}
                <strong>{c.groupA.name}</strong> va <strong>{c.groupB.name}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Teacher Filter */}
      <div className="bg-white border border-[#E7E1D8] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Filter className="w-4 h-4 text-[#667085]" />
          <span className="text-xs font-semibold text-[#667085]">O‘qituvchi:</span>
          <select
            aria-label="O‘qituvchi bo‘yicha jadval"
            value={teacherFilter}
            onChange={(e) => setTeacherFilter(e.target.value)}
            className="h-9 px-3 rounded-xl border border-[#E7E1D8] bg-white text-xs font-medium text-[#1F2937] focus:outline-none focus:border-[#6F1028]"
          >
            <option value="all">Barcha o‘qituvchilar ({activeGroups.length} guruh)</option>
            {teacherOptions.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>

        <span className="text-xs text-[#667085]">
          Jami faol guruhlar: <strong className="text-[#1F2937]">{filteredGroups.length}</strong>
        </span>
      </div>

      {filteredGroups.length === 0 ? (
        <div className="bg-white border border-[#E7E1D8] rounded-2xl p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-[#1F2937]">Faol dars jadvali topilmadi</p>
          <p className="text-xs text-[#667085]">
            Jadval ko‘rinishi uchun Guruhlar bo‘limida faol yoki qabul ochiq guruh yarating.
          </p>
          <Button variant="primary" size="sm" onClick={() => setActivePage('groups')}>
            Guruhlar bo‘limiga o‘tish
          </Button>
        </div>
      ) : viewMode === 'week' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {WEEK_DAYS.slice(0, 6).map((day) => {
            const dayGroups = filteredGroups.filter((g) =>
              parseScheduleDays(g.scheduleDays).includes(day.id)
            );
            return (
              <div
                key={day.id}
                className="bg-white border border-[#E7E1D8] rounded-2xl overflow-hidden flex flex-col"
              >
                <div className="px-4 py-3 bg-[#F3EEE7] border-b border-[#E7E1D8] flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#1F2937]">
                    {day.label}
                  </span>
                  <span className="text-[11px] font-semibold text-[#667085]">
                    {dayGroups.length} ta
                  </span>
                </div>
                <div className="p-3 space-y-2.5 flex-1 min-h-[160px]">
                  {dayGroups.length === 0 ? (
                    <p className="text-[11px] text-[#98A2B3] italic text-center py-6">
                      Dars belgilanmagan
                    </p>
                  ) : (
                    dayGroups.map(renderGroupCard)
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {WEEK_DAYS.map((day) => (
              <button
                key={day.id}
                type="button"
                onClick={() => setSelectedDay(day.id)}
                className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                  selectedDay === day.id
                    ? 'bg-[#6F1028] text-white border-[#6F1028]'
                    : 'bg-white text-[#667085] border-[#E7E1D8] hover:text-[#1F2937]'
                }`}
              >
                {day.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredGroups
              .filter((g) => parseScheduleDays(g.scheduleDays).includes(selectedDay))
              .map(renderGroupCard)}
          </div>
        </div>
      )}

      {/* Quick Schedule Edit Modal */}
      {editingGroup && (
        <Modal
          isOpen
          onClose={() => {
            if (!isSaving) setEditingGroup(null);
          }}
          title={`${editingGroup.name} — jadvalni tahrirlash`}
          subtitle="O‘zgarishlar guruhlar bazasiga saqlanadi"
          maxWidth="md"
        >
          <form onSubmit={handleSaveSchedule} className="space-y-4">
            <Input
              label="Dars kunlari"
              required
              value={scheduleDaysInput}
              onChange={(e) => setScheduleDaysInput(e.target.value)}
              placeholder="Du / Chor / Jum"
              disabled={isSaving}
            />
            <Input
              label="Dars vaqti"
              required
              value={scheduleTimeInput}
              onChange={(e) => setScheduleTimeInput(e.target.value)}
              placeholder="14:00 - 15:30"
              disabled={isSaving}
            />
            <Input
              label="Xona"
              required
              value={roomInput}
              onChange={(e) => setRoomInput(e.target.value)}
              placeholder="101-xona"
              disabled={isSaving}
            />
            <div className="flex justify-end gap-2 pt-3 border-t border-[#E7E1D8]">
              <Button
                type="button"
                variant="outline"
                disabled={isSaving}
                onClick={() => setEditingGroup(null)}
              >
                Bekor qilish
              </Button>
              <Button type="submit" variant="primary" isLoading={isSaving} disabled={isSaving}>
                Saqlash
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
