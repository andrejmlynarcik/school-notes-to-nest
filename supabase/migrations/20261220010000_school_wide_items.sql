-- School-wide items: general announcements and events from the school that name no child.
-- Every signed-in parent can read them; nobody can change them from the app. They hold no
-- parent or child details: no owner column, and the AI is told to leave personal details out.
CREATE TABLE public.school_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('event','post','task')),
  title text NOT NULL,
  details text,
  starts_at timestamptz,
  ends_at timestamptz,
  due_date date,
  source_subject text,
  source_from text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX school_items_created_idx ON public.school_items (created_at DESC);
GRANT SELECT ON public.school_items TO authenticated;
GRANT ALL ON public.school_items TO service_role;
ALTER TABLE public.school_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "signed-in parents read school items" ON public.school_items FOR SELECT TO authenticated USING (true);

-- One school email is published once, however many parents forward it.
CREATE TABLE public.school_emails (
  fingerprint text PRIMARY KEY,
  published_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.school_emails TO service_role;
ALTER TABLE public.school_emails ENABLE ROW LEVEL SECURITY;

-- A parent's own copy of a school item (claimed into their calendar, optionally for a child).
ALTER TABLE public.items ADD COLUMN school_item_id uuid REFERENCES public.school_items(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX items_user_school_item_idx ON public.items (user_id, school_item_id) WHERE school_item_id IS NOT NULL;

CREATE OR REPLACE FUNCTION public.publish_school_items(p_fingerprint text, p_items jsonb) RETURNS integer LANGUAGE plpgsql SET search_path = public AS $$
DECLARE n integer;
BEGIN
 INSERT INTO public.school_emails(fingerprint) VALUES (p_fingerprint) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN 0; END IF;
 INSERT INTO public.school_items(kind,title,details,starts_at,ends_at,due_date,source_subject,source_from)
 SELECT x.kind,x.title,x.details,x.starts_at,x.ends_at,x.due_date,x.source_subject,x.source_from
 FROM jsonb_to_recordset(p_items) AS x(kind text,title text,details text,starts_at timestamptz,ends_at timestamptz,due_date date,source_subject text,source_from text);
 GET DIAGNOSTICS n = ROW_COUNT;
 RETURN n;
END; $$;
REVOKE EXECUTE ON FUNCTION public.publish_school_items(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.publish_school_items(text,jsonb) TO service_role;
