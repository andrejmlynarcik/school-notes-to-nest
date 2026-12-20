-- Classes ("4R"), scoped sharing, AI usage log, data reset and admin functions.

-- 1. Classes. children.class_name holds the year group ("Year 4"); class_form holds the class ("4R").
ALTER TABLE public.children ADD COLUMN IF NOT EXISTS class_form text;
ALTER TABLE public.items ADD COLUMN IF NOT EXISTS class_form text;
ALTER TABLE public.school_items ADD COLUMN IF NOT EXISTS class_form text;
ALTER TABLE public.children DROP CONSTRAINT IF EXISTS children_class_form_check;
ALTER TABLE public.children ADD CONSTRAINT children_class_form_check CHECK (class_form IS NULL OR class_form ~ '^[3-6][A-Z]{1,3}$');
ALTER TABLE public.items DROP CONSTRAINT IF EXISTS items_class_form_check;
ALTER TABLE public.items ADD CONSTRAINT items_class_form_check CHECK (class_form IS NULL OR class_form ~ '^[3-6][A-Z]{1,3}$');
ALTER TABLE public.school_items DROP CONSTRAINT IF EXISTS school_items_class_form_check;
ALTER TABLE public.school_items ADD CONSTRAINT school_items_class_form_check CHECK (class_form IS NULL OR class_form ~ '^[3-6][A-Z]{1,3}$');
-- Older free-text year groups such as "Y4" become "Year 4".
UPDATE public.children SET class_name = 'Year ' || substring(class_name from '([3-6])')
WHERE class_name ~* '^\s*(y(ea)?r?\.?\s*)?[3-6]\s*$' AND class_name !~ '^Year [3-6]$';

-- 2. Shared items are seen by every parent when they are for the whole school, and otherwise only by
-- parents with a child in that year group or class.
DROP POLICY IF EXISTS "signed-in parents read school items" ON public.school_items;
DROP POLICY IF EXISTS "parents read school items for their children" ON public.school_items;
CREATE POLICY "parents read school items for their children" ON public.school_items FOR SELECT TO authenticated USING (
  (form IS NULL AND class_form IS NULL)
  OR EXISTS (
    SELECT 1 FROM public.children c
    WHERE c.user_id = (select auth.uid())
      AND (
        (school_items.class_form IS NOT NULL AND c.class_form = school_items.class_form)
        OR (school_items.class_form IS NULL AND c.class_name = school_items.form)
      )
  )
);

-- Class names already in use, for the registration drop-down. Only the names, nothing about who.
CREATE OR REPLACE FUNCTION public.known_class_forms() RETURNS SETOF text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT DISTINCT f FROM (
    SELECT class_form AS f FROM public.children WHERE class_form IS NOT NULL
    UNION SELECT class_form FROM public.school_items WHERE class_form IS NOT NULL
  ) s ORDER BY f;
$$;
REVOKE EXECUTE ON FUNCTION public.known_class_forms() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.known_class_forms() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.finish_school_email(p_user uuid,p_message text,p_items jsonb) RETURNS integer LANGUAGE plpgsql SET search_path = public AS $$
DECLARE n integer;
BEGIN
 INSERT INTO public.processed_emails(user_id,message_id) VALUES(p_user,p_message) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN 0; END IF;
 INSERT INTO public.items(user_id,kind,title,details,starts_at,ends_at,due_date,child_id,form,class_form,source_subject,source_from,source_message_id)
 SELECT p_user,x.kind,x.title,x.details,x.starts_at,x.ends_at,x.due_date,x.child_id,x.form,x.class_form,x.source_subject,x.source_from,p_message
 FROM jsonb_to_recordset(p_items) AS x(kind text,title text,details text,starts_at timestamptz,ends_at timestamptz,due_date date,child_id uuid,form text,class_form text,source_subject text,source_from text);
 GET DIAGNOSTICS n = ROW_COUNT;
 RETURN n;
END; $$;
REVOKE EXECUTE ON FUNCTION public.finish_school_email(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finish_school_email(uuid,text,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.publish_school_items(p_fingerprint text, p_items jsonb) RETURNS integer LANGUAGE plpgsql SET search_path = public AS $$
DECLARE n integer;
BEGIN
 INSERT INTO public.school_emails(fingerprint) VALUES (p_fingerprint) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN 0; END IF;
 INSERT INTO public.school_items(kind,title,details,starts_at,ends_at,due_date,form,class_form,source_subject,source_from)
 SELECT x.kind,x.title,x.details,x.starts_at,x.ends_at,x.due_date,x.form,x.class_form,x.source_subject,x.source_from
 FROM jsonb_to_recordset(p_items) AS x(kind text,title text,details text,starts_at timestamptz,ends_at timestamptz,due_date date,form text,class_form text,source_subject text,source_from text);
 GET DIAGNOSTICS n = ROW_COUNT;
 RETURN n;
END; $$;
REVOKE EXECUTE ON FUNCTION public.publish_school_items(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.publish_school_items(text,jsonb) TO service_role;

-- 3. AI usage log, written by the server only and read through admin_stats().
CREATE TABLE IF NOT EXISTS public.ai_calls (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now(),
  user_id uuid,
  provider text NOT NULL,
  model text NOT NULL,
  ok boolean NOT NULL,
  status integer,
  prompt_tokens integer,
  completion_tokens integer,
  duration_ms integer
);
ALTER TABLE public.ai_calls ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.ai_calls FROM anon, authenticated;
CREATE INDEX IF NOT EXISTS ai_calls_created_idx ON public.ai_calls (created_at DESC);

-- 4. A parent clears what SchoolHub imported for them: items made from emails, school items they
-- added to their calendar, and the record of which emails were read (so a re-forward works again).
CREATE OR REPLACE FUNCTION public.clear_imported_data(p_user uuid) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
 DELETE FROM public.items WHERE user_id = p_user AND (source_message_id IS NOT NULL OR school_item_id IS NOT NULL);
 GET DIAGNOSTICS n = ROW_COUNT;
 DELETE FROM public.processed_emails WHERE user_id = p_user;
 RETURN n;
END; $$;
REVOKE EXECUTE ON FUNCTION public.clear_imported_data(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.clear_imported_data(uuid) TO service_role;

CREATE OR REPLACE FUNCTION public.clear_my_imported_data() RETURNS integer LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT public.clear_imported_data((select auth.uid()));
$$;
REVOKE EXECUTE ON FUNCTION public.clear_my_imported_data() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.clear_my_imported_data() TO authenticated;

-- 5. Admin functions. Only the server (service role) can call them, after checking ADMIN_EMAILS.
CREATE OR REPLACE FUNCTION public.admin_stats() RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT jsonb_build_object(
    'parents', (SELECT count(*) FROM auth.users),
    'parents_with_children', (SELECT count(DISTINCT user_id) FROM public.children),
    'children', (SELECT count(*) FROM public.children),
    'emails_processed', (SELECT count(*) FROM public.processed_emails),
    'imported', (SELECT coalesce(jsonb_object_agg(kind, n), '{}'::jsonb) FROM (SELECT kind, count(*) n FROM public.items WHERE source_message_id IS NOT NULL GROUP BY kind) s),
    'shared', (SELECT coalesce(jsonb_object_agg(kind, n), '{}'::jsonb) FROM (SELECT kind, count(*) n FROM public.school_items GROUP BY kind) s),
    'ai_30d', (SELECT coalesce(jsonb_agg(row_to_json(s)), '[]'::jsonb) FROM (
      SELECT provider, model, count(*) AS calls, count(*) FILTER (WHERE ok) AS ok,
             coalesce(sum(prompt_tokens),0) AS prompt_tokens, coalesce(sum(completion_tokens),0) AS completion_tokens,
             round(avg(duration_ms)) AS avg_ms
      FROM public.ai_calls WHERE created_at > now() - interval '30 days'
      GROUP BY provider, model ORDER BY count(*) DESC) s)
  );
$$;
REVOKE EXECUTE ON FUNCTION public.admin_stats() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_stats() TO service_role;

CREATE OR REPLACE FUNCTION public.admin_parents() RETURNS TABLE(user_id uuid, email text, created_at timestamptz, last_sign_in_at timestamptz, children bigint, imported bigint, emails bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT u.id, u.email::text, u.created_at, u.last_sign_in_at,
    (SELECT count(*) FROM public.children c WHERE c.user_id = u.id),
    (SELECT count(*) FROM public.items i WHERE i.user_id = u.id AND i.source_message_id IS NOT NULL),
    (SELECT count(*) FROM public.processed_emails p WHERE p.user_id = u.id)
  FROM auth.users u ORDER BY u.created_at DESC;
$$;
REVOKE EXECUTE ON FUNCTION public.admin_parents() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_parents() TO service_role;

-- Deletes every parent's app data: items, shared items, children, rules, email records and the AI log.
-- Sign-in accounts and forwarding addresses are kept, so Gmail forwarding keeps working.
CREATE OR REPLACE FUNCTION public.admin_delete_all_data(p_confirm text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF p_confirm IS DISTINCT FROM 'DELETE ALL DATA' THEN
   RAISE EXCEPTION 'confirmation text does not match';
 END IF;
 TRUNCATE public.items, public.school_items, public.school_emails, public.processed_emails,
   public.email_leases, public.rules, public.children, public.ai_calls;
END; $$;
REVOKE EXECUTE ON FUNCTION public.admin_delete_all_data(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_all_data(text) TO service_role;
