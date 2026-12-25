import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  Download,
  ArrowRight,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import {
  generatePdfReceipt,
  fireCelebrationConfetti,
  verifyPaymentTransactionStatus,
  VerifiedPaymentTransaction,
} from '../../services/paymentGatewayService';
import { formatUzs } from '../../lib/crmUtils';
import { Button } from '../../components/ui/Button';

export const PaymentSuccessPage: React.FC = () => {
  const params = new URLSearchParams(
    window.location.hash.split('?')[1] || window.location.search
  );
  const txId = params.get('tx') || params.get('transaction_param') || '';
  const studentNameParam = params.get('student') || 'O‘quvchi';

  const [loading, setLoading] = useState(true);
  const [tx, setTx] = useState<VerifiedPaymentTransaction | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const checkStatus = async () => {
    setLoading(true);
    setVerifyError(null);
    const result = await verifyPaymentTransactionStatus(txId);
    setTx(result.transaction);
    if (!result.transaction) {
      setVerifyError(result.error || 'Tranzaksiya topilmadi.');
    } else if (result.verified) {
      fireCelebrationConfetti();
    }
    setLoading(false);
  };

  useEffect(() => {
    document.title = 'To‘lov holatini tekshirish — LUMOS';
    void checkStatus();
  }, [txId]);

  const handleDownloadReceipt = () => {
    if (!tx || tx.status !== 'paid') return;
    generatePdfReceipt({
      transactionId: tx.id,
      studentName: studentNameParam,
      studentId: tx.studentId || '—',
      amount: tx.amount,
      currency: tx.currency,
      provider: tx.provider,
      academicMonth: tx.academicMonth,
      date: new Date(tx.paidAt || tx.createdAt).toLocaleString('uz-UZ'),
    });
  };

  const isPaid = tx?.status === 'paid';
  const isPending = tx?.status === 'pending';

  return (
    <div className="min-h-screen flex items-center justify-center p-4 bg-[#F8F6F2] font-sans text-[#1F2937]">
      <div className="w-full max-w-md bg-white rounded-3xl border border-[#E7E1D8] shadow-xl p-6 sm:p-8 text-center space-y-6">
        {loading ? (
          <div className="py-10 space-y-3">
            <RefreshCw className="w-8 h-8 text-[#6F1028] animate-spin mx-auto" />
            <p className="text-sm font-medium text-[#667085]">
              To‘lov holati serverdan tekshirilmoqda…
            </p>
          </div>
        ) : (
          <>
            <div
              className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl ${
                isPaid
                  ? 'bg-[#ECFDF5] text-[#16A36A]'
                  : isPending
                    ? 'bg-[#F7F0E2] text-[#8A641C]'
                    : 'bg-[#FDF2F2] text-[#C0392B]'
              }`}
            >
              {isPaid ? (
                <CheckCircle2 className="h-9 w-9" />
              ) : isPending ? (
                <Clock className="h-9 w-9" />
              ) : (
                <AlertCircle className="h-9 w-9" />
              )}
            </div>

            <div>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                  isPaid
                    ? 'bg-[#ECFDF5] text-[#16A36A]'
                    : isPending
                      ? 'bg-[#F7F0E2] text-[#8A641C]'
                      : 'bg-[#FDF2F2] text-[#C0392B]'
                }`}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                {isPaid
                  ? 'Server tomonidan tasdiqlandi'
                  : isPending
                    ? 'Webhook tasdig‘i kutilmoqda'
                    : 'Tasdiqlanmadi'}
              </span>

              <h1 className="mt-3 text-2xl font-bold text-[#1F2937]">
                {isPaid
                  ? 'To‘lov muvaffaqiyatli tasdiqlandi!'
                  : isPending
                    ? 'To‘lov hali tasdiqlanmagan'
                    : 'To‘lov tasdiqlanmadi'}
              </h1>
              <p className="mt-1 text-xs text-[#667085]">
                {verifyError
                  ? verifyError
                  : isPaid
                    ? 'Tranzaksiyangiz to‘lov tizimi tomonidan tasdiqlangan.'
                    : isPending
                      ? 'To‘lov provayderidan tasdiq kelishi bilan kvitansiya ochiladi.'
                      : tx?.comment || 'Tranzaksiya bekor qilingan yoki xatolik yuz bergan.'}
              </p>
            </div>

            {tx && (
              <div className="rounded-2xl bg-[#F8F6F2] p-4 border border-[#E7E1D8] text-xs space-y-2.5 text-left">
                <div className="flex justify-between items-center">
                  <span className="text-[#667085]">Tranzaksiya ID:</span>
                  <span className="font-mono font-semibold text-[#1F2937]">{tx.id}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[#667085]">Provayder:</span>
                  <span className="font-bold uppercase text-[#6F1028]">{tx.provider}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-[#667085]">Davr:</span>
                  <span className="font-semibold text-[#1F2937]">{tx.academicMonth}</span>
                </div>
                <div className="border-t border-[#E7E1D8] pt-2 flex justify-between items-center font-bold text-sm">
                  <span className="text-[#1F2937]">Summa:</span>
                  <span className="text-[#16A36A]">{formatUzs(tx.amount)}</span>
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              {isPaid ? (
                <Button
                  variant="primary"
                  size="md"
                  className="w-full"
                  onClick={handleDownloadReceipt}
                  leftIcon={<Download className="h-4 w-4" />}
                >
                  PDF kvitansiyani yuklab olish
                </Button>
              ) : (
                <Button
                  variant="outline"
                  size="md"
                  className="w-full"
                  onClick={() => void checkStatus()}
                  leftIcon={<RefreshCw className="h-4 w-4" />}
                >
                  Holatni qayta tekshirish
                </Button>
              )}

              <Button
                variant="secondary"
                size="md"
                className="w-full"
                onClick={() => {
                  window.location.hash = '#/student-portal';
                }}
                rightIcon={<ArrowRight className="h-4 w-4" />}
              >
                Kabinetga qaytish
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
