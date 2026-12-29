// Supabase Edge Function: payme-webhook
// Implements Payme JSON-RPC 2.0 Merchant API protocol with timing-safe Basic Auth and idempotency

import { serve } from 'https://deno.land/std@0.177.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.112.2';
import { timingSafeEqual } from '../_shared/security.ts';

const ERROR_INTERNAL = { code: -32400, message: 'Internal system error' };
const ERROR_INSUFFICIENT_PRIVILEGE = { code: -32504, message: 'Insufficient privilege' };
const ERROR_INVALID_AMOUNT = { code: -31001, message: 'Invalid amount' };
const ERROR_TRANSACTION_NOT_FOUND = { code: -31003, message: 'Transaction not found' };
const ERROR_UNABLE_TO_PERFORM = { code: -31008, message: 'Unable to perform operation' };

serve(async (req) => {
  const secretKey = Deno.env.get('PAYME_SECRET_KEY');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');

  if (!secretKey || !supabaseUrl || !serviceRoleKey) {
    return jsonRpcError(null, ERROR_INTERNAL);
  }

  const authHeader = req.headers.get('Authorization') || '';
  const expectedAuth = `Basic ${btoa(`Paycom:${secretKey}`)}`;

  if (!timingSafeEqual(authHeader, expectedAuth)) {
    return jsonRpcError(null, ERROR_INSUFFICIENT_PRIVILEGE);
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey);

  let body: any;
  try {
    body = await req.json();
  } catch {
    return jsonRpcError(null, ERROR_INTERNAL);
  }

  const { method, params, id } = body || {};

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
          .select('*')
          .eq('id', txId)
          .maybeSingle();

        if (!tx) {
          return jsonRpcError(id, ERROR_TRANSACTION_NOT_FOUND);
        }

        if (tx.status !== 'pending') {
          return jsonRpcError(id, ERROR_UNABLE_TO_PERFORM);
        }

        if (Math.round(Number(tx.amount) * 100) !== Number(amount)) {
          return jsonRpcError(id, ERROR_INVALID_AMOUNT);
        }

        return jsonRpcSuccess(id, { allow: true });
      }

      case 'CreateTransaction': {
        const { id: paymeTxId, time, amount, account } = params || {};
        const localTxId = account?.transaction_id;

        if (!localTxId || !paymeTxId) {
          return jsonRpcError(id, ERROR_TRANSACTION_NOT_FOUND);
        }

        const { data: tx } = await supabase
          .from('payment_transactions')
          .select('*')
          .eq('id', localTxId)
          .maybeSingle();

        if (!tx) {
          return jsonRpcError(id, ERROR_TRANSACTION_NOT_FOUND);
        }

        if (Math.round(Number(tx.amount) * 100) !== Number(amount)) {
          return jsonRpcError(id, ERROR_INVALID_AMOUNT);
        }

        // Idempotent retry if the same Payme tx already created this local transaction
        if (tx.provider_transaction_id === paymeTxId) {
          return jsonRpcSuccess(id, {
            create_time: time || new Date(tx.created_at).getTime(),
            transaction: localTxId,
            state: tx.status === 'paid' ? 2 : tx.status === 'cancelled' ? -1 : 1,
          });
        }

        if (tx.status !== 'pending' || tx.provider_transaction_id) {
          return jsonRpcError(id, ERROR_UNABLE_TO_PERFORM);
        }

        const { error: updErr } = await supabase
          .from('payment_transactions')
          .update({
            provider_transaction_id: String(paymeTxId),
            status: 'pending',
          })
          .eq('id', localTxId)
          .eq('status', 'pending');

        if (updErr) {
          console.error('[payme-webhook CreateTransaction]', updErr);
          return jsonRpcError(id, ERROR_INTERNAL);
        }

        return jsonRpcSuccess(id, {
          create_time: time || Date.now(),
          transaction: localTxId,
          state: 1,
        });
      }

      case 'PerformTransaction': {
        const { id: paymeTxId } = params || {};
        if (!paymeTxId) {
          return jsonRpcError(id, ERROR_TRANSACTION_NOT_FOUND);
        }

        const { data: tx } = await supabase
          .from('payment_transactions')
          .select('*')
          .eq('provider_transaction_id', String(paymeTxId))
          .maybeSingle();

        if (!tx) {
          return jsonRpcError(id, ERROR_TRANSACTION_NOT_FOUND);
        }

        if (tx.status === 'cancelled' || tx.status === 'failed') {
          return jsonRpcError(id, ERROR_UNABLE_TO_PERFORM);
        }

        // Idempotent return on retry
        if (tx.status === 'paid') {
          const existingPaidTime = tx.paid_at ? new Date(tx.paid_at).getTime() : Date.now();
          return jsonRpcSuccess(id, {
            transaction: tx.id,
            perform_time: existingPaidTime,
            state: 2,
          });
        }

        const now = new Date();
        const paidAtIso = now.toISOString();

        const { error: txUpdErr } = await supabase
          .from('payment_transactions')
          .update({
            status: 'paid',
            paid_at: paidAtIso,
          })
          .eq('id', tx.id)
          .eq('status', 'pending');

        if (txUpdErr) {
          console.error('[payme-webhook PerformTransaction tx update]', txUpdErr);
          return jsonRpcError(id, ERROR_INTERNAL);
        }

        if (tx.student_id && tx.academic_month) {
          const { error: payUpsertErr } = await supabase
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

          if (payUpsertErr) {
            console.error('[payme-webhook PerformTransaction payments upsert]', payUpsertErr);
            return jsonRpcError(id, ERROR_INTERNAL);
          }
        }

        return jsonRpcSuccess(id, {
          transaction: tx.id,
          perform_time: now.getTime(),
          state: 2,
        });
      }

      case 'CancelTransaction': {
        const { id: paymeTxId, reason } = params || {};
        if (!paymeTxId) {
          return jsonRpcError(id, ERROR_TRANSACTION_NOT_FOUND);
        }

        const { data: tx } = await supabase
          .from('payment_transactions')
          .select('*')
          .eq('provider_transaction_id', String(paymeTxId))
          .maybeSingle();

        if (!tx) {
          return jsonRpcError(id, ERROR_TRANSACTION_NOT_FOUND);
        }

        const targetState = tx.paid_at ? -2 : -1;

        if (tx.status === 'cancelled') {
          return jsonRpcSuccess(id, {
            transaction: tx.id,
            cancel_time: Date.now(),
            state: targetState,
          });
        }

        const { error: cancelErr } = await supabase
          .from('payment_transactions')
          .update({
            status: 'cancelled',
            comment: `Cancelled via Payme. Reason: ${String(reason ?? '')}`,
          })
          .eq('id', tx.id);

        if (cancelErr) {
          console.error('[payme-webhook CancelTransaction]', cancelErr);
          return jsonRpcError(id, ERROR_INTERNAL);
        }

        return jsonRpcSuccess(id, {
          transaction: tx.id,
          cancel_time: Date.now(),
          state: targetState,
        });
      }

      case 'CheckTransaction': {
        const { id: paymeTxId } = params || {};
        if (!paymeTxId) {
          return jsonRpcError(id, ERROR_TRANSACTION_NOT_FOUND);
        }

        const { data: tx } = await supabase
          .from('payment_transactions')
          .select('*')
          .eq('provider_transaction_id', String(paymeTxId))
          .maybeSingle();

        if (!tx) {
          return jsonRpcError(id, ERROR_TRANSACTION_NOT_FOUND);
        }

        const state =
          tx.status === 'paid'
            ? 2
            : tx.status === 'cancelled'
            ? tx.paid_at
              ? -2
              : -1
            : 1;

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
  } catch (err: unknown) {
    console.error('[payme-webhook unhandled]', err);
    return jsonRpcError(id, ERROR_INTERNAL);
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
