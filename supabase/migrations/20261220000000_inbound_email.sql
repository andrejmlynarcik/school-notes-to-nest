-- Each parent gets a private forwarding address: <token>@<inbound domain>.
CREATE TABLE public.inbound_addresses (
  user_id uuid PRIMARY KEY,
  token text NOT NULL UNIQUE CHECK (token ~ '^[a-z0-9]{16}$'),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.inbound_addresses TO authenticated;
GRANT ALL ON public.inbound_addresses TO service_role;
ALTER TABLE public.inbound_addresses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own inbound address" ON public.inbound_addresses FOR SELECT TO authenticated USING (user_id = (select auth.uid()));

-- Gmail is no longer connected directly; forwarded mail replaces it.
DROP TABLE public.app_user_connections;
