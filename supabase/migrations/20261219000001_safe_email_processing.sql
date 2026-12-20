ALTER TABLE public.app_user_connections ADD COLUMN sync_paused_reason text;
CREATE TABLE public.email_leases (lease_key text PRIMARY KEY, token uuid NOT NULL, expires_at timestamptz NOT NULL);
GRANT ALL ON public.email_leases TO service_role;
ALTER TABLE public.email_leases ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.claim_email_lease(p_key text, p_token uuid) RETURNS boolean LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
 INSERT INTO public.email_leases(lease_key,token,expires_at) VALUES(p_key,p_token,now()+interval '30 minutes') ON CONFLICT(lease_key) DO UPDATE SET token=excluded.token,expires_at=excluded.expires_at WHERE email_leases.expires_at < now();
 RETURN FOUND;
END; $$;
REVOKE EXECUTE ON FUNCTION public.claim_email_lease(text,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_email_lease(text,uuid) TO service_role;
CREATE OR REPLACE FUNCTION public.finish_school_email(p_user uuid,p_message text,p_items jsonb) RETURNS integer LANGUAGE plpgsql SET search_path = public AS $$
DECLARE n integer;
BEGIN
 INSERT INTO public.processed_emails(user_id,message_id) VALUES(p_user,p_message) ON CONFLICT DO NOTHING;
 IF NOT FOUND THEN RETURN 0; END IF;
 INSERT INTO public.items(user_id,kind,title,details,starts_at,ends_at,due_date,child_id,source_subject,source_from,source_message_id)
 SELECT p_user,x.kind,x.title,x.details,x.starts_at,x.ends_at,x.due_date,x.child_id,x.source_subject,x.source_from,p_message
 FROM jsonb_to_recordset(p_items) AS x(kind text,title text,details text,starts_at timestamptz,ends_at timestamptz,due_date date,child_id uuid,source_subject text,source_from text);
 GET DIAGNOSTICS n = ROW_COUNT;
 RETURN n;
END; $$;
REVOKE EXECUTE ON FUNCTION public.finish_school_email(uuid,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.finish_school_email(uuid,text,jsonb) TO service_role;