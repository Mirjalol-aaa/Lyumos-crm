import React, { useState } from 'react';
import { useLMS } from '../../context/LMSContext';
import { validatePasswordStrength } from '../../lib/authUtils';
import { KeyRound, Eye, EyeOff, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';

export const ForcePasswordChangeModal: React.FC = () => {
  const { currentUser, changeOwnPassword } = useLMS();
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  if (!currentUser || !currentUser.mustChangePassword) {
    return null;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    const check = validatePasswordStrength(newPassword);
    if (!check.ok) {
      setError(check.message || 'Parol talabga javob bermaydi.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Tasdiqlash paroli mos kelmadi.');
      return;
    }

    setIsSaving(true);
    try {
      const res = await changeOwnPassword(newPassword);
      if (!res.success) {
        setError(res.message || 'Parolni yangilab bo‘lmadi.');
        return;
      }
      setSuccess(true);
      setNewPassword('');
      setConfirmPassword('');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Modal
      isOpen={true}
      onClose={() => undefined}
      title="Vaqtinchalik parolni yangilang"
      icon={<KeyRound className="h-5 w-5 text-[#6F1028]" />}
      maxWidth="sm"
    >
      {success ? (
        <div className="flex items-center gap-2 rounded-xl border border-[#16A36A]/30 bg-[#E8F7F0] p-4 text-xs font-semibold text-[#16A36A]">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>Yangi parolingiz muvaffaqiyatli saqlandi!</span>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-xl border border-[#E8D8B8] bg-[#F7F0E2] p-3 text-xs text-[#6F1028]">
            Xavfsizlik uchun administrator bergan vaqtinchalik parolni shaxsiy parolingizga almashtiring.
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-[#F5C6C2] bg-[#FDF2F2] p-3 text-xs text-[#C0392B]">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-[#1F2937] mb-1">
              Yangi parol (kamida 8 belgi)
            </label>
            <div className="relative">
              <input
                type={showPass ? 'text' : 'password'}
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full h-10 pl-3 pr-10 rounded-xl border border-[#E7E1D8] bg-white text-sm text-[#1F2937] focus:border-[#6F1028] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPass((p) => !p)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#667085] cursor-pointer"
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#1F2937] mb-1">
              Yangi parolni tasdiqlang
            </label>
            <input
              type={showPass ? 'text' : 'password'}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full h-10 px-3 rounded-xl border border-[#E7E1D8] bg-white text-sm text-[#1F2937] focus:border-[#6F1028] focus:outline-none"
            />
          </div>

          <div className="flex justify-end pt-2">
            <Button type="submit" variant="primary" disabled={isSaving}>
              {isSaving ? 'Saqlanmoqda...' : 'Parolni saqlash'}
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
};
