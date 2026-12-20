-- A school email forwarded again (by the same or another parent) adds the items the first reading
-- missed, instead of being skipped. Each item is kept once per email: same email fingerprint, kind,
-- title and date.
ALTER TABLE public.school_items ADD COLUMN IF NOT EXISTS fingerprint text;
-- Items shared before this change: when only one school email has been shared so far, they all
-- came from it.
UPDATE public.school_items SET fingerprint = (SELECT fingerprint FROM public.school_emails LIMIT 1)
WHERE fingerprint IS NULL AND (SELECT count(*) FROM public.school_emails) = 1;

CREATE OR REPLACE FUNCTION public.publish_school_items(p_fingerprint text, p_items jsonb) RETURNS integer LANGUAGE plpgsql SET search_path = public AS $$
DECLARE n integer;
BEGIN
 INSERT INTO public.school_emails(fingerprint) VALUES (p_fingerprint) ON CONFLICT DO NOTHING;
 INSERT INTO public.school_items(kind,title,details,starts_at,ends_at,due_date,form,class_form,source_subject,source_from,fingerprint)
 SELECT x.kind,x.title,x.details,x.starts_at,x.ends_at,x.due_date,x.form,x.class_form,x.source_subject,x.source_from,p_fingerprint
 FROM jsonb_to_recordset(p_items) AS x(kind text,title text,details text,starts_at timestamptz,ends_at timestamptz,due_date date,form text,class_form text,source_subject text,source_from text)
 WHERE NOT EXISTS (
   SELECT 1 FROM public.school_items s
   WHERE s.fingerprint = p_fingerprint AND s.kind = x.kind
     AND lower(s.title) = lower(x.title)
     AND s.starts_at IS NOT DISTINCT FROM x.starts_at
     AND s.due_date IS NOT DISTINCT FROM x.due_date
 );
 GET DIAGNOSTICS n = ROW_COUNT;
 RETURN n;
END; $$;
REVOKE EXECUTE ON FUNCTION public.publish_school_items(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.publish_school_items(text,jsonb) TO service_role;
