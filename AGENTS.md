# Working on SchoolHub

SchoolHub runs on Vercel with its own Supabase project and Inngest. It is no longer edited in Lovable.

## Rules
- Database changes go in a new file under `supabase/migrations/`; never edit one that has been applied. Regenerate `src/integrations/supabase/types.ts` with `npx supabase gen types typescript --linked`.
- Secrets live in Vercel's environment variables (see `.env.example`). Never commit secret values, and never expose a server secret with a `VITE_` prefix.
- Run `bun run test`, `npx tsc --noEmit` and `bun run lint` before pushing.

## Application architecture
- Keep family data behind the authenticated TanStack layout and owner-scoped RLS; each parent must see only their own records.
- School email arrives by forwarding to a per-parent address (`inbound_addresses`) through Resend's signed webhook; SchoolHub never holds mailbox credentials.
- AI calls go through `src/lib/ai.server.ts` (Groq, Gemini, OpenRouter, Cloudflare Workers AI, OpenAI-compatible, with fallback in `AI_PROVIDERS` order) plus schema validation and transactional email completion; concurrent or repeated imports must not duplicate items.
- Acquire a database lease before email processing. A matched email the AI can't organise becomes a board post for the parent instead of blocking the queue.
- Do not run AI calls inside the webhook: it only queues an Inngest event; the function served at /api/public/inngest downloads and organises the email with retries.
- Google sign-in uses Supabase Auth's Google provider.
- School-wide items (`school_items`) are the only data shared between parents. They are published only from a DKIM/DMARC-verified email from a `SCHOOL_SENDER_DOMAINS` sender, only for items the AI marks `audience: "school"` with no child, without the email subject, and with no owner column. Parents can read them, never change them; they appear on every page by themselves, and hiding one adds a row to the parent's own `hidden_school_items`. Adding a location or adding a school to-do to Tasks copies it into the parent's own `items` (`school_item_id`).
