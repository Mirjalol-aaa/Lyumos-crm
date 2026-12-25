// Supabase Edge Function: create-click-invoice
// Generates Click Merchant invoice and checkout URL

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
    const serviceId = Deno.env.get('CLICK_SERVICE_ID');
    const merchantId = Deno.env.get('CLICK_MERCHANT_ID');
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

    if (!serviceId || !merchantId || !supabaseUrl || !serviceRoleKey) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Click server konfiguratsiyasi (CLICK_SERVICE_ID / CLICK_MERCHANT_ID) sozlanmagan.',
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
        provider: 'click',
        amount: Math.round(Number(amount)),
        currency: 'UZS',
        academic_month: academicMonth || 'Current',
        status: 'pending',
      })
      .select()
      .single();

    if (txError) throw txError;

    const callback = returnUrl ? `${returnUrl}?tx=${tx.id}` : '';
    const clickUrl = `https://my.click.uz/services/pay?service_id=${serviceId}&merchant_id=${merchantId}&amount=${Math.round(Number(amount))}&transaction_param=${tx.id}&return_url=${encodeURIComponent(callback)}`;

    return new Response(
      JSON.stringify({
        success: true,
        transactionId: tx.id,
        checkoutUrl: clickUrl,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      }
    );
  } catch (err: any) {
    return new Response(
      JSON.stringify({ success: false, error: err?.message || 'Invoice error' }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 400,
      }
    );
  }
});
