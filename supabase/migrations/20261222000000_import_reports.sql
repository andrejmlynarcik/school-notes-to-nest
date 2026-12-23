-- What each forwarded email produced (counts, dates and attachments worth checking), so a parent
-- can see when something was missed. Parents already read only their own rows.
ALTER TABLE public.processed_emails ADD COLUMN IF NOT EXISTS subject text;
ALTER TABLE public.processed_emails ADD COLUMN IF NOT EXISTS report jsonb;
