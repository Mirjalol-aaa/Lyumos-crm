// Supabase Edge Function: create-payme-transaction
// Generates Payme Merchant checkout parameters and records pending transaction

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.112.2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const merchantId = Deno.env.get('PAYME_MERCHANT_ID');
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
    const authHeader = req.headers.get('Authorization');

    if (!merchantId || !supabaseUrl || !serviceRoleKey || !anonKey) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Payme server konfiguratsiyasi (PAYME_MERCHANT_ID) sozlanmagan.',
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
      );
    }

    if (!authHeader) {
      return new Response(
        JSON.stringify({ success: false, error: 'Avtorizatsiya talab qilinadi.' }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 401 }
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

    const supabaseClient = createClient(supabaseUrl, serviceRoleKey);
    const { studentId, amount, academicMonth, returnUrl } = await req.json();

    if (!studentId || !amount || Number(amount) <= 0) {
      throw new Error('O‘quvchi identifikatori va musbat to‘lov summasi majburiy.');
    }

    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(studentId));
    let resolvedStudentUuid = studentId;
    if (!isUuid) {
      const { data: studentRow } = await supabaseClient
        .from('students')
        .select('id')
        .eq('code', String(studentId))
        .maybeSingle();
      if (!studentRow?.id) {
        throw new Error(`O‘quvchi bazada topilmadi: ${studentId}`);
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

    const { data: tx, error: txError } = await supabaseClient
      .from('payment_transactions')
      .insert({
        student_id: resolvedStudentUuid,
        provider: 'payme',
        amount: Math.round(Number(amount)),
        currency: 'UZS',
        academic_month: academicMonth || 'Current',
        status: 'pending',
      })
      .select()
      .single();

    if (txError) throw txError;

    const amountInTiyin = Math.round(Number(amount) * 100);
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
  } catch (err: any) {
    return new Response(
      JSON.stringify({ success: false, error: err?.message || 'Transaction error' }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      }
    );
  }
});
