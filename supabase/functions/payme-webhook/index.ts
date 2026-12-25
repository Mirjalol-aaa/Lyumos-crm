// Supabase Edge Function: payme-webhook
// Implements Payme JSON-RPC 2.0 Merchant API protocol with fail-closed Basic Auth

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.112.2';

const ERROR_INTERNAL = { code: -32400, message: 'Internal system error' };
const ERROR_INSUFFICIENT_PRIVILEGE = { code: -32504, message: 'Insufficient privilege' };
const ERROR_INVALID_AMOUNT = { code: -31001, message: 'Invalid amount' };
const ERROR_TRANSACTION_NOT_FOUND = { code: -31003, message: 'Transaction not found' };

serve(async (req) => {
  const secretKey = Deno.env.get('PAYME_SECRET_KEY');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!secretKey || !supabaseUrl || !serviceRoleKey) {
    return jsonRpcError(null, ERROR_INTERNAL);
  }

  const authHeader = req.headers.get('Authorization') || '';
  const expectedAuth = `Basic ${btoa(`Paycom:${secretKey}`)}`;

  if (authHeader !== expectedAuth) {
    return jsonRpcError(null, ERROR_INSUFFICIENT_PRIVILEGE);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);

  let body: any;
  try {
    body = await req.json();
  } catch {
    return jsonRpcError(null, ERROR_INTERNAL);
  }

  const { method, params, id } = body;

  try {
    switch (method) {
      case 'CheckPerformTransaction': {
        const { amount, account } = params || {};
        const txId = account?.transaction_id;

        if (!txId) {
          return jsonRpcError(id, ERROR_TRANSACTION_NOT_FOUND);
        }

        const { data: tx } = await supabase
          .from('payment_transactions')
          .select()
          .eq('id', txId)
          .single();

        if (!tx) {
          return jsonRpcError(id, ERROR_TRANSACTION_NOT_FOUND);
        }

        if (Math.round(Number(tx.amount) * 100) !== amount) {
          return jsonRpcError(id, ERROR_INVALID_AMOUNT);
        }

        return jsonRpcSuccess(id, { allow: true });
      }

      case 'CreateTransaction': {
        const { id: paymeTxId, time, account } = params || {};
        const localTxId = account?.transaction_id;

        const { data: tx } = await supabase
          .from('payment_transactions')
          .select()
          .eq('id', localTxId)
          .single();

        if (!tx) {
          return jsonRpcError(id, ERROR_TRANSACTION_NOT_FOUND);
        }

        await supabase
          .from('payment_transactions')
          .update({
            provider_transaction_id: paymeTxId,
            status: 'pending',
          })
          .eq('id', localTxId);

        return jsonRpcSuccess(id, {
          create_time: time,
          transaction: localTxId,
          state: 1,
        });
      }

      case 'PerformTransaction': {
        const { id: paymeTxId } = params || {};

        const { data: tx } = await supabase
          .from('payment_transactions')
          .select()
          .eq('provider_transaction_id', paymeTxId)
          .single();

        if (!tx) {
          return jsonRpcError(id, ERROR_TRANSACTION_NOT_FOUND);
        }

        const now = new Date();
        const paidAtIso = now.toISOString();

        await supabase
          .from('payment_transactions')
          .update({
            status: 'paid',
            paid_at: paidAtIso,
          })
          .eq('id', tx.id);

        if (tx.student_id && tx.academic_month) {
          await supabase
            .from('payments')
            .upsert(
              {
                code: `PAY-${tx.student_id}-${tx.academic_month}`,
                student_id: tx.student_id,
                month: tx.academic_month,
                status: 'Paid',
                amount_paid: tx.amount,
                discount: 0,
                payment_date: paidAtIso.split('T')[0],
                method: 'Payme / Click',
                receipt_no: `PAYME-${String(tx.id).slice(0, 8)}`,
                notes: `Payme webhook verified (${paymeTxId})`,
              },
              { onConflict: 'student_id,month' }
            );
        }

        return jsonRpcSuccess(id, {
          transaction: tx.id,
          perform_time: now.getTime(),
          state: 2,
        });
      }

      case 'CancelTransaction': {
        const { id: paymeTxId, reason } = params || {};

        const { data: tx } = await supabase
          .from('payment_transactions')
          .select()
          .eq('provider_transaction_id', paymeTxId)
          .single();

        if (!tx) {
          return jsonRpcError(id, ERROR_TRANSACTION_NOT_FOUND);
        }

        await supabase
          .from('payment_transactions')
          .update({
            status: 'cancelled',
            comment: `Cancelled via Payme. Reason: ${reason}`,
          })
          .eq('id', tx.id);

        return jsonRpcSuccess(id, {
          transaction: tx.id,
          cancel_time: Date.now(),
          state: -1,
        });
      }

      case 'CheckTransaction': {
        const { id: paymeTxId } = params || {};

        const { data: tx } = await supabase
          .from('payment_transactions')
          .select()
          .eq('provider_transaction_id', paymeTxId)
          .single();

        if (!tx) {
          return jsonRpcError(id, ERROR_TRANSACTION_NOT_FOUND);
        }

        const state = tx.status === 'paid' ? 2 : tx.status === 'cancelled' ? -1 : 1;

        return jsonRpcSuccess(id, {
          create_time: new Date(tx.created_at).getTime(),
          perform_time: tx.paid_at ? new Date(tx.paid_at).getTime() : 0,
          cancel_time: 0,
          transaction: tx.id,
          state,
          reason: null,
        });
      }

      default:
        return jsonRpcError(id, { code: -32601, message: 'Method not found' });
    }
  } catch (err: any) {
    return jsonRpcError(id, { code: -32400, message: err?.message || 'Error' });
  }
});

function jsonRpcSuccess(id: any, result: any) {
  return new Response(
    JSON.stringify({ jsonrpc: '2.0', id, result }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
}

function jsonRpcError(id: any, error: any) {
  return new Response(
    JSON.stringify({ jsonrpc: '2.0', id, error }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
}
