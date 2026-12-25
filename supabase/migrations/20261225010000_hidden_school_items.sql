-- Shared school items a parent doesn't want to see. Hiding affects only that parent, keeps any copy
-- they made of the item, and is undone by deleting the row.
CREATE TABLE IF NOT EXISTS public.hidden_school_items (
  user_id uuid NOT NULL DEFAULT auth.uid(),
  school_item_id uuid NOT NULL REFERENCES public.school_items(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, school_item_id)
);
CREATE INDEX IF NOT EXISTS hidden_school_items_item_idx ON public.hidden_school_items (school_item_id);
ALTER TABLE public.hidden_school_items ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.hidden_school_items FROM anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.hidden_school_items TO authenticated;
GRANT ALL ON public.hidden_school_items TO service_role;
DROP POLICY IF EXISTS "own hidden school items" ON public.hidden_school_items;
CREATE POLICY "own hidden school items" ON public.hidden_school_items FOR ALL TO authenticated USING (user_id = (select auth.uid())) WITH CHECK (user_id = (select auth.uid()));

-- As before, plus the new table: school_items can't be truncated without the table that refers to it.
CREATE OR REPLACE FUNCTION public.admin_delete_all_data(p_confirm text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
 IF p_confirm IS DISTINCT FROM 'DELETE ALL DATA' THEN
   RAISE EXCEPTION 'confirmation text does not match';
 END IF;
 TRUNCATE public.items, public.hidden_school_items, public.school_items, public.school_emails,
   public.processed_emails, public.email_leases, public.rules, public.children, public.ai_calls;
END; $$;
REVOKE EXECUTE ON FUNCTION public.admin_delete_all_data(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_all_data(text) TO service_role;
