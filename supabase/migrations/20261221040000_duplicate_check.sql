-- Duplicate check: the same event, task or notice is stored once, even when it arrives in several
-- emails (a re-forward, a reminder, a newsletter repeating an earlier letter).
-- Two items are the same when kind, title (case, spaces and punctuation ignored) and UK date match.
CREATE OR REPLACE FUNCTION public.item_key(p_kind text, p_title text, p_starts_at timestamptz, p_due_date date)
RETURNS text LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT p_kind || '|' || regexp_replace(lower(coalesce(p_title, '')), '[^a-z0-9]+', '', 'g') || '|' ||
    coalesce(to_char(p_starts_at AT TIME ZONE 'Europe/London', 'YYYY-MM-DD'), to_char(p_due_date, 'YYYY-MM-DD'), '');
$$;

-- Shared school items: skip one already shared for the same year/class, from any email, and
-- repeats inside the same batch.
CREATE OR REPLACE FUNCTION public.publish_school_items(p_fingerprint text, p_items jsonb) RETURNS integer LANGUAGE plpgsql SET search_path = public AS $$
DECLARE n integer;
BEGIN
 INSERT INTO public.school_emails(fingerprint) VALUES (p_fingerprint) ON CONFLICT DO NOTHING;
 INSERT INTO public.school_items(kind,title,details,starts_at,ends_at,due_date,form,class_form,source_subject,source_from,fingerprint)
 SELECT DISTINCT ON (public.item_key(x.kind,x.title,x.starts_at,x.due_date), x.form, x.class_form)
   x.kind,x.title,x.details,x.starts_at,x.ends_at,x.due_date,x.form,x.class_form,x.source_subject,x.source_from,p_fingerprint
 FROM ROWS FROM (jsonb_to_recordset(p_items) AS (kind text,title text,details text,starts_at timestamptz,ends_at timestamptz,due_date date,form text,class_form text,source_subject text,source_from text)) WITH ORDINALITY AS x(kind,title,details,starts_at,ends_at,due_date,form,class_form,source_subject,source_from,ord)
 WHERE NOT EXISTS (
   SELECT 1 FROM public.school_items s
   WHERE public.item_key(s.kind,s.title,s.starts_at,s.due_date) = public.item_key(x.kind,x.title,x.starts_at,x.due_date)
     AND s.form IS NOT DISTINCT FROM x.form
     AND s.class_form IS NOT DISTINCT FROM x.class_form
 )
 ORDER BY public.item_key(x.kind,x.title,x.starts_at,x.due_date), x.form, x.class_form, x.ord;
 GET DIAGNOSTICS n = ROW_COUNT;
 RETURN n;
END; $$;
REVOKE EXECUTE ON FUNCTION public.publish_school_items(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.publish_school_items(text,jsonb) TO service_role;

-- A parent's own items: skip one the parent already has for the same child, one already shared
-- with them as a school item, and repeats inside the same email.
CREATE OR REPLACE FUNCTION public.finish_school_email(p_user uuid,p_message text,p_items jsonb) RETURNS integer LANGUAGE plpgsql SET search_path = public AS $$
DECLARE n integer;
BEGIN
 INSERT INTO public.processed_emails(user_id,message_id) VALUES(p_user,p_message) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN 0; END IF;
 INSERT INTO public.items(user_id,kind,title,details,starts_at,ends_at,due_date,child_id,form,class_form,source_subject,source_from,source_message_id)
 SELECT DISTINCT ON (public.item_key(x.kind,x.title,x.starts_at,x.due_date), x.child_id)
   p_user,x.kind,x.title,x.details,x.starts_at,x.ends_at,x.due_date,x.child_id,x.form,x.class_form,x.source_subject,x.source_from,p_message
 FROM ROWS FROM (jsonb_to_recordset(p_items) AS (kind text,title text,details text,starts_at timestamptz,ends_at timestamptz,due_date date,child_id uuid,form text,class_form text,source_subject text,source_from text)) WITH ORDINALITY AS x(kind,title,details,starts_at,ends_at,due_date,child_id,form,class_form,source_subject,source_from,ord)
 WHERE NOT EXISTS (
   SELECT 1 FROM public.items i
   WHERE i.user_id = p_user
     AND public.item_key(i.kind,i.title,i.starts_at,i.due_date) = public.item_key(x.kind,x.title,x.starts_at,x.due_date)
     AND (i.child_id IS NOT DISTINCT FROM x.child_id OR i.child_id IS NULL)
 )
 AND NOT EXISTS (
   SELECT 1 FROM public.school_items s
   WHERE public.item_key(s.kind,s.title,s.starts_at,s.due_date) = public.item_key(x.kind,x.title,x.starts_at,x.due_date)
     AND (
       (s.form IS NULL AND s.class_form IS NULL)
       OR EXISTS (
         SELECT 1 FROM public.children c
         WHERE c.user_id = p_user
           AND ((s.class_form IS NOT NULL AND c.class_form = s.class_form)
             OR (s.class_form IS NULL AND c.class_name = s.form))
       )
     )
 )
 ORDER BY public.item_key(x.kind,x.title,x.starts_at,x.due_date), x.child_id, x.ord;
 GET DIAGNOSTICS n = ROW_COUNT;
 RETURN n;
END; $$;
REVOKE EXECUTE ON FUNCTION public.finish_school_email(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finish_school_email(uuid,text,jsonb) TO service_role;
