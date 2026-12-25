# School Notes To Nest

Build application that will serve as parents hub for the Notifications from school. It should be able to connect to email service and at least once a day connect, parse emails based on the rules with AI and create calendar events or create a post on the board, perhaps task. Yiu should be able to login and add more children if needed.

Built with TanStack Start, Supabase and Inngest, hosted on Vercel. AI runs on Groq, Gemini, OpenRouter or Cloudflare Workers AI, with automatic fallback between them. It started in Lovable and has since moved off it.

## Development

```sh
bun install
cp .env.example .env   # fill in your values
bun run dev            # http://localhost:3000
```

## Setting up a new environment

1. **Supabase**: create a project, then `npx supabase link --project-ref <ref>` and `npx supabase db push` to create the tables. Under Authentication → Providers, turn on Google (with a Google Cloud OAuth client) and add `https://<your-domain>/auth` to the redirect URLs.
2. **Vercel**: set the variables from `.env.example` (at least one AI provider key) under Project → Settings → Environment Variables, and add the Inngest integration.
3. **Inngest**: after deploying, sync the app at `https://<your-domain>/api/public/inngest`.
4. **Resend**: under Receiving, note your `<id>.resend.app` domain (`INBOUND_EMAIL_DOMAIN`), create an API key (`RESEND_API_KEY`), and add an `email.received` webhook to `https://<your-domain>/api/public/inbound/resend` (its signing secret is `RESEND_WEBHOOK_SECRET`).

## How school email gets in

Each parent gets a private address on the Email page and sets Gmail (or any mail service) to forward school mail to it. Resend calls the webhook, the app queues the email in Inngest, and a background function downloads it (with the text of up to 3 PDF attachments), matches the parent's rules and lets the AI create events, posts and tasks. Gmail's forwarding confirmation email shows up on the parent's Board so they can confirm it.

General school notices and events that name no child are published once to the **School** page, which every signed-in parent can see. They show up on each parent's calendar and board by themselves. A parent can hide the ones they don't want and bring them back from the School page.
