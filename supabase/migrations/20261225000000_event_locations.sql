-- Where an event takes place: read from the email when it says, or typed in by the parent.
-- Empty when not known. An item imported again fills in a location that was missing.
ALTER TABLE public.items ADD COLUMN IF NOT EXISTS location text;
ALTER TABLE public.school_items ADD COLUMN IF NOT EXISTS location text;

CREATE OR REPLACE FUNCTION public.publish_school_items(p_fingerprint text, p_items jsonb) RETURNS integer LANGUAGE plpgsql SET search_path = public AS $$
DECLARE n integer := 0; r record;
BEGIN
 INSERT INTO public.school_emails(fingerprint) VALUES (p_fingerprint) ON CONFLICT DO NOTHING;
 FOR r IN
   SELECT x.*, coalesce(x.dedupe_key, public.item_key(x.kind,x.title,x.starts_at,x.due_date)) AS k
   FROM ROWS FROM (jsonb_to_recordset(p_items) AS (kind text,title text,details text,starts_at timestamptz,ends_at timestamptz,due_date date,form text,class_form text,source_subject text,source_from text,dedupe_key text,location text)) WITH ORDINALITY AS x(kind,title,details,starts_at,ends_at,due_date,form,class_form,source_subject,source_from,dedupe_key,location,ord)
   ORDER BY x.ord
 LOOP
   -- Seen before without a location: this reading may have found it.
   UPDATE public.school_items s SET location = r.location
   WHERE r.location IS NOT NULL AND s.location IS NULL
     AND coalesce(s.dedupe_key, public.item_key(s.kind,s.title,s.starts_at,s.due_date)) = r.k
     AND public.scopes_overlap(s.form, s.class_form, r.form, r.class_form);
   CONTINUE WHEN EXISTS (
     SELECT 1 FROM public.school_items s
     WHERE coalesce(s.dedupe_key, public.item_key(s.kind,s.title,s.starts_at,s.due_date)) = r.k
       AND public.scopes_overlap(s.form, s.class_form, r.form, r.class_form)
   );
   INSERT INTO public.school_items(kind,title,details,starts_at,ends_at,due_date,form,class_form,source_subject,source_from,fingerprint,dedupe_key,location)
   VALUES (r.kind,r.title,r.details,r.starts_at,r.ends_at,r.due_date,r.form,r.class_form,r.source_subject,r.source_from,p_fingerprint,r.k,r.location);
   n := n + 1;
 END LOOP;
 RETURN n;
END; $$;
REVOKE EXECUTE ON FUNCTION public.publish_school_items(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.publish_school_items(text,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.finish_school_email(p_user uuid,p_message text,p_items jsonb) RETURNS integer LANGUAGE plpgsql SET search_path = public AS $$
DECLARE n integer := 0; r record;
BEGIN
 INSERT INTO public.processed_emails(user_id,message_id) VALUES(p_user,p_message) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN 0; END IF;
 FOR r IN
   SELECT x.*, coalesce(x.dedupe_key, public.item_key(x.kind,x.title,x.starts_at,x.due_date)) AS k
   FROM ROWS FROM (jsonb_to_recordset(p_items) AS (kind text,title text,details text,starts_at timestamptz,ends_at timestamptz,due_date date,child_id uuid,form text,class_form text,source_subject text,source_from text,dedupe_key text,location text)) WITH ORDINALITY AS x(kind,title,details,starts_at,ends_at,due_date,child_id,form,class_form,source_subject,source_from,dedupe_key,location,ord)
   ORDER BY x.ord
 LOOP
   -- Seen before without a location: this reading may have found it.
   UPDATE public.items i SET location = r.location
   WHERE r.location IS NOT NULL AND i.location IS NULL
     AND i.user_id = p_user
     AND coalesce(i.dedupe_key, public.item_key(i.kind,i.title,i.starts_at,i.due_date)) = r.k
     AND (i.child_id IS NULL OR r.child_id IS NULL OR i.child_id = r.child_id)
     AND public.scopes_overlap(i.form, i.class_form, r.form, r.class_form);
   -- Already one of this parent's items (any child, or none, with an overlapping year/class).
   CONTINUE WHEN EXISTS (
     SELECT 1 FROM public.items i
     WHERE i.user_id = p_user
       AND coalesce(i.dedupe_key, public.item_key(i.kind,i.title,i.starts_at,i.due_date)) = r.k
       AND (i.child_id IS NULL OR r.child_id IS NULL OR i.child_id = r.child_id)
       AND public.scopes_overlap(i.form, i.class_form, r.form, r.class_form)
   );
   -- Already shared with this parent as a school item.
   CONTINUE WHEN EXISTS (
     SELECT 1 FROM public.school_items s
     WHERE coalesce(s.dedupe_key, public.item_key(s.kind,s.title,s.starts_at,s.due_date)) = r.k
       AND public.scopes_overlap(s.form, s.class_form, r.form, r.class_form)
       AND (
         (s.form IS NULL AND s.class_form IS NULL)
         OR EXISTS (
           SELECT 1 FROM public.children c
           WHERE c.user_id = p_user
             AND ((s.class_form IS NOT NULL AND c.class_form = s.class_form)
               OR (s.class_form IS NULL AND c.class_name = s.form))
         )
       )
   );
   INSERT INTO public.items(user_id,kind,title,details,starts_at,ends_at,due_date,child_id,form,class_form,source_subject,source_from,source_message_id,dedupe_key,location)
   VALUES (p_user,r.kind,r.title,r.details,r.starts_at,r.ends_at,r.due_date,r.child_id,r.form,r.class_form,r.source_subject,r.source_from,p_message,r.k,r.location);
   n := n + 1;
 END LOOP;
 RETURN n;
END; $$;
REVOKE EXECUTE ON FUNCTION public.finish_school_email(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finish_school_email(uuid,text,jsonb) TO service_role;
