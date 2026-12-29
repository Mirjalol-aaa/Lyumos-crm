import jsPDF from 'jspdf';
import confetti from 'canvas-confetti';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { buildSafePaymentReturnBase } from '../lib/authUtils';

export type PaymentProvider = 'payme' | 'click' | 'cash';

export interface PaymentInitiateParams {
  studentId: string;
  studentName: string;
  amount: number;
  academicMonth: string;
  provider: PaymentProvider;
  note?: string;
}

export interface PaymentReceiptData {
  transactionId: string;
  studentName: string;
  studentId: string;
  amount: number;
  currency: string;
  provider: PaymentProvider;
  academicMonth: string;
  date: string;
  centerName?: string;
}

export interface VerifiedPaymentTransaction {
  id: string;
  studentId: string | null;
  provider: PaymentProvider;
  amount: number;
  currency: string;
  academicMonth: string;
  status: 'pending' | 'paid' | 'cancelled' | 'failed';
  createdAt: string;
  paidAt: string | null;
  comment: string | null;
}

/**
 * Initiates a verified server-side checkout transaction via Supabase Edge Functions.
 * Never constructs fake fallback checkout URLs or marks payments as paid client-side.
 */
export async function initiateOnlinePayment(params: PaymentInitiateParams): Promise<{
  success: boolean;
  transactionId: string;
  checkoutUrl?: string;
  error?: string;
}> {
  if (params.provider === 'cash') {
    return {
      success: false,
      transactionId: '',
      error: 'Naqd to‘lov faqat kassa/administrator orqali tasdiqlanadi.',
    };
  }

  if (!isSupabaseConfigured || !supabase) {
    return {
      success: false,
      transactionId: '',
      error: 'Supabase ulanmagan. Onlayn to‘lov uchun server konfiguratsiyasi talab qilinadi.',
    };
  }

  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    return {
      success: false,
      transactionId: '',
      error: 'To‘lov summasi 0 dan katta bo‘lishi kerak.',
    };
  }

  const returnBase = buildSafePaymentReturnBase(
    window.location.origin,
    window.location.pathname
  );
  const functionName =
    params.provider === 'payme' ? 'create-payme-transaction' : 'create-click-invoice';

  try {
    const { data, error } = await supabase.functions.invoke(functionName, {
      body: {
        studentId: params.studentId,
        amount: Math.round(params.amount),
        academicMonth: params.academicMonth,
        returnUrl: returnBase,
      },
    });

    if (error) {
      return {
        success: false,
        transactionId: '',
        error:
          error.message ||
          `${params.provider.toUpperCase()} to‘lov xizmati (Edge Function) hali faollashtirilmagan.`,
      };
    }

    if (!data?.success || !data?.checkoutUrl || !data?.transactionId) {
      return {
        success: false,
        transactionId: data?.transactionId || '',
        error:
          data?.error ||
          `${params.provider.toUpperCase()} savdogar kalitlari serverda sozlanmagan.`,
      };
    }

    return {
      success: true,
      transactionId: data.transactionId,
      checkoutUrl: data.checkoutUrl,
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Onlayn to‘lovni boshlashda tarmoq xatosi.';
    return {
      success: false,
      transactionId: '',
      error: message,
    };
  }
}

/**
 * Verifies real payment transaction status directly against Supabase `payment_transactions`.
 */
export async function verifyPaymentTransactionStatus(
  transactionId: string
): Promise<{
  verified: boolean;
  transaction: VerifiedPaymentTransaction | null;
  error?: string;
}> {
  if (!transactionId.trim()) {
    return {
      verified: false,
      transaction: null,
      error: 'Tranzaksiya identifikatori ko‘rsatilmagan.',
    };
  }

  if (!isSupabaseConfigured || !supabase) {
    return {
      verified: false,
      transaction: null,
      error: 'Supabase ulanmaganligi sababli tranzaksiyani tasdiqlab bo‘lmadi.',
    };
  }

  const { data, error } = await supabase
    .from('payment_transactions')
    .select('*')
    .eq('id', transactionId.trim())
    .maybeSingle();

  if (error) {
    return {
      verified: false,
      transaction: null,
      error: error.message || 'Tranzaksiyani tekshirishda bazadan xatolik qaytdi.',
    };
  }

  if (!data) {
    return {
      verified: false,
      transaction: null,
      error: 'Bunday tranzaksiya bazada topilmadi.',
    };
  }

  return {
    verified: data.status === 'paid',
    transaction: {
      id: data.id,
      studentId: data.student_id,
      provider: data.provider,
      amount: Number(data.amount) || 0,
      currency: data.currency || 'UZS',
      academicMonth: data.academic_month || 'Joriy oy',
      status: data.status,
      createdAt: data.created_at,
      paidAt: data.paid_at,
      comment: data.comment,
    },
  };
}

/**
 * Generates an official PDF receipt using jsPDF
 */
export function generatePdfReceipt(data: PaymentReceiptData): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a5',
  });

  doc.setFillColor(248, 246, 242);
  doc.rect(5, 5, 138, 200, 'F');

  doc.setFillColor(111, 16, 40);
  doc.rect(5, 5, 138, 22, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.setFont('helvetica', 'bold');
  doc.text('LUMOS O‘QUV MARKAZI', 74, 15, { align: 'center' });
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text('RASMIY TO‘LOV KVITANSIYASI', 74, 21, { align: 'center' });

  doc.setTextColor(31, 41, 55);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'bold');
  doc.text(`Kvitansiya №: ${data.transactionId}`, 15, 38);
  doc.setFont('helvetica', 'normal');
  doc.text(`Sana: ${data.date}`, 15, 45);
  doc.text(`To‘lov tizimi: ${data.provider.toUpperCase()}`, 15, 52);

  doc.setFillColor(232, 247, 240);
  doc.roundedRect(100, 34, 38, 10, 2, 2, 'F');
  doc.setTextColor(22, 163, 106);
  doc.setFont('helvetica', 'bold');
  doc.text('TASDIQLANGAN', 119, 41, { align: 'center' });

  doc.setDrawColor(231, 225, 216);
  doc.setLineWidth(0.5);
  doc.line(15, 60, 133, 60);

  let y = 72;
  const addRow = (label: string, value: string, isBold = false) => {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(102, 112, 133);
    doc.text(label, 15, y);

    doc.setFont('helvetica', isBold ? 'bold' : 'normal');
    doc.setTextColor(31, 41, 55);
    doc.text(value, 133, y, { align: 'right' });
    y += 9;
  };

  addRow('O‘quvchi:', data.studentName, true);
  addRow('O‘quvchi ID:', data.studentId);
  addRow('Akademik oy:', data.academicMonth);
  addRow('Valyuta:', data.currency);
  addRow(
    'To‘lov turi:',
    data.provider === 'payme'
      ? 'Payme onlayn'
      : data.provider === 'click'
        ? 'Click onlayn'
        : 'Kassa'
  );

  doc.line(15, y + 2, 133, y + 2);
  y += 12;

  doc.setFillColor(247, 240, 226);
  doc.roundedRect(15, y, 118, 18, 3, 3, 'F');
  doc.setTextColor(111, 16, 40);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('JAMI TO‘LANGAN SUMMA:', 22, y + 11);
  doc.setFontSize(13);
  doc.text(`${Math.round(data.amount).toLocaleString('uz-UZ')} so‘m`, 125, y + 12, {
    align: 'right',
  });

  doc.setTextColor(152, 162, 179);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.text(
    'Ushbu kvitansiya LUMOS CRM tizimi tomonidan tasdiqlangan tranzaksiya asosida yaratildi.',
    74,
    180,
    { align: 'center' }
  );

  doc.save(`LUMOS_Receipt_${data.transactionId}.pdf`);
}

export function fireCelebrationConfetti(): void {
  try {
    confetti({
      particleCount: 80,
      spread: 70,
      origin: { y: 0.6 },
      colors: ['#6F1028', '#C89B3C', '#16A36A', '#F7F0E2'],
    });
  } catch {
    // Ignore animation errors in headless environments
  }
}
