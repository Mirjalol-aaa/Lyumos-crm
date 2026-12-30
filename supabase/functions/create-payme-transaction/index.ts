// Supabase Edge Function: create-payme-transaction
// Generates Payme Merchant checkout parameters and records pending transaction

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.112.2';
import {
  ClientError,
  getCorsHeaders,
  isValidReturnUrl,
  toSafeClientError,
} from '../_shared/security.ts';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

serve(async (req) => {
  const corsHeaders = getCorsHeaders(req);

  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const merchantId = Deno.env.get('PAYME_MERCHANT_ID');
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const authHeader = req.headers.get('Authorization');

    if (!authHeader) {
      return new Response(
        JSON.stringify({ success: false, error: 'Avtorizatsiya talab qilinadi.' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 401 }
      );
    }

    if (!supabaseUrl || !serviceRoleKey || !anonKey) {
      return new Response(
        JSON.stringify({ success: false, error: 'Server konfiguratsiyasi to‘liq emas.' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
      );
    }

    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: userData, error: userErr } = await userClient.auth.getUser();
    if (userErr || !userData?.user) {
      return new Response(
        JSON.stringify({ success: false, error: 'Sessiya yaroqsiz. Qayta tizimga kiring.' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 401 }
      );
    }

    if (!merchantId) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Payme server konfiguratsiyasi (PAYME_MERCHANT_ID) sozlanmagan.',
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
      );
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      throw new ClientError('So‘rov ma’lumoti noto‘g‘ri.', 400);
    }

    const { studentId, amount, academicMonth, returnUrl } = body || {};
    const parsedAmount = Number(amount);

    if (!studentId || !Number.isFinite(parsedAmount) || parsedAmount < 1000 || parsedAmount > 500_000_000) {
      throw new ClientError('To‘lov summasi 1 000 so‘mdan 500 000 000 so‘mgacha bo‘lishi kerak.', 400);
    }

    if (returnUrl && !isValidReturnUrl(returnUrl, req)) {
      throw new ClientError('Qaytish manzili (returnUrl) ruxsat etilmagan.', 400);
    }

    const supabaseClient = createClient(supabaseUrl, serviceRoleKey);

    let resolvedStudentUuid = String(studentId).trim();
    if (!UUID_REGEX.test(resolvedStudentUuid)) {
      const { data: studentRow } = await supabaseClient
        .from('students')
        .select('id')
        .eq('code', resolvedStudentUuid)
        .maybeSingle();
      if (!studentRow?.id) {
        throw new ClientError('O‘quvchi bazada topilmadi.', 404);
      }
      resolvedStudentUuid = studentRow.id;
    }

    const { data: callerProfile } = await supabaseClient
      .from('profiles')
      .select('role, is_active, student_id, student_ids')
      .eq('id', userData.user.id)
      .maybeSingle();

    if (!callerProfile || callerProfile.is_active === false) {
      return new Response(
        JSON.stringify({ success: false, error: 'Foydalanuvchi profili faol emas.' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 403 }
      );
    }

    const isStaff = ['super_admin', 'admin', 'manager'].includes(callerProfile.role);
    const isOwnStudent = callerProfile.student_id === resolvedStudentUuid;
    const isLinkedChild =
      Array.isArray(callerProfile.student_ids) &&
      callerProfile.student_ids.includes(resolvedStudentUuid);

    if (!isStaff && !isOwnStudent && !isLinkedChild) {
      return new Response(
        JSON.stringify({ success: false, error: 'Ushbu o‘quvchi uchun to‘lov yaratishga ruxsat yo‘q.' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 403 }
      );
    }

    const cleanAmount = Math.round(parsedAmount);
    const { data: tx, error: txError } = await supabaseClient
      .from('payment_transactions')
      .insert({
        student_id: resolvedStudentUuid,
        provider: 'payme',
        amount: cleanAmount,
        currency: 'UZS',
        academic_month: String(academicMonth || 'Current').slice(0, 32),
        status: 'pending',
      })
      .select()
      .single();

    if (txError) throw txError;

    const amountInTiyin = cleanAmount * 100;
    const returnWithTx = returnUrl ? `${returnUrl}?tx=${tx.id}` : '';
    const paramsStr = `m=${merchantId};ac.transaction_id=${tx.id};ac.student_id=${resolvedStudentUuid};a=${amountInTiyin};c=${encodeURIComponent(returnWithTx)}`;
    const base64Params = btoa(paramsStr);
    const checkoutUrl = `https://checkout.paycom.uz/${base64Params}`;

    return new Response(
      JSON.stringify({
        success: true,
        transactionId: tx.id,
        checkoutUrl,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );
  } catch (err: unknown) {
    const safe = toSafeClientError(err, 'Payme tranzaksiyasini yaratishda xatolik yuz berdi.');
    return new Response(
      JSON.stringify({ success: false, error: safe.message }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: safe.status,
      }
    );
  }
});
