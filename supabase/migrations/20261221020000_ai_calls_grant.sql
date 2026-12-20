-- The server (service role) must be able to write the AI usage log; new tables need explicit grants.
ALTER TABLE public.ai_calls ADD COLUMN IF NOT EXISTS error text;
GRANT SELECT, INSERT ON public.ai_calls TO service_role;
GRANT USAGE, SELECT ON SEQUENCE public.ai_calls_id_seq TO service_role;
