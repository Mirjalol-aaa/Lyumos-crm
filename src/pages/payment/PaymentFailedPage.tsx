import React, { useEffect } from 'react';
import { XCircle, RefreshCw, ArrowLeft, HelpCircle } from 'lucide-react';
import { Button } from '../../components/ui/Button';

export const PaymentFailedPage: React.FC = () => {
  const params = new URLSearchParams(
    window.location.hash.split('?')[1] || window.location.search
  );
  const reason =
    params.get('reason') ||
    'Mablag‘ yetarli emas yoki to‘lov foydalanuvchi tomonidan bekor qilindi.';

  useEffect(() => {
    document.title = 'To‘lov amalga oshmadi — LUMOS';
  }, []);

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#F8F6F2] font-sans text-[#1F2937]">
      <div className="w-full max-w-md bg-white rounded-3xl border border-[#E7E1D8] shadow-xl p-6 sm:p-8 text-center space-y-6">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FDF2F2] text-[#C0392B]">
          <XCircle className="h-9 w-9" />
        </div>

        <div>
          <span className="inline-flex items-center rounded-full bg-[#FDF2F2] px-3 py-1 text-xs font-semibold text-[#C0392B]">
            To‘lov to‘xtatildi
          </span>
          <h1 className="mt-3 text-2xl font-bold text-[#1F2937]">
            To‘lov amalga oshmadi
          </h1>
          <p className="mt-1 text-xs text-[#667085]">
            Tranzaksiya yakunlanmadi. Hisobingizdan mablag‘ yechib olinmadi.
          </p>
        </div>

        <div className="rounded-2xl bg-[#F8F6F2] p-4 border border-[#E7E1D8] text-xs text-left">
          <p className="text-[#667085] font-semibold mb-1">Sabab:</p>
          <p className="text-[#C0392B] font-medium">{reason}</p>
        </div>

        <div className="space-y-2.5">
          <Button
            variant="primary"
            size="md"
            className="w-full"
            onClick={() => window.history.back()}
            leftIcon={<RefreshCw className="h-4 w-4" />}
          >
            Qaytadan urinish
          </Button>

          <Button
            variant="outline"
            size="md"
            className="w-full"
            onClick={() => {
              window.location.hash = '#/student-portal';
            }}
            leftIcon={<ArrowLeft className="h-4 w-4" />}
          >
            Kabinetga qaytish
          </Button>
        </div>

        <div className="pt-2 border-t border-[#E7E1D8] flex items-center justify-center gap-1.5 text-[11px] text-[#98A2B3]">
          <HelpCircle className="h-3.5 w-3.5" />
          <span>Yordam uchun markaz ma’muriyatiga murojaat qiling</span>
        </div>
      </div>
    </div>
  );
};
