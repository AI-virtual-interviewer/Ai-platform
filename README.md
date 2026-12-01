# AI Interview Screening Platform

Real-time AI-powered interview platform for candidate practice (B2C) and employer screening (B2B).

## Tech Stack

- **Backend**: Node.js + Fastify + TypeScript + Drizzle ORM
- **Frontend**: Next.js 14 (App Router) + Tailwind CSS + LiveKit Components
- **AI Agent**: Python + LiveKit Agents (VoicePipelineAgent)
- **AI Providers**: Deepgram (STT) + Google Gemini (LLM) + Edge TTS (free)
- **Infrastructure**: PostgreSQL + Redis + LiveKit — Docker by default, but not
  required for every developer (see [What you actually need](#what-you-actually-need))

## Full Setup Guide

For **detailed step-by-step instructions** including installation on any OS, troubleshooting, and screenshots, see **[SETUP.md](./SETUP.md)**.

## Prerequisites

Not everyone needs all of these — check
[What you actually need](#what-you-actually-need) first.

1. **Node.js 18+** - [Download here](https://nodejs.org) — everyone.
2. **Docker Desktop** - [Download here](https://www.docker.com/products/docker-desktop/)
   — the default way to run Postgres, Redis and LiveKit. Skippable; see
   [Running the services without Docker](#running-the-services-without-docker).
3. **Python 3.10+** - [Download here](https://www.python.org/downloads/) — only
   to run the AI agent.
4. **API Keys** (free, no credit card) — only to run the AI agent:
   - **Deepgram**: Sign up at https://console.deepgram.com/signup ($200 free credit)
   - **Google Gemini**: Get key at https://aistudio.google.com/apikey (1500 req/day free)
   - **Edge TTS**: No key needed (completely free)

> **Docker Desktop is not free for every company.** It needs a paid
> subscription at organisations above 250 employees or $10M annual revenue.
> Free replacements that run this repo's compose files unchanged: Rancher
> Desktop, Podman Desktop, or the plain Docker engine inside WSL2.

## What you actually need

Only three services have to exist — **Postgres, Redis and LiveKit**. Which of
them you need depends on what you're changing:

| If you're working on | Needs running locally | Containers |
|---|---|---|
| **Frontend only** — pages, components, styling, client state | nothing; point at the deployed demo | **none** |
| Backend: jobs, templates, registration, schema | Postgres | 1 |
| Backend: login / refresh / logout | Postgres + Redis | 2 |
| Interview flow, sessions, the AI agent | Postgres + Redis + LiveKit | 3 |

Redis is connected lazily (`backend/src/routes/auth.ts`) and the LiveKit
clients are constructed per call, so **the API still boots without either** —
they fail at the point of use, not at startup. That makes the symptoms worth
knowing:

| Missing | Symptom |
|---|---|
| Postgres | nothing works; every route 500s |
| Redis | `/auth/refresh` 500s — a page refresh logs you out |
| LiveKit | `POST /sessions` fails inside `createRoom` (`session.service.ts:44`) |

Prometheus and Grafana are optional and nothing depends on them.

## Quick Start

### Step 1: Setup environment

```bash
cd ai-interview-platform
cp .env.example .env
```

Edit `.env` and paste your API keys:
- `DEEPGRAM_API_KEY=your-key-here`
- `GOOGLE_API_KEY=your-key-here`

### Step 2: Start infrastructure (Docker)

Docker runs the **infrastructure only**. The three app processes run natively
so you keep hot reload and a debugger. If you can't or don't want to run
Docker, see
[Running the services without Docker](#running-the-services-without-docker) —
the rest of the steps are identical.

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d
```

This starts:
- PostgreSQL on port 5432
- Redis on port 6379
- LiveKit on port 7880
- Prometheus on 9090, Grafana on 3001 (optional — see below)

Check all of them came up:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml ps
```

> **MinIO is deliberately not started.** Its Docker Hub images are no longer
> anonymously pullable, and nothing in the dev path uses it — recordings need
> the `egress` service, which is off in dev. Recording work should target real
> S3 or R2. See `DEMO-DEPLOYMENT.md` §F.2.

Skip the monitoring stack if you don't need it:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d \
  postgres redis livekit
```

### Step 3: Create the database tables

**A fresh clone has an empty database** — skip this and every API call fails.

```bash
cd backend
npm install
npm run db:migrate
```

This applies the committed migrations in `src/db/migrations/` and records them
in `drizzle.__drizzle_migrations`. It is idempotent: safe to re-run any time.

> **Use `db:migrate`, never `db:push`.** `push` diffs `schema.ts` straight onto
> the database without recording anything, so the migration history silently
> stops matching reality — and the next real migration then starts from a false
> picture. See *Changing the schema* below.

Verify:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml exec postgres \
  psql -U interview -d interview_platform -c '\dt'
```

You should see **8** tables: `evaluations`, `interview_sessions`,
`interview_templates`, `invitations`, `job_postings`, `tenants`,
`transcript_entries`, `users`.

### Step 4: Start the Backend API

```bash
cd backend
npm run dev
```

Backend runs at http://localhost:4000 — check http://localhost:4000/health

### Step 5: Start the Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at http://localhost:3000

### Step 6: Start the AI Agent

```bash
cd ai-agent
python -m venv venv

# Windows:
venv\Scripts\activate
# Mac/Linux:
source venv/bin/activate

pip install -r requirements.txt
python agent.py dev
```

### Step 7: Open the app

Go to http://localhost:3000

1. Register an account
2. Choose an interview template
3. Click "Start Interview"
4. Allow camera/microphone access
5. The AI interviewer will greet you and start asking questions
6. When done, view your scores and transcript

---

## Frontend-only: no Docker, no database

If you're only touching pages, components or styling, run nothing locally
except Next.js and point it at the deployed demo.

Create **`frontend/.env.local`** — Next.js only reads env files inside
`frontend/`, so the root `.env` does nothing here:

```bash
BACKEND_URL=https://hireiq.duckdns.org
NEXT_PUBLIC_API_URL=http://localhost:3000
NEXT_PUBLIC_LIVEKIT_URL=wss://ai-interview-fvquupx4.livekit.cloud
```

```bash
cd frontend
npm install
npm run dev
```

That's the whole setup. No Postgres, no Redis, no API keys, no Python.

> **Why `NEXT_PUBLIC_API_URL` is your own localhost and not the API's URL.**
> `next.config.js` turns `BACKEND_URL` into a server-side rewrite, so the
> browser only ever talks to `localhost:3000` and the dev server forwards
> `/api/*` onward. That keeps the `refreshToken` cookie first-party. Pointing
> the browser straight at `https://hireiq.duckdns.org` breaks login twice over:
> CORS rejects the origin (`CORS_ORIGIN` on the server is the Vercel URL), and
> the cookie is `sameSite: "lax"`, so the browser wouldn't send it cross-site
> even if CORS passed. Production uses the same mechanism —
> see `DEMO-DEPLOYMENT.md` §B.9.

Caveats:

- **Restart `npm run dev` after editing `.env.local`.** Rewrites are compiled at
  startup and `NEXT_PUBLIC_*` values are inlined at build time.
- You're on the **shared demo database**. Register your own account and don't
  delete anyone else's data.
- Backend changes aren't yours to hot-reload here. If you need those, use the
  full Quick Start above.

---

## Running the services without Docker

Docker is the default because it's one command and matches production, but
nothing in the code requires it. Any Postgres 16, Redis 7 and LiveKit server
will do — the backend only ever reads connection URLs out of the root `.env`.

### Native installs

| Service | Windows | macOS / Linux | `.env` variables |
|---|---|---|---|
| PostgreSQL 16 | [official installer](https://www.postgresql.org/download/windows/) | `brew install postgresql@16`, or the distro package | `DATABASE_URL` |
| Redis 7 | [Memurai](https://www.memurai.com/), or Redis inside WSL2 | `brew install redis`, or the distro package | `REDIS_URL` |
| LiveKit | [`livekit-server` release binary](https://github.com/livekit/livekit/releases) | same binary, or `brew install livekit` | `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` |

Run LiveKit against the committed dev config so the keys match `.env.example`:

```bash
livekit-server --config infra/livekit.yaml
```

Create the database and role to match `DATABASE_URL`, then run Step 3
(`npm run db:migrate`) exactly as written.

### Managed free tiers (nothing local at all)

Useful on a locked-down laptop, or when Docker Desktop licensing is a problem.

| Service | Provider | Note |
|---|---|---|
| Postgres | [Neon](https://neon.tech) | supports a database **branch per developer**, so nobody shares state |
| Redis | [Upstash](https://upstash.com) | serverless; the connection URL drops straight into `REDIS_URL` |
| LiveKit | [LiveKit Cloud](https://cloud.livekit.io) | the deployed demo already uses this |

Repoint the same `.env` variables at them and everything else — including
`npm run db:migrate` — works unchanged.

> Keep the `?sslmode=require` that managed Postgres connection strings come
> with; these providers reject plaintext connections.

Trade-off: you now need the network, and a shared instance means shared data.
Prefer a per-developer Neon branch over one shared database.

---

## Changing the schema

The schema is version-controlled. Never edit the database directly, and never
edit a migration that has already been applied — the migrator stores a hash of
each file, so a change to an applied one is not re-run and leaves the recorded
history out of step with the database.

```bash
cd backend
#   1. edit src/db/schema.ts
npm run db:generate          # writes the next NNNN_*.sql
#   2. read the generated SQL before trusting it
npm run db:migrate           # apply locally
git add src/db/migrations    # commit the SQL *and* the meta/ snapshot
```

CI fails any pull request where `schema.ts` changed but no migration was
committed, so drift cannot reach `main`.

| Command | Use |
|---|---|
| `npm run db:generate` | After editing `schema.ts`. Needs no database. |
| `npm run db:migrate` | Apply pending migrations locally. |
| `npm run db:push` | **Avoid.** Bypasses migration history entirely. |

---

## Dev vs. the deployed demo

| | Local dev | Deployed demo |
|---|---|---|
| Frontend | `next dev` on :3000 | Vercel |
| Backend / agent | native, hot reload | containers on EC2 |
| LiveKit | self-hosted on :7880 | LiveKit Cloud |
| TLS | none (plain http) | Caddy + Let's Encrypt |
| Schema | `npm run db:migrate` | applied by `infra/deploy.sh` on every deploy |
| Object storage | none | none |

Self-hosted LiveKit is fine locally because everything is on loopback — none of
the NAT and TURN problems that forced LiveKit Cloud in production apply.

**Shipping a change:** branch → PR → CI (typecheck, frontend build, migration
drift check) → merge to `main`. Vercel redeploys the frontend, and GitHub
Actions builds the images, pushes them to GHCR and deploys to EC2 over SSM.
Full detail in `DEMO-DEPLOYMENT.md` §B.12 and Part D.

> Both halves read the **root `.env`**, not a per-package one.
> `backend/src/server.ts` and `backend/drizzle.config.ts` both load `../.env`.

## Project Structure

```
ai-interview-platform/
├── backend/           # Node.js Fastify API (port 4000)
├── frontend/          # Next.js App (port 3000)
├── ai-agent/          # Python LiveKit Agent
├── infra/             # Docker configs (LiveKit, Caddy, DB init)
├── docker-compose.yml # All services (production)
├── docker-compose.dev.yml # Dev overrides (infra only)
└── .env.example       # Environment variables template
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | /api/v1/auth/register | Register new user |
| POST | /api/v1/auth/login | Login, get JWT |
| GET | /api/v1/auth/me | Current user profile |
| GET | /api/v1/templates | List interview templates |
| POST | /api/v1/sessions | Create interview session |
| POST | /api/v1/sessions/:id/join | Join session, get LiveKit token |
| POST | /api/v1/sessions/:id/end | End interview |
| GET | /api/v1/sessions/:id/transcript | Get transcript |
| GET | /api/v1/sessions/:id/evaluation | Get scores |

## Free AI Providers Used

| Component | Provider | Free Tier |
|-----------|----------|-----------|
| STT | Deepgram | $200 credit (~433 hours) |
| LLM | Google Gemini 2.5 Flash | 1500 requests/day |
| TTS | Edge TTS | Unlimited, no key |
| LLM (backup) | Groq | 30 RPM, Llama 70B |
