-- ============================================================================
-- PAYMENT TRANSACTIONS TABLE (PAYME & CLICK)
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.payment_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID REFERENCES public.students(id) ON DELETE SET NULL,
  provider TEXT NOT NULL CHECK (provider IN ('payme', 'click', 'cash')),
  provider_transaction_id TEXT,
  amount NUMERIC NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'UZS',
  academic_month TEXT NOT NULL DEFAULT 'Current',
  status TEXT NOT NULL CHECK (status IN ('pending', 'paid', 'cancelled', 'failed')) DEFAULT 'pending',
  comment TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  paid_at TIMESTAMPTZ
);

-- Indexes for fast lookups
CREATE INDEX IF NOT EXISTS idx_payment_tx_student_id ON public.payment_transactions(student_id);
CREATE INDEX IF NOT EXISTS idx_payment_tx_provider_tx_id ON public.payment_transactions(provider_transaction_id);
CREATE INDEX IF NOT EXISTS idx_payment_tx_status ON public.payment_transactions(status);

-- Enable Row Level Security (RLS)
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;

-- Idempotent strict baseline policies (client mutations forbidden; Edge Functions/webhooks write via service_role)
DROP POLICY IF EXISTS "Allow authenticated read payment_transactions" ON public.payment_transactions;
DROP POLICY IF EXISTS "Allow authenticated insert payment_transactions" ON public.payment_transactions;
DROP POLICY IF EXISTS "Allow authenticated update payment_transactions" ON public.payment_transactions;
DROP POLICY IF EXISTS "Allow service_role full access" ON public.payment_transactions;

CREATE POLICY "Allow authenticated read payment_transactions"
  ON public.payment_transactions
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid()
        AND (
          p.role IN ('super_admin', 'admin', 'manager')
          OR p.student_id = payment_transactions.student_id
        )
    )
  );

CREATE POLICY "Allow service_role full access"
  ON public.payment_transactions
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);
