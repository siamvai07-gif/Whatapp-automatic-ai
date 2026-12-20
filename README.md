# SIAM WA AUTOMATION X

**Production WhatsApp Automation SaaS** — User Panel + Admin Panel + Persistent WhatsApp Worker Engine.

## Architecture

| Layer | Technology | Where |
|---|---|---|
| Frontend (User + Admin panels) | React 18 + TypeScript + Vite + Tailwind CSS | Vercel |
| Backend / Database | Supabase PostgreSQL + Auth + Realtime | Supabase |
| WhatsApp Engine | Node.js + Baileys (multi-device, QR + Pairing Code) | Persistent worker host (Docker / Railway / Render / Fly.io / any VPS) |

The worker persists WhatsApp session auth state in Supabase (`wa_auth_state`), so connections
survive restarts and can be resumed by any worker instance. All panels talk to Supabase only —
the worker is decoupled via a job queue (`wa_jobs`) and realtime updates (`wa_accounts`, `wa_messages`).

## Features

### User Panel (`/`)
- Registration / Login (Supabase Auth, instant email confirmation)
- Mobile-first dashboard with live statistics
- Multiple WhatsApp accounts per user
- QR Code + Pairing Code connection (realtime, live status)
- Auto-reply, Keyword reply, Welcome messages, AI replies (Gemini / OpenAI / DeepSeek)
- Smart lead generation & extraction (phones, emails from chats)
- Customer CRM (contacts, tags, pipeline status, follow-ups)
- Chat history / live inbox
- Workflow builder (trigger → actions)
- Account management & usage statistics

### Admin Panel (`/admin`)
- Master Admin key login (server-side, hashed, session-token based) — initial key: `SIAMVIP`
- Users: limits, plan, status, per-feature enable/disable, subscription management
- WhatsApp accounts: full control (disconnect / logout / monitor)
- AI API management (Gemini / OpenAI / DeepSeek keys, models, defaults)
- Automation rules, leads, subscriptions, notifications, analytics
- Database console (SQL runner) + system settings (registration, maintenance, master key rotation)

## Repo layout

```
web/      React + TS app (user panel + admin panel)
worker/   WhatsApp session worker (Baileys engine)
supabase/ Database migrations (SQL)
```

## Deployment

### 1. Database
Apply `supabase/migrations/*.sql` to your Supabase project (SQL editor or `supabase db push`).

### 2. Web (Vercel)
- Root directory: `web`
- Framework: Vite
- Build: `npm run build` · Output: `dist`
- Env: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (baked defaults in `web/src/config.ts`)

### 3. Worker (persistent host — NOT serverless)
```bash
cd worker && npm install && npm run build
SUPABASE_URL=... SUPABASE_SERVICE_ROLE_KEY=... node dist/index.js
```
Or `docker build -t siam-wa-worker ./worker && docker run siam-wa-worker` (see `worker/Dockerfile`).
One-click configs included: `worker/railway.json`, `worker/render.yaml`, `worker/fly.toml`.

Worker status is visible in both dashboards (heartbeat in `wa_worker_status`).

## Admin login
1. Open `https://<your-domain>/admin`
2. Enter the Master Admin key (initial: **SIAMVIP**)
3. Rotate the key in Admin → System Settings after first login.
