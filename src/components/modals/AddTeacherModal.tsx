import React, { useState } from 'react';
import { useCRM } from '../../context/CRMContext';
import { useI18n } from '../../lib/i18n';
import { showToast } from '../common/Toast';
import { cleanUzbekPhone, isValidUzbekPhone } from '../../lib/crmUtils';
import { X, GraduationCap, Sparkles, Check, Phone, Mail, DollarSign, Calendar, BookOpen } from 'lucide-react';

const COMMON_SUBJECTS = ['Matematika', 'Ingliz tili', 'Ona tili', 'Fizika', 'Kimyo', 'Biologiya', 'Tarix', 'IT & Dasturlash'];

export const AddTeacherModal: React.FC = () => {
  const { isAddTeacherModalOpen, setIsAddTeacherModalOpen, addTeacher } = useCRM();
  const { language } = useI18n();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('+998 ');
  const [email, setEmail] = useState('');
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>(['Matematika']);
  const [customSubject, setCustomSubject] = useState('');
  const [baseSalary, setBaseSalary] = useState(1200000);
  const [bonusPerStudent, setBonusPerStudent] = useState(15000);
  const [schedule, setSchedule] = useState('Dush, Chor, Juma (14:00 - 16:00)');
  const [status, setStatus] = useState<'Active' | 'On Leave'>('Active');
  const [isSuccess, setIsSuccess] = useState(false);

  if (!isAddTeacherModalOpen) return null;

  const toggleSubject = (sub: string) => {
    setSelectedSubjects(prev =>
      prev.includes(sub) ? (prev.length > 1 ? prev.filter(s => s !== sub) : prev) : [...prev, sub]
    );
  };

  const handleAddCustomSubject = () => {
    if (customSubject.trim() && !selectedSubjects.includes(customSubject.trim())) {
      setSelectedSubjects(prev => [...prev, customSubject.trim()]);
      setCustomSubject('');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim() || !phone.trim() || !isValidUzbekPhone(phone)) {
      showToast({
        type: 'warning',
        title: 'Ma’lumotlarni tekshiring',
        message: 'F.I.O. va to‘g‘ri O‘zbekiston telefon raqamini kiriting.',
      });
      return;
    }

    try {
      await addTeacher({
        fullName: fullName.trim(),
        avatar: '',
        phone: cleanUzbekPhone(phone),
        email: email.trim().toLowerCase(),
        subjects: selectedSubjects,
        baseSalary: Math.max(0, Number(baseSalary) || 0),
        bonusPerStudent: Math.max(0, Number(bonusPerStudent) || 0),
        joinedDate: new Date().toISOString().split('T')[0],
        schedule: schedule.trim() || 'Dush, Chor, Juma (14:00 - 16:00)',
        status,
      });

      setIsSuccess(true);
      showToast({
        type: 'success',
        title: 'O‘qituvchi qo‘shildi',
        message: `${fullName.trim()} bazaga saqlandi.`,
      });
      setTimeout(() => {
        setIsSuccess(false);
        setIsAddTeacherModalOpen(false);
        setFullName('');
        setPhone('+998 ');
        setEmail('');
        setSelectedSubjects(['Matematika']);
      }, 600);
    } catch (err) {
      showToast({
        type: 'error',
        title: 'O‘qituvchi saqlanmadi',
        message: err instanceof Error ? err.message : 'Bazaga saqlashda xatolik yuz berdi.',
      });
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div 
        className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200/90 dark:border-slate-800 overflow-hidden flex flex-col animate-in zoom-in-95 duration-200 max-h-[92vh]"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-5 sm:p-6 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
                {language === 'en' ? 'Add New Teacher' : language === 'ru' ? 'Добавить Преподавателя' : 'Yangi O‘qituvchi Qo‘shish'}
              </h2>
              <p className="text-[11px] text-slate-500">
                {language === 'en' ? 'Register instructor, subjects & salary terms' : language === 'ru' ? 'Регистрация преподавателя и условия оплаты' : 'O‘qituvchi ma’lumotlari va dars shartlarini kiriting'}
              </p>
            </div>
          </div>
          <button 
            type="button" 
            onClick={() => setIsAddTeacherModalOpen(false)} 
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 overflow-y-auto scrollbar-thin text-xs">
          {/* Full Name */}
          <div>
            <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
              {language === 'en' ? 'Full Name *' : language === 'ru' ? 'Ф.И.О Преподавателя *' : 'O‘qituvchi F.I.SH *'}
            </label>
            <input 
              type="text" 
              required
              value={fullName}
              onChange={e => setFullName(e.target.value)}
              placeholder={language === 'en' ? 'e.g. Hasanboy Abdullayev' : 'Masalan: Hasanboy Abdullayev'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          {/* Phone & Email */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                {language === 'en' ? 'Phone Number *' : language === 'ru' ? 'Номер телефона *' : 'Telefon raqami *'}
              </label>
              <input 
                type="text" 
                required
                value={phone}
                onChange={e => setPhone(e.target.value)}
                placeholder="+998 90 123-45-67"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                Email
              </label>
              <input 
                type="email" 
                value={email}
                onChange={e => setEmail(e.target.value)}
                placeholder="ustoz@lumos.uz"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-medium focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>

          {/* Subjects selection */}
          <div>
            <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1.5">
              {language === 'en' ? 'Teaching Subjects' : language === 'ru' ? 'Преподаваемые предметы' : 'Dars beradigan fani / yo‘nalishi'}
            </label>
            <div className="flex flex-wrap gap-1.5 mb-2">
              {COMMON_SUBJECTS.map((sub) => {
                const active = selectedSubjects.includes(sub);
                return (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => toggleSubject(sub)}
                    className={`px-3 py-1.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                      active
                        ? 'bg-amber-500 text-slate-950 font-black shadow-xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {sub} {active && '✓'}
                  </button>
                );
              })}
            </div>
            <div className="flex gap-2">
              <input 
                type="text" 
                value={customSubject}
                onChange={e => setCustomSubject(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddCustomSubject(); } }}
                placeholder={language === 'en' ? 'Add custom subject...' : 'Boshqa fan qo‘shish...'}
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white text-xs"
              />
              <button
                type="button"
                onClick={handleAddCustomSubject}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold"
              >
                +
              </button>
            </div>
          </div>

          {/* Salary & Bonus */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                {language === 'en' ? 'Base Monthly Salary (so‘m)' : language === 'ru' ? 'Базовая ставка (сум)' : 'Asosiy oylik maosh (so‘m)'}
              </label>
              <input 
                type="number" 
                step="50000"
                value={baseSalary}
                onChange={e => setBaseSalary(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
              />
            </div>
            <div>
              <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
                {language === 'en' ? 'Bonus Per Student (so‘m)' : language === 'ru' ? 'Бонус за ученика (сум)' : 'Har bir o‘quvchiga bonus (so‘m)'}
              </label>
              <input 
                type="number" 
                step="5000"
                value={bonusPerStudent}
                onChange={e => setBonusPerStudent(Number(e.target.value))}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white font-bold"
              />
            </div>
          </div>

          {/* Schedule */}
          <div>
            <label className="font-bold text-slate-700 dark:text-slate-300 block mb-1">
              {language === 'en' ? 'Teaching Schedule' : language === 'ru' ? 'График занятий' : 'Dars kunlari va vaqti'}
            </label>
            <input 
              type="text" 
              value={schedule}
              onChange={e => setSchedule(e.target.value)}
              placeholder="Masalan: Sesh, Pay, Shan (15:30 - 17:30)"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white"
            />
          </div>

          {/* Status */}
          <div className="flex items-center gap-4 pt-1">
            <span className="font-bold text-slate-700 dark:text-slate-300">
              {language === 'en' ? 'Status:' : language === 'ru' ? 'Статус:' : 'Holati:'}
            </span>
            <label className="flex items-center gap-2 cursor-pointer">
              <input 
                type="radio" 
                name="status" 
                checked={status === 'Active'} 
                onChange={() => setStatus('Active')}
                className="text-amber-500 focus:ring-amber-500"
              />
              <span className="font-bold text-emerald-600 dark:text-emerald-400">
                {language === 'en' ? 'Active' : language === 'ru' ? 'Активный' : 'Faol'}
              </span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input 
                type="radio" 
                name="status" 
                checked={status === 'On Leave'} 
                onChange={() => setStatus('On Leave')}
                className="text-amber-500 focus:ring-amber-500"
              />
              <span className="font-medium text-slate-500">
                {language === 'en' ? 'On Leave' : language === 'ru' ? 'В отпуске' : 'Ta’tilda'}
              </span>
            </label>
          </div>

          {isSuccess && (
            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950 p-3 text-center text-xs font-black text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 animate-in fade-in">
              🎉 {language === 'en' ? 'Teacher successfully added!' : language === 'ru' ? 'Преподаватель успешно добавлен!' : 'O‘qituvchi muvaffaqiyatli ro‘yxatdan o‘tkazildi!'}
            </div>
          )}

          {/* Footer Buttons */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
            <button 
              type="button" 
              onClick={() => setIsAddTeacherModalOpen(false)} 
              className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 font-bold transition-all cursor-pointer"
            >
              {language === 'en' ? 'Cancel' : language === 'ru' ? 'Отмена' : 'Bekor qilish'}
            </button>
            <button 
              type="submit" 
              disabled={isSuccess}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-slate-950 font-black shadow-md shadow-amber-500/20 flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" /> 
              <span>{language === 'en' ? 'Save Teacher' : language === 'ru' ? 'Сохранить' : 'O‘qituvchini Saqlash'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
