import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  Mail,
  Phone,
  User,
  UserPlus,
} from 'lucide-react';
import { showToast } from '../common/Toast';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { Modal } from '../ui/Modal';
import { Select } from '../ui/Select';
import { useCRM } from '../../context/CRMContext';
import {
  checkGroupCapacity,
  cleanUzbekPhone,
  formatUzs,
  isValidUzbekPhone,
} from '../../lib/crmUtils';

export const AddStudentModal: React.FC = () => {
  const {
    isAddStudentModalOpen,
    setIsAddStudentModalOpen,
    groups,
    students,
    addStudent,
  } = useCRM();

  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState<'Male' | 'Female'>('Male');
  const [birthDate, setBirthDate] = useState('2008-05-14');
  const [phone, setPhone] = useState('+998');
  const [email, setEmail] = useState('');
  const [parentName, setParentName] = useState('');
  const [parentPhone, setParentPhone] = useState('+998');
  const [groupId, setGroupId] = useState(groups[0]?.id || '');
  const [status, setStatus] = useState<'Active' | 'Trial'>('Active');
  const [notes, setNotes] = useState('');

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isAddStudentModalOpen) return;
    setSubmitError(null);
    if (groups.length === 0) {
      setGroupId('');
      return;
    }
    if (!groupId || !groups.some((g) => g.id === groupId)) {
      setGroupId(groups[0].id);
    }
  }, [isAddStudentModalOpen, groups, groupId]);

  const selectedGroup = useMemo(
    () => groups.find((g) => g.id === groupId) || groups[0],
    [groups, groupId]
  );

  const capacityStatus = useMemo(
    () => checkGroupCapacity(selectedGroup, students, 1),
    [selectedGroup, students]
  );

  const handleClose = () => {
    if (isSubmitting) return;
    setSubmitError(null);
    setIsAddStudentModalOpen(false);
  };

  const resetForm = () => {
    setFullName('');
    setGender('Male');
    setBirthDate('2008-05-14');
    setPhone('+998');
    setEmail('');
    setParentName('');
    setParentPhone('+998');
    setStatus('Active');
    setNotes('');
    setSubmitError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setSubmitError(null);

    if (!fullName.trim()) {
      setSubmitError('O‘quvchining F.I.O.sini kiriting.');
      return;
    }

    if (!selectedGroup) {
      setSubmitError('Avval kamida bitta o‘quv guruhi yarating.');
      return;
    }

    if (!isValidUzbekPhone(phone)) {
      setSubmitError('O‘quvchi telefon raqamini to‘g‘ri kiriting (+998901234567).');
      return;
    }

    if (parentPhone.trim() && parentPhone.trim() !== '+998' && !isValidUzbekPhone(parentPhone)) {
      setSubmitError('Ota-ona telefon raqami noto‘g‘ri formatda (+998901234567).');
      return;
    }

    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setSubmitError('Email manzil formati noto‘g‘ri.');
      return;
    }

    if (!capacityStatus.ok) {
      setSubmitError(capacityStatus.message || 'Tanlangan guruh sig‘imi to‘lgan.');
      return;
    }

    setIsSubmitting(true);
    try {
      const normalizedPhone = cleanUzbekPhone(phone);
      const normalizedParentPhone =
        parentPhone.trim() && parentPhone.trim() !== '+998'
          ? cleanUzbekPhone(parentPhone)
          : normalizedPhone;

      await addStudent({
        fullName: fullName.trim(),
        avatar: '',
        birthDate: birthDate || '2008-05-14',
        gender,
        phone: normalizedPhone,
        email: email.trim().toLowerCase(),
        parentName: parentName.trim() || `${fullName.trim()}ning ota-onasi`,
        parentPhone: normalizedParentPhone,
        groupId: selectedGroup.id,
        groupName: selectedGroup.name,
        teacherId: selectedGroup.teacherId,
        teacherName: selectedGroup.teacherName,
        monthlyFee: selectedGroup.monthlyFee,
        status,
        joinedDate: new Date().toISOString().split('T')[0],
        notes: notes.trim() || undefined,
      });

      showToast({
        type: 'success',
        title: 'O‘quvchi qo‘shildi',
        message: `${fullName.trim()} — ${selectedGroup.name} guruhiga yozildi.`,
      });
      resetForm();
      setIsAddStudentModalOpen(false);
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'O‘quvchini bazaga saqlashda xatolik yuz berdi.';
      setSubmitError(msg);
      showToast({ type: 'error', title: 'Saqlash amalga oshmadi', message: msg });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isAddStudentModalOpen}
      onClose={handleClose}
      title="Yangi o‘quvchi qo‘shish"
      subtitle="O‘quvchi profili, ota-ona aloqasi va guruhga biriktirish"
      icon={<UserPlus className="w-5 h-5" />}
      maxWidth="2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {submitError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3.5 rounded-xl bg-[#FDF2F2] border border-[#F5C6C2] text-xs text-[#C0392B]"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{submitError}</span>
          </div>
        )}

        {groups.length === 0 ? (
          <div className="p-4 rounded-xl bg-[#F7F0E2] border border-[#E8D8B8] text-xs text-[#8A641C]">
            O‘quvchi qo‘shishdan oldin kamida bitta faol yoki qabul ochiq guruh yaratilishi kerak.
          </div>
        ) : !capacityStatus.ok && selectedGroup ? (
          <div className="p-3.5 rounded-xl bg-[#FDF2F2] border border-[#F5C6C2] text-xs text-[#C0392B]">
            <strong>Diqqat:</strong> {capacityStatus.message} Boshqa guruh tanlang yoki guruh sig‘imini oshiring.
          </div>
        ) : null}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <Input
              label="O‘quvchi F.I.O."
              required
              placeholder="Masalan: Azizbek Rustamov"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              leftIcon={<User className="w-4 h-4" />}
              disabled={isSubmitting}
            />
          </div>

          <Input
            label="Telefon raqami"
            required
            placeholder="+998901234567"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            leftIcon={<Phone className="w-4 h-4" />}
            disabled={isSubmitting}
          />

          <Input
            label="Email (ixtiyoriy)"
            type="email"
            placeholder="oquvchi@lumos.uz"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            leftIcon={<Mail className="w-4 h-4" />}
            disabled={isSubmitting}
          />

          <Input
            label="Tug‘ilgan sana"
            type="date"
            value={birthDate}
            onChange={(e) => setBirthDate(e.target.value)}
            leftIcon={<Calendar className="w-4 h-4" />}
            disabled={isSubmitting}
          />

          <Select
            label="Jinsi"
            value={gender}
            onChange={(e) => setGender(e.target.value as 'Male' | 'Female')}
            options={[
              { value: 'Male', label: 'O‘g‘il bola' },
              { value: 'Female', label: 'Qiz bola' },
            ]}
            disabled={isSubmitting}
          />

          <Input
            label="Ota-ona F.I.O."
            placeholder="Masalan: Jasur Rustamov"
            value={parentName}
            onChange={(e) => setParentName(e.target.value)}
            disabled={isSubmitting}
          />

          <Input
            label="Ota-ona telefoni"
            placeholder="+998901234568"
            value={parentPhone}
            onChange={(e) => setParentPhone(e.target.value)}
            leftIcon={<Phone className="w-4 h-4" />}
            disabled={isSubmitting}
          />

          <Select
            label="Biriktiriladigan guruh"
            required
            value={groupId}
            onChange={(e) => setGroupId(e.target.value)}
            options={
              groups.length > 0
                ? groups.map((g) => {
                    const cap = checkGroupCapacity(g, students, 1);
                    return {
                      value: g.id,
                      label: `${g.name} (${cap.enrolled}/${g.maxCapacity} · ${formatUzs(g.monthlyFee)})`,
                    };
                  })
                : [{ value: '', label: 'Guruh topilmadi' }]
            }
            disabled={isSubmitting || groups.length === 0}
          />

          <Select
            label="Qabul holati"
            value={status}
            onChange={(e) => setStatus(e.target.value as 'Active' | 'Trial')}
            options={[
              { value: 'Active', label: 'Faol o‘quvchi' },
              { value: 'Trial', label: 'Sinov darsi' },
            ]}
            disabled={isSubmitting}
          />
        </div>

        {selectedGroup && (
          <div className="p-3.5 rounded-xl bg-[#F8F6F2] border border-[#E7E1D8] flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[#1F2937] font-medium">
              <BookOpen className="w-3.5 h-3.5 text-[#6F1028]" />
              Ustoz: <strong>{selectedGroup.teacherName}</strong>
            </span>
            <span className="text-[#667085]">
              Oylik to‘lov: <strong className="text-[#6F1028]">{formatUzs(selectedGroup.monthlyFee)}</strong> · Bo‘sh o‘rin:{' '}
              <strong>{capacityStatus.remaining}</strong>
            </span>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-[#1F2937] mb-1.5">
            Qo‘shimcha izoh (ixtiyoriy)
          </label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            disabled={isSubmitting}
            placeholder="O‘quvchi haqida qo‘shimcha qaydlar..."
            className="w-full px-3.5 py-2 rounded-xl border border-[#E7E1D8] bg-white text-sm text-[#1F2937] placeholder:text-[#98A2B3] focus:outline-none focus:border-[#6F1028]"
          />
        </div>

        <div className="flex justify-end gap-3 pt-4 border-t border-[#E7E1D8]">
          <Button type="button" variant="outline" onClick={handleClose} disabled={isSubmitting}>
            Bekor qilish
          </Button>
          <Button
            type="submit"
            variant="primary"
            isLoading={isSubmitting}
            disabled={isSubmitting || groups.length === 0 || !capacityStatus.ok}
          >
            O‘quvchini saqlash
          </Button>
        </div>
      </form>
    </Modal>
  );
};
