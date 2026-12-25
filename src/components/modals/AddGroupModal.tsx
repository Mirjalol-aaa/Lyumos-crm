import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Banknote,
  BookOpen,
  CalendarDays,
  Clock,
  Layers,
  MapPin,
  Users,
} from 'lucide-react';
import { useCRM } from '../../context/CRMContext';
import { Group } from '../../types/crm';
import { showToast } from '../common/Toast';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { Select } from '../ui/Select';

interface AddGroupFormState {
  name: string;
  subject: string;
  level: string;
  teacherId: string;
  scheduleDays: string;
  scheduleTime: string;
  room: string;
  monthlyFee: string;
  maxCapacity: string;
  status: Group['status'];
}

type AddGroupFieldErrors = Partial<Record<keyof AddGroupFormState, string>>;

const DAY_PRESETS = [
  'Du / Chor / Jum',
  'Se / Pay / Shan',
  'Har kuni (Du - Shan)',
];

const STATUS_OPTIONS: { value: Group['status']; label: string }[] = [
  { value: 'Enrolling', label: 'Qabul ochiq' },
  { value: 'Active', label: 'Faol' },
  { value: 'Completed', label: 'Yakunlangan' },
];

const buildInitialForm = (defaultTeacherId = ''): AddGroupFormState => ({
  name: '',
  subject: '',
  level: 'O‘rta',
  teacherId: defaultTeacherId,
  scheduleDays: 'Du / Chor / Jum',
  scheduleTime: '14:00 - 15:30',
  room: '101-xona',
  monthlyFee: '250000',
  maxCapacity: '15',
  status: 'Enrolling',
});

const formatUzsPreview = (raw: string): string => {
  const num = Number(raw);
  if (!raw.trim() || !Number.isFinite(num) || num < 0) return '—';
  return `${new Intl.NumberFormat('uz-UZ').format(Math.round(num))} so‘m`;
};

export const AddGroupModal: React.FC = () => {
  const {
    isAddGroupModalOpen,
    setIsAddGroupModalOpen,
    teachers,
    addGroup,
    isLoading,
  } = useCRM();

  const [form, setForm] = useState<AddGroupFormState>(() =>
    buildInitialForm(teachers[0]?.id ?? '')
  );
  const [fieldErrors, setFieldErrors] = useState<AddGroupFieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Sync default teacher whenever modal opens or teachers list loads from Supabase
  useEffect(() => {
    if (!isAddGroupModalOpen) return;

    setSubmitError(null);
    setFieldErrors({});
    setForm((prev) => {
      const hasValidTeacher = teachers.some((t) => t.id === prev.teacherId);
      if (hasValidTeacher) return prev;
      return {
        ...prev,
        teacherId: teachers[0]?.id ?? '',
      };
    });
  }, [isAddGroupModalOpen, teachers]);

  const handleClose = () => {
    if (isSubmitting) return;
    setSubmitError(null);
    setFieldErrors({});
    setIsAddGroupModalOpen(false);
  };

  const updateField = <K extends keyof AddGroupFormState>(
    field: K,
    value: AddGroupFormState[K]
  ) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (submitError) {
      setSubmitError(null);
    }
  };

  const validate = (): boolean => {
    const errors: AddGroupFieldErrors = {};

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

    if (teachers.length === 0) {
      errors.teacherId = 'Bazadan birorta ustoz topilmadi';
    } else if (!teachers.some((t) => t.id === form.teacherId)) {
      errors.teacherId = 'Mavjud ustozlardan birini tanlang';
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

    const parsedCapacity = Number(form.maxCapacity);
    if (
      !form.maxCapacity.trim() ||
      !Number.isFinite(parsedCapacity) ||
      !Number.isInteger(parsedCapacity) ||
      parsedCapacity < 1 ||
      parsedCapacity > 500
    ) {
      errors.maxCapacity = 'Sig‘im 1 dan 500 gacha butun son bo‘lishi kerak';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    if (!validate()) {
      setSubmitError('Iltimos, barcha majburiy maydonlarni to‘g‘ri to‘ldiring.');
      return;
    }

    const selectedTeacher = teachers.find((t) => t.id === form.teacherId);
    if (!selectedTeacher) {
      setSubmitError('Tanlangan ustoz topilmadi. Ro‘yxatni yangilab qayta urinib ko‘ring.');
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      await addGroup({
        name: form.name.trim(),
        subject: form.subject.trim(),
        level: form.level.trim(),
        teacherId: selectedTeacher.id,
        teacherName: selectedTeacher.fullName,
        scheduleDays: form.scheduleDays.trim(),
        scheduleTime: form.scheduleTime.trim(),
        room: form.room.trim(),
        monthlyFee: Math.round(Number(form.monthlyFee)),
        maxCapacity: Number(form.maxCapacity),
        status: form.status,
      });

      showToast({
        type: 'success',
        title: 'Yangi guruh yaratildi',
        message: `${form.name.trim()} guruhi bazaga muvaffaqiyatli qo‘shildi.`,
      });

      setForm(buildInitialForm(teachers[0]?.id ?? ''));
      setFieldErrors({});
      setIsAddGroupModalOpen(false);
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : 'Guruhni saqlashda kutilmagan xatolik yuz berdi.';
      setSubmitError(message);
      showToast({
        type: 'error',
        title: 'Guruh yaratilmadi',
        message,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const teacherOptions =
    teachers.length > 0
      ? teachers.map((t) => ({
          value: t.id,
          label: `${t.fullName}${t.subjects?.length ? ` — ${t.subjects.join(', ')}` : ''}`,
        }))
      : [{ value: '', label: 'Bazadan ustoz topilmadi' }];

  return (
    <Modal
      isOpen={isAddGroupModalOpen}
      onClose={handleClose}
      title="Yangi guruh qo‘shish"
      subtitle="O‘quv guruhini tuzish, ustoz biriktirish va oylik to‘lovni belgilash"
      icon={<BookOpen className="w-5 h-5" />}
      maxWidth="2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        {teachers.length === 0 && !isLoading && (
          <div className="flex items-start gap-3 p-3.5 rounded-xl bg-[#F7F0E2] border border-[#E8D8B8] text-[#8A641C] text-sm">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#C89B3C]" />
            <div>
              <p className="font-semibold">Bazadan ustozlar topilmadi</p>
              <p className="text-xs mt-0.5 text-[#667085]">
                Yangi guruh yaratishdan oldin kamida bitta ustoz qo‘shilgan bo‘lishi kerak.
              </p>
            </div>
          </div>
        )}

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
              placeholder="Masalan: IELTS Intensive 01"
              value={form.name}
              onChange={(e) => updateField('name', e.target.value)}
              error={fieldErrors.name}
              leftIcon={<BookOpen className="w-4 h-4" />}
              disabled={isSubmitting}
            />
          </div>

          <Input
            label="Fan / Yo‘nalish"
            required
            placeholder="Masalan: Ingliz tili"
            value={form.subject}
            onChange={(e) => updateField('subject', e.target.value)}
            error={fieldErrors.subject}
            leftIcon={<Layers className="w-4 h-4" />}
            disabled={isSubmitting}
          />

          <Input
            label="Daraja"
            required
            placeholder="Masalan: B1, B2 yoki Boshlang‘ich"
            value={form.level}
            onChange={(e) => updateField('level', e.target.value)}
            error={fieldErrors.level}
            disabled={isSubmitting}
          />

          <Select
            label="Mas’ul ustoz"
            required
            value={form.teacherId}
            onChange={(e) => updateField('teacherId', e.target.value)}
            options={teacherOptions}
            error={fieldErrors.teacherId}
            disabled={isSubmitting || teachers.length === 0}
          />

          <Select
            label="Guruh holati"
            required
            value={form.status}
            onChange={(e) => updateField('status', e.target.value as Group['status'])}
            options={STATUS_OPTIONS}
            disabled={isSubmitting}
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
                    disabled={isSubmitting}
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
              placeholder="Du / Chor / Jum"
              value={form.scheduleDays}
              onChange={(e) => updateField('scheduleDays', e.target.value)}
              error={fieldErrors.scheduleDays}
              leftIcon={<CalendarDays className="w-4 h-4" />}
              disabled={isSubmitting}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Input
              label="Dars vaqti"
              required
              placeholder="14:00 - 15:30"
              value={form.scheduleTime}
              onChange={(e) => updateField('scheduleTime', e.target.value)}
              error={fieldErrors.scheduleTime}
              leftIcon={<Clock className="w-4 h-4" />}
              disabled={isSubmitting}
            />

            <Input
              label="Xona"
              required
              placeholder="101-xona"
              value={form.room}
              onChange={(e) => updateField('room', e.target.value)}
              error={fieldErrors.room}
              leftIcon={<MapPin className="w-4 h-4" />}
              disabled={isSubmitting}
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
            placeholder="250000"
            value={form.monthlyFee}
            onChange={(e) => updateField('monthlyFee', e.target.value)}
            error={fieldErrors.monthlyFee}
            helperText={`Ko‘rinishi: ${formatUzsPreview(form.monthlyFee)}`}
            leftIcon={<Banknote className="w-4 h-4" />}
            disabled={isSubmitting}
          />

          <Input
            label="Maksimal sig‘im (o‘quvchi)"
            required
            type="number"
            min={1}
            max={500}
            step={1}
            placeholder="15"
            value={form.maxCapacity}
            onChange={(e) => updateField('maxCapacity', e.target.value)}
            error={fieldErrors.maxCapacity}
            helperText="1 dan 500 gacha butun son"
            leftIcon={<Users className="w-4 h-4" />}
            disabled={isSubmitting}
          />
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3 pt-4 border-t border-[#E7E1D8]">
          <Button
            type="button"
            variant="outline"
            onClick={handleClose}
            disabled={isSubmitting}
          >
            Bekor qilish
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={isSubmitting}
            disabled={isSubmitting || teachers.length === 0}
          >
            Guruhni saqlash
          </Button>
        </div>
      </form>
    </Modal>
  );
};
