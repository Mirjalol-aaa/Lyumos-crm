import React, { useState } from 'react';
import { useCRM } from '../../context/CRMContext';
import { useLMS } from '../../context/LMSContext';
import { ACADEMIC_MONTHS } from '../../constants/academic';
import { formatUzs } from '../../lib/crmUtils';
import { showToast } from '../../components/common/Toast';
import {
  CreditCard,
  CheckCircle2,
  AlertCircle,
  Clock,
  Receipt,
  Download,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import {
  initiateOnlinePayment,
  generatePdfReceipt,
} from '../../services/paymentGatewayService';

export const StudentPaymentsPage: React.FC = () => {
  const { students } = useCRM();
  const { activeStudentId } = useLMS();

  const currentStudent = students.find((s) => s.id === activeStudentId);
  const payments = currentStudent?.payments || {};

  const [selectedMonth, setSelectedMonth] = useState<string>(ACADEMIC_MONTHS[0] || 'September');
  const [selectedProvider, setSelectedProvider] = useState<'payme' | 'click'>('payme');
  const [isPayModalOpen, setIsPayModalOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  let totalPaid = 0;
  let totalDue = 0;

  if (currentStudent) {
    ACADEMIC_MONTHS.forEach((month) => {
      const p = payments[month];
      if (p) {
        if (p.status === 'Paid' || p.status === 'Discount') {
          totalPaid += p.amountPaid || currentStudent.monthlyFee || 0;
        } else if (p.status === 'Unpaid' || p.status === 'Overdue') {
          totalDue += currentStudent.monthlyFee || 0;
        }
      }
    });
  }

  const handleOpenPayModal = (month: string) => {
    setPayError(null);
    setSelectedMonth(month);
    setIsPayModalOpen(true);
  };

  const handleOnlinePay = async () => {
    if (!currentStudent || isProcessing) return;
    setIsProcessing(true);
    setPayError(null);

    try {
      const amount = currentStudent.monthlyFee;
      const res = await initiateOnlinePayment({
        studentId: currentStudent.id,
        studentName: currentStudent.fullName,
        amount,
        academicMonth: selectedMonth,
        provider: selectedProvider,
      });

      if (!res.success || !res.checkoutUrl) {
        const message =
          res.error ||
          'To‘lov tizimi hozircha sozlanmagan. To‘lovni markaz kassasi orqali amalga oshiring.';
        setPayError(message);
        showToast({
          type: 'error',
          title: 'Onlayn to‘lov boshlanmadi',
          message,
        });
        return;
      }

      // Redirect to verified server-generated checkout URL.
      // Database payment status updates ONLY after webhook verification.
      window.location.href = res.checkoutUrl;
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownloadReceipt = (month: string, p: any) => {
    if (!currentStudent) return;
    generatePdfReceipt({
      transactionId: p?.receiptNo || `TX-${Date.now().toString().slice(-6)}`,
      studentName: currentStudent.fullName,
      studentId: currentStudent.id,
      amount: p?.amountPaid || currentStudent.monthlyFee,
      currency: 'UZS',
      provider: p?.method === 'Payme / Click' ? 'payme' : 'cash',
      academicMonth: month,
      date: p?.paymentDate || new Date().toISOString().split('T')[0],
    });
  };

  if (!currentStudent) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-10">
        <div className="bg-white border border-[#E7E1D8] rounded-2xl p-8 text-center space-y-2">
          <AlertCircle className="w-8 h-8 text-[#C89B3C] mx-auto" />
          <h2 className="text-lg font-bold text-[#1F2937]">O‘quvchi profili biriktirilmagan</h2>
          <p className="text-sm text-[#667085]">
            To‘lovlaringizni ko‘rish uchun hisobingizga o‘quvchi profili ulangan bo‘lishi kerak.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 text-[#1F2937]">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#1F2937]">
            To‘lovlarim va Kvitansiyalar
          </h1>
          <p className="text-sm text-[#667085] mt-1">
            Oylik to‘lovlar holati, qarzdorlik va tasdiqlangan kvitansiyalar
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-[#E7E1D8] bg-white p-5">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#667085]">
            Oylik to‘lov
          </span>
          <div className="mt-2 text-2xl font-bold text-[#1F2937]">
            {formatUzs(currentStudent.monthlyFee)}
          </div>
          <span className="mt-1 block text-xs text-[#667085]">
            {currentStudent.groupName || 'Guruh'}
          </span>
        </div>

        <div className="rounded-2xl border border-[#BBF7D0] bg-white p-5">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#16A36A]">
            Jami to‘langan
          </span>
          <div className="mt-2 text-2xl font-bold text-[#16A36A]">
            {formatUzs(totalPaid)}
          </div>
          <span className="mt-1 block text-xs text-[#667085]">Tasdiqlangan to‘lovlar</span>
        </div>

        <div className="rounded-2xl border border-[#F5C6C2] bg-white p-5">
          <span className="text-xs font-semibold uppercase tracking-wider text-[#C0392B]">
            Qarzdorlik
          </span>
          <div className="mt-2 text-2xl font-bold text-[#C0392B]">
            {formatUzs(totalDue)}
          </div>
          <span className="mt-1 block text-xs text-[#667085]">To‘lanmagan oylar bo‘yicha</span>
        </div>
      </div>

      <div className="rounded-2xl border border-[#E7E1D8] bg-white overflow-hidden">
        <div className="border-b border-[#E7E1D8] bg-[#F3EEE7] p-4 flex items-center justify-between">
          <h3 className="text-sm font-bold text-[#1F2937] flex items-center gap-2">
            <Receipt className="h-4 w-4 text-[#6F1028]" />
            Oylik to‘lovlar ro‘yxati
          </h3>
        </div>

        <div className="divide-y divide-[#E7E1D8]">
          {ACADEMIC_MONTHS.map((month) => {
            const p = payments[month];
            const status = p?.status || 'Unpaid';
            const isPaid = status === 'Paid' || status === 'Discount';
            const isOverdue = status === 'Overdue';

            return (
              <div
                key={month}
                className="flex flex-col sm:flex-row sm:items-center justify-between p-4 gap-3 hover:bg-[#FCF8F5] transition-colors"
              >
                <div className="flex items-center gap-3.5">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl shrink-0 ${
                      isPaid
                        ? 'bg-[#ECFDF5] text-[#16A36A]'
                        : isOverdue
                          ? 'bg-[#FDF2F2] text-[#C0392B]'
                          : 'bg-[#F7F0E2] text-[#8A641C]'
                    }`}
                  >
                    {isPaid ? (
                      <CheckCircle2 className="h-5 w-5" />
                    ) : isOverdue ? (
                      <AlertCircle className="h-5 w-5" />
                    ) : (
                      <Clock className="h-5 w-5" />
                    )}
                  </div>
                  <div>
                    <h4 className="text-sm font-bold text-[#1F2937]">{month}</h4>
                    <p className="text-xs text-[#667085]">
                      {isPaid
                        ? `To‘langan: ${formatUzs(p?.amountPaid || currentStudent.monthlyFee)} · ${
                            p?.paymentDate || 'Tasdiqlangan'
                          }`
                        : isOverdue
                          ? 'Muddati o‘tgan to‘lov'
                          : 'To‘lov kutilmoqda'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center">
                  {isPaid ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleDownloadReceipt(month, p)}
                      leftIcon={<Download className="h-3.5 w-3.5" />}
                    >
                      Kvitansiya PDF
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleOpenPayModal(month)}
                      leftIcon={<CreditCard className="h-3.5 w-3.5" />}
                    >
                      Onlayn to‘lash
                    </Button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <Modal
        isOpen={isPayModalOpen}
        onClose={() => {
          if (!isProcessing) setIsPayModalOpen(false);
        }}
        title={`${selectedMonth} oyi uchun onlayn to‘lov`}
        subtitle="Server orqali tasdiqlangan Payme yoki Click to‘lovi"
        maxWidth="md"
      >
        <div className="space-y-4">
          {payError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3 rounded-xl bg-[#FDF2F2] border border-[#F5C6C2] text-xs text-[#C0392B]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{payError}</span>
            </div>
          )}

          <div className="p-4 rounded-xl bg-[#F8F6F2] border border-[#E7E1D8] flex items-center justify-between text-sm">
            <span className="text-[#667085]">To‘lov summasi:</span>
            <span className="font-bold text-[#1F2937]">
              {formatUzs(currentStudent.monthlyFee)}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {(['payme', 'click'] as const).map((provider) => (
              <button
                key={provider}
                type="button"
                disabled={isProcessing}
                onClick={() => setSelectedProvider(provider)}
                className={`p-3.5 rounded-xl border text-center font-bold text-sm uppercase transition-colors cursor-pointer ${
                  selectedProvider === provider
                    ? 'bg-[#6F1028] text-white border-[#6F1028]'
                    : 'bg-white text-[#1F2937] border-[#E7E1D8] hover:border-[#6F1028]/40'
                }`}
              >
                {provider}
              </button>
            ))}
          </div>

          <div className="flex items-start gap-2 text-xs text-[#667085] bg-[#F7F0E2] border border-[#E8D8B8] p-3 rounded-xl">
            <ShieldCheck className="w-4 h-4 text-[#8A641C] shrink-0 mt-0.5" />
            <span>
              To‘lov holati faqat {selectedProvider.toUpperCase()} serveridan tasdiqlovchi webhook kelganidan keyin bazada yangilanadi.
            </span>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-[#E7E1D8]">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsPayModalOpen(false)}
              disabled={isProcessing}
            >
              Bekor qilish
            </Button>
            <Button
              type="button"
              variant="primary"
              isLoading={isProcessing}
              onClick={() => void handleOnlinePay()}
              rightIcon={<ArrowRight className="w-4 h-4" />}
            >
              To‘lov sahifasiga o‘tish
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
