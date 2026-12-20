-- Year group ("form") on items, so events can be coloured and filtered by class.
-- An item's form comes from the email (e.g. "Year 4 trip") or, when empty, from its child's class.
ALTER TABLE public.items ADD COLUMN IF NOT EXISTS form text;
ALTER TABLE public.school_items ADD COLUMN IF NOT EXISTS form text;
ALTER TABLE public.items DROP CONSTRAINT IF EXISTS items_form_check;
ALTER TABLE public.items ADD CONSTRAINT items_form_check CHECK (form IS NULL OR char_length(form) <= 40);
ALTER TABLE public.school_items DROP CONSTRAINT IF EXISTS school_items_form_check;
ALTER TABLE public.school_items ADD CONSTRAINT school_items_form_check CHECK (form IS NULL OR char_length(form) <= 40);

CREATE OR REPLACE FUNCTION public.finish_school_email(p_user uuid,p_message text,p_items jsonb) RETURNS integer LANGUAGE plpgsql SET search_path = public AS $$
DECLARE n integer;
BEGIN
 INSERT INTO public.processed_emails(user_id,message_id) VALUES(p_user,p_message) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN 0; END IF;
 INSERT INTO public.items(user_id,kind,title,details,starts_at,ends_at,due_date,child_id,form,source_subject,source_from,source_message_id)
 SELECT p_user,x.kind,x.title,x.details,x.starts_at,x.ends_at,x.due_date,x.child_id,x.form,x.source_subject,x.source_from,p_message
 FROM jsonb_to_recordset(p_items) AS x(kind text,title text,details text,starts_at timestamptz,ends_at timestamptz,due_date date,child_id uuid,form text,source_subject text,source_from text);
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
 INSERT INTO public.school_items(kind,title,details,starts_at,ends_at,due_date,form,source_subject,source_from)
 SELECT x.kind,x.title,x.details,x.starts_at,x.ends_at,x.due_date,x.form,x.source_subject,x.source_from
 FROM jsonb_to_recordset(p_items) AS x(kind text,title text,details text,starts_at timestamptz,ends_at timestamptz,due_date date,form text,source_subject text,source_from text);
 GET DIAGNOSTICS n = ROW_COUNT;
 RETURN n;
END; $$;
REVOKE EXECUTE ON FUNCTION public.publish_school_items(text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.publish_school_items(text,jsonb) TO service_role;
