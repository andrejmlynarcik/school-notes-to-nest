CREATE TABLE public.children (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  school text,
  class_name text,
  color text NOT NULL DEFAULT 'sky',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX children_user_idx ON public.children (user_id, created_at);

CREATE TABLE public.rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  match_from text,
  match_keywords text,
  instructions text,
  child_id uuid REFERENCES public.children(id) ON DELETE SET NULL,
  enabled boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX rules_user_idx ON public.rules (user_id);
CREATE INDEX rules_child_idx ON public.rules (child_id);

CREATE TABLE public.items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('event','post','task')),
  title text NOT NULL,
  details text,
  starts_at timestamptz,
  ends_at timestamptz,
  due_date date,
  done boolean NOT NULL DEFAULT false,
  child_id uuid REFERENCES public.children(id) ON DELETE SET NULL,
  source_subject text,
  source_from text,
  source_message_id text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX items_user_idx ON public.items (user_id, created_at DESC);
CREATE INDEX items_child_idx ON public.items (child_id);

CREATE TABLE public.processed_emails (
  user_id uuid NOT NULL,
  message_id text NOT NULL,
  processed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, message_id)
);

CREATE TABLE public.app_user_connections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  connector_id text NOT NULL,
  connection_key_ciphertext text NOT NULL,
  reconnect_required boolean NOT NULL DEFAULT false,
  last_sync_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, connector_id)
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.children, public.rules, public.items TO authenticated;
GRANT SELECT ON public.processed_emails TO authenticated;
GRANT ALL ON public.children, public.rules, public.items, public.processed_emails, public.app_user_connections TO service_role;

ALTER TABLE public.children ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.processed_emails ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_user_connections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own children" ON public.children FOR ALL TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "own rules" ON public.rules FOR ALL TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "own items" ON public.items FOR ALL TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));
CREATE POLICY "own processed" ON public.processed_emails FOR SELECT TO authenticated USING (user_id = (select auth.uid()));