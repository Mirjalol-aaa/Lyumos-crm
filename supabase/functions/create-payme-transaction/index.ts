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

    if (!merchantId || !supabaseUrl || !serviceRoleKey) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Payme server konfiguratsiyasi (PAYME_MERCHANT_ID) sozlanmagan.',
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 }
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
