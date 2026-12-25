import React, { useState } from 'react';
import { AlertCircle, RefreshCw, X } from 'lucide-react';
import { useCRM } from '../../context/CRMContext';
import { LumosLoader } from './LumosLoader';

export const DataLoader: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isLoading, isInitialized, error, refreshData } = useCRM();
  const [dismissedErrorText, setDismissedErrorText] = useState<string | null>(null);

  if (isLoading && !isInitialized) {
    return <LumosLoader message="LUMOS O‘quv Markazi tizimi yuklanmoqda…" />;
  }

  if (error && !isInitialized) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-[#F8F6F2] gap-4 p-6 text-center">
        <div className="max-w-md w-full bg-white border border-[#E7E1D8] rounded-2xl p-6 shadow-sm space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#FDF2F2] text-[#C0392B] flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-[#1F2937]">Ma’lumotlarni yuklashda xatolik</h2>
          <p className="text-sm text-[#667085] leading-relaxed">{error}</p>
          <button
            type="button"
            onClick={() => void refreshData()}
            className="mx-auto px-5 py-2.5 rounded-xl bg-[#6F1028] text-white text-sm font-semibold inline-flex items-center gap-2 hover:bg-[#4A0B1B] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" /> Qayta urinish
          </button>
        </div>
      </div>
    );
  }

  const showBanner = Boolean(error) && dismissedErrorText !== error;

  return (
    <>
      {showBanner && error && (
        <div
          role="alert"
          className="fixed top-4 right-4 z-[100] max-w-sm p-3.5 rounded-2xl bg-white border border-[#F5C6C2] text-xs text-[#1F2937] shadow-lg flex items-start gap-2.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#C0392B]" />
          <div className="flex-1 space-y-1">
            <p className="font-bold text-[#C0392B]">Baza bilan ishlashda xatolik</p>
            <p className="text-[11px] text-[#667085] leading-relaxed">{error}</p>
            <button
              type="button"
              onClick={() => void refreshData()}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6F1028] hover:underline cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" /> Qayta yuklash
            </button>
          </div>
          <button
            type="button"
            aria-label="Xabarni yopish"
            onClick={() => setDismissedErrorText(error)}
            className="p-1 hover:bg-[#F3EEE7] rounded-lg text-[#98A2B3] hover:text-[#1F2937] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {children}
    </>
  );
};
