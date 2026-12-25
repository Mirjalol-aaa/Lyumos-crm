import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { formatUzs, ScheduleConflict } from '../lib/crmUtils';

export interface CrmAiSnapshot {
  totalStudents: number;
  activeStudents: number;
  teachersCount: number;
  groupsCount: number;
  paidIncome: number;
  unpaidIncome: number;
  unpaidCount: number;
  expensesTotal: number;
  netProfit: number;
  attendanceRate: number;
  conflictsCount: number;
  academicMonth: string;
}

export interface AiQueryResult {
  configured: boolean;
  answer: string | null;
  error?: string;
}

/**
 * Deterministic operational insights strictly calculated from authorized CRM data.
 * Never fabricates external predictions or unverified values.
 */
export function buildDeterministicOperationalSummary(
  snapshot: CrmAiSnapshot,
  conflicts: ScheduleConflict[]
): string[] {
  const insights: string[] = [];

  insights.push(
    `${snapshot.academicMonth} oyi bo‘yicha tasdiqlangan tushum ${formatUzs(snapshot.paidIncome)}, xarajatlar ${formatUzs(snapshot.expensesTotal)}, sof farq ${formatUzs(snapshot.netProfit)}.`
  );

  if (snapshot.unpaidCount > 0) {
    insights.push(
      `To‘lov kutilayotgan ${snapshot.unpaidCount} nafar o‘quvchi mavjud (jami ${formatUzs(snapshot.unpaidIncome)}). To‘lovlar bo‘limidan eslatma yuborish tavsiya etiladi.`
    );
  } else {
    insights.push('Joriy oy bo‘yicha faol o‘quvchilarda qarzdorlik aniqlanmadi.');
  }

  if (conflicts.length > 0) {
    insights.push(
      `Dars jadvalida ${conflicts.length} ta vaqt/xona kesishuvi aniqlandi (${conflicts[0].groupA.name} va ${conflicts[0].groupB.name}).`
    );
  }

  if (snapshot.attendanceRate > 0 && snapshot.attendanceRate < 85) {
    insights.push(
      `Umumiy davomat ko‘rsatkichi ${snapshot.attendanceRate}% — 85% me’yordan past guruhlarni ko‘rib chiqing.`
    );
  }

  return insights;
}

/**
 * Isolated AI assistant gateway via Supabase Edge Function (`ai-assistant`).
 * Requires server-side GEMINI_API_KEY; browser never holds model secrets.
 */
export async function askLumosAiAssistant(
  question: string,
  snapshot: CrmAiSnapshot
): Promise<AiQueryResult> {
  if (!question.trim()) {
    return {
      configured: false,
      answer: null,
      error: 'Savol matnini kiriting.',
    };
  }

  if (!isSupabaseConfigured || !supabase) {
    return {
      configured: false,
      answer: null,
      error: 'Supabase ulanmagan — AI yordamchisi server konfiguratsiyasini talab qiladi.',
    };
  }

  try {
    const { data, error } = await supabase.functions.invoke('ai-assistant', {
      body: {
        question: question.trim(),
        snapshot,
      },
    });

    if (error) {
      return {
        configured: false,
        answer: null,
        error:
          'AI Edge Function (`ai-assistant`) hali serverga joylashtirilmagan yoki GEMINI_API_KEY sozlanmagan.',
      };
    }

    if (!data?.success || !data?.answer) {
      return {
        configured: false,
        answer: null,
        error: data?.error || 'AI xizmati javob bera olmadi.',
      };
    }

    return {
      configured: true,
      answer: String(data.answer),
    };
  } catch (err) {
    return {
      configured: false,
      answer: null,
      error: err instanceof Error ? err.message : 'AI xizmatiga ulanib bo‘lmadi.',
    };
  }
}
