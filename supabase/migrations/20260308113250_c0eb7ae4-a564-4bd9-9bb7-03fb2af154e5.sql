-- Create idempotency_keys table
CREATE TABLE public.idempotency_keys (
  key uuid PRIMARY KEY,
  order_id uuid REFERENCES public.orders(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  status text NOT NULL DEFAULT 'pending'
);

-- Index for cleanup of old keys
CREATE INDEX idx_idempotency_keys_created_at ON public.idempotency_keys(created_at);

-- Enable RLS
ALTER TABLE public.idempotency_keys ENABLE ROW LEVEL SECURITY;

-- Allow insert from anyone (edge functions run as anon or service role)
CREATE POLICY idempotency_keys_insert ON public.idempotency_keys
  FOR INSERT WITH CHECK (true);

-- Allow select from anyone (for checking duplicates)
CREATE POLICY idempotency_keys_select ON public.idempotency_keys
  FOR SELECT USING (true);

-- Allow update from anyone (to set status to success)
CREATE POLICY idempotency_keys_update ON public.idempotency_keys
  FOR UPDATE USING (true);