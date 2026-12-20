# Working on SchoolHub

SchoolHub runs on Vercel with its own Supabase project and Inngest. It is no longer edited in Lovable.

## Rules
- Database changes go in a new file under `supabase/migrations/`; never edit one that has been applied. Regenerate `src/integrations/supabase/types.ts` with `npx supabase gen types typescript --linked`.
- Secrets live in Vercel's environment variables (see `.env.example`). Never commit secret values, and never expose a server secret with a `VITE_` prefix.
- Run `bun run test`, `npx tsc --noEmit` and `bun run lint` before pushing.

## Application architecture
- Keep family data behind the authenticated TanStack layout and owner-scoped RLS; each parent must see only their own records.
- Store per-user email connection keys encrypted in the server-only connection table; the browser must never receive credentials.
- Use server-side streaming AI calls plus schema validation and transactional email completion; concurrent or repeated imports must not duplicate items.
- Acquire a database lease before email processing. A matched email the AI can't organise becomes a board post for the parent instead of blocking the queue.
- Do not run daily AI fan-outs inside short HTTP callbacks; daily email checks run as Inngest functions served at /api/public/inngest, one small batch per step, so each step stays short and retries safely.
- Google sign-in uses Supabase Auth's Google provider.
