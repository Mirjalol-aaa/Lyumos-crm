import React from 'react';
import { LogOut, X, AlertTriangle } from 'lucide-react';
import { useLMS } from '../../context/LMSContext';

interface LogoutConfirmModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const LogoutConfirmModal: React.FC<LogoutConfirmModalProps> = ({ isOpen, onClose }) => {
  const { currentUser, logout } = useLMS();

  if (!isOpen) return null;

  const handleConfirm = () => {
    onClose();
    logout();
  };

  return (
    <div
      className="fixed inset-0 z-[999] flex items-center justify-center p-4 bg-[#1F2937]/40 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md rounded-2xl bg-white border border-[#E7E1D8] p-6 shadow-2xl space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Yopish"
          className="absolute top-4 right-4 p-2 text-[#98A2B3] hover:text-[#1F2937] rounded-xl hover:bg-[#F3EEE7] transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-start gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#FDF2F2] border border-[#F5C6C2] text-[#C0392B]">
            <LogOut className="h-6 w-6" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-[#1F2937]">Tizimdan chiqish</h3>
            <p className="mt-1 text-xs text-[#667085] leading-relaxed">
              Hurmatli{' '}
              <span className="font-semibold text-[#1F2937]">
                {currentUser?.name || 'Foydalanuvchi'}
              </span>
              , haqiqatan ham tizimdan chiqmoqchimisiz?
            </p>
          </div>
        </div>

        <div className="rounded-xl bg-[#F7F0E2] border border-[#E8D8B8] p-3.5 flex items-center gap-3 text-xs text-[#8A641C]">
          <AlertTriangle className="h-4 w-4 text-[#C89B3C] shrink-0" />
          <span>Faol sessiya yopiladi va kirish sahifasiga yo‘naltirilasiz.</span>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#E7E1D8]">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-[#E7E1D8] bg-white text-xs font-semibold text-[#1F2937] hover:bg-[#F8F6F2] transition-colors cursor-pointer"
          >
            Bekor qilish
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="px-5 py-2.5 rounded-xl bg-[#C0392B] hover:bg-[#A93226] text-white text-xs font-semibold transition-colors flex items-center gap-2 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Ha, chiqish</span>
          </button>
        </div>
      </div>
    </div>
  );
};
