# School Notes To Nest

Build application that will serve as parents hub for the Notifications from school. It should be able to connect to email service and at least once a day connect, parse emails based on the rules with AI and create calendar events or create a post on the board, perhaps task. Yiu should be able to login and add more children if needed.

Built with TanStack Start, Supabase and Inngest, hosted on Vercel. It started in Lovable and has since moved off it.

## Development

```sh
bun install
cp .env.example .env   # fill in your values
bun run dev            # http://localhost:3000
```

## Setting up a new environment

1. **Supabase**: create a project, then `npx supabase link --project-ref <ref>` and `npx supabase db push` to create the tables. Under Authentication → Providers, turn on Google (with a Google Cloud OAuth client) and add `https://<your-domain>/auth` to the redirect URLs.
2. **Vercel**: set the variables from `.env.example` under Project → Settings → Environment Variables, and add the Inngest integration.
3. **Inngest**: after deploying, sync the app at `https://<your-domain>/api/public/inngest`. The daily check runs at 06:30 UK time.
