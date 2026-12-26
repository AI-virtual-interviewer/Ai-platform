# Demo / Pilot Deployment Runbook — AI Interview Platform

> From-scratch, step-by-step guide to deploy the platform **without buying a
> domain**, using:
>
> - **Vercel** (free) → the Next.js frontend, which also proxies API calls
> - **AWS** (free credits) → one small server running the API, the AI agent,
>   Postgres and Redis, reachable via a free **DuckDNS** hostname
> - **LiveKit Cloud** (free Build plan) → all real-time audio/video
> - **GitHub Actions → GHCR → AWS SSM** (B.12) → optional CI/CD and real
>   database migrations
>
> Written for someone who has never used AWS, Vercel or Docker. Every step says
> what to click or type and *why*. The AWS server is switched on before a demo
> and off afterwards, so it costs almost nothing while idle.
>
> Prepared 2026-10-03, revised **2026-12-01** after the deployment was carried
> out end to end. Values marked ✅ are what is actually running, not intentions.
> Companion to `DEPLOYMENT.md` (long-term architecture).
>
> **Parts B.1–B.11** are the manual deployment, done once. **Part B.12** is the
> pipeline that replaces the manual rebuild and the `drizzle-kit push` schema
> step; it is optional, and the runbook stays correct without it.

---

## ⚠ Read this before following any step

**The deploy pipeline is live as of 2026-12-05.** Pushing to `main` now builds
both images on a GitHub runner, pushes them to GHCR, and deploys to EC2 over
SSM — pull, migrate, provider preflight, `up -d`, health check. **Do not rebuild
on the server or run `drizzle-kit push` by hand.** Those instructions remain
below only because they describe how the box was first stood up.

What changed, and where the old instructions are now wrong:

| Was | Now |
|---|---|
| build images on the t3.micro | built by CI, pulled from GHCR |
| `drizzle-kit push` | `node dist/db/migrate.js`, recorded in `drizzle.__drizzle_migrations` |
| edit `infra/Caddyfile` on the server | `infra/Caddyfile.demo`, committed |
| `docker-compose.demo.yml` lived only on the box | committed |
| nothing checked the AI providers | `ai-agent/healthcheck.py` gates every deploy |

**This repository is public.** Identifying values are redacted to placeholders:

| Placeholder | Where the real value lives |
|---|---|
| `<EC2_INSTANCE_ID>` | EC2 console; also the `EC2_INSTANCE_ID` repo variable |
| `<ELASTIC_IP>` | EC2 → Elastic IPs |
| `<LIVEKIT_API_KEY>` | LiveKit Cloud → Settings → API keys |
| `<previous LIVEKIT_API_KEY>` | deleted on 2026-12-01; historical only |

Never substitute real values back into this file. `.env` on the server is the
only place secrets belong, and it is git-ignored.

> **`DEMO-DEPLOYMENT.pdf` is stale and still contains the unredacted values.**
> It is deliberately untracked. Regenerate it from this file before sharing it,
> and do not commit it.

---

## Part A — Understand what you are building

### A.1 The architecture in one picture

```
                 ┌────────────────────────────────┐
  Recruiters &   │  VERCEL  (free)                │  https://<project>.vercel.app
  candidates ───▶│  Next.js frontend              │
  (any browser)  │  /api/*  ──proxy──┐            │  the browser only ever talks
                 └───────────────────┼────────────┘  to this one address
                                     │ HTTPS (server-to-server)
                                     ▼
                 ┌────────────────────────────────┐
                 │  AWS  (one EC2 server)         │  https://<name>.duckdns.org
                 │  ┌─────────┐ ┌─────────┐       │
                 │  │ Caddy   │▶│ api     │       │  Caddy = HTTPS front door
                 │  │ (TLS)   │ │ Fastify │       │  api   = backend
                 │  └─────────┘ └────┬────┘       │
                 │  ┌─────────┐ ┌────┴────┐       │
                 │  │ai-agent │ │postgres │       │  agent = Python AI interviewer
                 │  │ Python  │ │redis    │       │  data  = stays on the server disk
                 │  └────┬────┘ └─────────┘       │
                 └───────┼────────────────────────┘
                         │ WebRTC
                         ▼
                 ┌────────────────────────────────┐
  Candidate ────▶│  LIVEKIT CLOUD (free)          │  wss://<project>.livekit.cloud
  mic & camera   │  audio / video rooms           │  media never touches AWS
                 └────────────────────────────────┘
```

### A.2 Why the pieces are split this way

| Piece | Where | Why there |
|---|---|---|
| Frontend (Next.js) | Vercel | Built by the Next.js makers. Push to GitHub, it deploys. Global CDN, free HTTPS, nothing to manage. |
| API calls from the browser | Proxied **through Vercel** | The browser calls `/api/...` on the Vercel site; Vercel forwards it to AWS. The login cookie therefore stays on one site, which is what the backend's `SameSite=Lax` cookie needs. No custom domain, no CORS problems, works in Safari too. |
| API, AI agent, database, cache, file storage | One AWS EC2 server | These must run together while a demo is on and need a database. One server with Docker keeps them cheap and simple. |
| HTTPS name for the AWS server | DuckDNS (free) | Vercel must reach the API over HTTPS. AWS's default server names cannot get a free certificate; a `*.duckdns.org` name can. |
| Audio/video | LiveKit Cloud | WebRTC needs public IPs, UDP, TURN relays and servers near users. LiveKit Cloud does it free up to 5,000 minutes/month. Self-hosting it is the hardest part of the stack; we skip it. |

### A.3 The names you will end up with

| Name | This deployment | Created in | Serves |
|---|---|---|---|
| Vercel site | `https://ai-platform-demo-one.vercel.app` ✅ | B.9 | the website **and** `/api/*` (proxied) |
| DuckDNS host | `https://hireiq.duckdns.org` ✅ | B.4 | the API on AWS (only Vercel and LiveKit talk to it) |
| LiveKit project | `wss://ai-interview-fvquupx4.livekit.cloud` ✅ | B.2 | audio/video |

Everywhere this guide writes `<project>.vercel.app`, read
`ai-platform-demo-one.vercel.app`; `<name>.duckdns.org` is `hireiq.duckdns.org`.

> **The Vercel name is not the one you ask for.** `ai-interview-demo` was already
> taken globally, so Vercel assigned `ai-platform-demo-one`. Every setting that
> refers to the site's *own* URL — `NEXT_PUBLIC_API_URL` on Vercel,
> `FRONTEND_ORIGIN` and `CORS_ORIGIN` in the server's `.env` — must use the name
> Vercel actually gave you. Guessing it wrong is a silent failure: the browser
> calls a stranger's domain and you get a CORS error (B.9, Part E).

### A.4 AWS words you will meet (plain English)

| Term | Meaning |
|---|---|
| **Region** | A physical location of AWS data centres (Mumbai, London, Virginia…). You pick one; keep everything in it. |
| **EC2** | AWS's "rent a virtual computer" service. One EC2 machine is an **instance**. |
| **Instance type** | The size of the computer. `t3.medium` = 2 CPUs, 4 GB RAM. |
| **AMI** | The operating system image. We use the latest Ubuntu Server LTS — this deployment runs Ubuntu 26.04. |
| **Key pair** | A file (`.pem`) that acts as the password for logging in over SSH. Lose it and you cannot log in. |
| **Security group** | The firewall: which ports the internet may reach. |
| **Elastic IP** | A fixed public IP address. Without it the server gets a new IP on every start. |
| **EBS volume** | The server's disk. Survives stop/start. |
| **IAM / access key** | AWS users and permissions. You create one key so your laptop can start/stop the server. |
| **Budget** | An email alarm when spending passes an amount you set. |
| **Stop vs Terminate** | *Stop* = switch off, disk kept. *Terminate* = delete forever. **Never click Terminate.** |

### A.5 What it costs

| State | Approx. cost | Notes |
|---|---|---|
| AWS server **stopped** | ~6 USD / month | 28 GiB disk (~2.2) + public IPv4 address (~3.6, billed whether attached or not) |
| AWS server **running** | ~1 cent / hour, i.e. **~13 USD / month** if never stopped | `t3.micro` (what is deployed). A 2-hour demo ≈ 2 cents |
| Vercel | 0 | Hobby plan |
| DuckDNS | 0 | — |
| LiveKit Cloud | 0 | Build plan: 5,000 participant-minutes/month, hard cap, no overage billing |
| Deepgram / Gemini / Groq | 0 for a demo | each has its own free quota |

AWS gives new accounts **100 USD credit on signup and 100 USD more** after five
short onboarding tasks (this guide does four of them naturally). The credit
lasts up to 6 months. At these rates you will not spend it.

---

## Part B — One-time setup (about 2 hours)

Work top to bottom. Keep a **private notes file** and paste every ID, URL and
key you collect into it; B.7 and B.9 need them all.

### B.1 Accounts to create

| # | Service | URL | Collect |
|---|---|---|---|
| 1 | GitHub access | github.com | Your GitHub user must see `AI-virtual-interviewer/Ai-platform` |
| 2 | AWS | https://aws.amazon.com/free → **Create a Free Account** | Needs a card for identity; not charged inside the credit |
| 3 | Vercel | https://vercel.com/signup → **Continue with GitHub** | — |
| 4 | DuckDNS | https://www.duckdns.org → sign in with GitHub or Google | your **token** (shown on the home page) |
| 5 | LiveKit Cloud | https://cloud.livekit.io | — |
| 6 | Deepgram (speech-to-text) | https://console.deepgram.com/signup | API key |
| 7 | Google AI Studio (Gemini) | https://aistudio.google.com/apikey | API key |
| 8 | Groq (backup LLM) | https://console.groq.com/keys | API key |

On your **laptop** you need a terminal. On this Windows machine use the WSL
Ubuntu terminal. Mac/Linux use Terminal. Git and SSH are already present.

### B.2 LiveKit Cloud project (5 min) — ✅ DONE 2026-11-29

**What exists now** (verified in the LiveKit console on 2026-11-29):

| Item | Value |
|---|---|
| Project | `Ai-interview` |
| WebSocket URL | `wss://ai-interview-fvquupx4.livekit.cloud` |
| API key (Settings → API keys) | `<LIVEKIT_API_KEY>` ✅ (the only key in the project) |
| API secret | 44 chars — shown once at creation; lives only in the server's `.env` (B.7) |
| Webhook (Settings → Webhooks) | name `demo-ec2` → `https://hireiq.duckdns.org/api/v1/webhooks/livekit`, *Signed with* `<LIVEKIT_API_KEY>` ✅ |

> **Key rotated 2026-12-01.** The original key `<previous LIVEKIT_API_KEY>` was created on
> 2026-11-06 but its secret was **never saved** — `.env` carried the literal
> placeholder `REPLACE`. The agent therefore signed its JWT with the word
> "REPLACE" and spent 25 days failing to connect with
> `401, message='Invalid response status'` at `wss://…/agent`, restarting every
> 16 retries. Because a LiveKit secret cannot be retrieved after creation, the
> only fix was a new key. `<previous LIVEKIT_API_KEY>` has been deleted; exactly one key
> now exists, which removes the ambiguity that caused this.

> **The webhook's signing key and `LIVEKIT_API_KEY` in `.env` must be the same
> key pair.** `backend/src/routes/webhooks.ts` builds its `WebhookReceiver` from
> those two env vars — a mismatch makes every delivery fail signature
> verification with **400**, and interview status never flips to *completed*.
>
> **A webhook's signing key cannot be edited.** LiveKit's *Edit webhook endpoint*
> dialog changes only the name and URL and states this explicitly. To move a
> webhook onto a different key you must **delete it and create a new one**,
> choosing the new signing key at creation. Plan for that whenever you rotate a
> key: rotate the key, update `.env`, *and* recreate the webhook — doing only
> part of it trades a loud failure (agent won't start) for a silent one
> (webhooks 400, status never updates).
>
> **Verify both sides after any rotation:**
>
> ```bash
> awk -F= '/^LIVEKIT_API_KEY=/{print "key = [" $2 "]"} \
>          /^LIVEKIT_API_SECRET=/{print "secret length = " length($2)}' .env
> ```
>
> A real secret is 32+ characters. A short value (7 = `REPLACE`) means it was
> never filled in. Note that scanning only for `<…>`-style placeholders misses
> this — check the *length*.

Nothing further to configure in LiveKit: the agent uses **automatic dispatch**
(no `agent_name` in `WorkerOptions`, `ai-agent/agent.py`), so it joins every
room the API creates — there is no dispatch rule to add. Egress/recording is
deliberately off (F.2).

<details>
<summary>How it was set up (for reference / rebuilding from scratch)</summary>

1. https://cloud.livekit.io → **Create project** → the region closest to your
   audience.
2. **Settings → API keys → Create key**. Copy to your notes:
   - **WebSocket URL**: `wss://<project>-xxxxx.livekit.cloud`
   - **API Key** (starts `API…`)
   - **API Secret** (shown once — it cannot be retrieved later)
3. **Settings → Webhooks → Create new webhook**:
   - URL: `https://<name>.duckdns.org/api/v1/webhooks/livekit` (decide the
     DuckDNS name now; you register it in B.4)
   - Signing key: the key you just made.

   Save. The API need not exist yet; LiveKit simply retries later.
</details>

### B.3 Create the AWS server (20 min)

#### B.3.1 Pick the region

Sign in to https://console.aws.amazon.com. Top-right is a region dropdown.
Any region works; the only rule is that **every AWS resource in this guide
lives in the same one**. Pick the region nearest the people who will use the
demo, because every click in the app is a round trip to this server (the
audio itself goes through LiveKit Cloud, not AWS):

| Audience | Region | Code |
|---|---|---|
| India | Asia Pacific (Mumbai) | `ap-south-1` |
| Europe | Europe (London) / (Frankfurt) | `eu-west-2` / `eu-central-1` |
| US East | US East (N. Virginia) | `us-east-1` |
| US West | US West (Oregon) | `us-west-2` |

Already launched the instance? Keep its region; moving is not worth it for a
demo. Write the code in your notes. If the console ever shows an empty list
(no instances, no Elastic IPs, no security groups), check the region dropdown
first. The same code is what you give `aws configure` in B.11.2.

#### B.3.2 Launch the instance

1. Top search bar → **EC2** → orange **Launch instance**.
2. Fill the form:

   | Field | Value |
   |---|---|
   | Name | `ai-interview-demo` |
   | Application and OS Images | **Ubuntu** → latest **Ubuntu Server LTS**, 64-bit (x86). *This deployment runs **Ubuntu 26.04 LTS**, not the 24.04 originally written here.* |
   | Instance type | `t3.medium` builds comfortably. **This deployment uses `t3.micro`** (2 vCPU, 908 MiB) and depends on the 4 GB swap from B.5 to survive the build. |
   | Key pair | **Create new key pair** → name `ai-interview-demo` → RSA → `.pem` → **Create key pair** (a file downloads) |
   | Network settings → **Edit** | default VPC/subnet; **Auto-assign public IP: Enable** |
   | Firewall | **Create security group**, name `ai-interview-demo-sg` |
   | Inbound rules | table below |
   | Configure storage | `30` GiB, **gp3** |

   Inbound rules (**Add security group rule** for each):

   | Type | Port | Source | Why |
   |---|---|---|---|
   | SSH | 22 | **My IP** | only your laptop may log in |
   | HTTP | 80 | Anywhere IPv4 `0.0.0.0/0` | needed to issue the HTTPS certificate |
   | HTTPS | 443 | Anywhere IPv4 `0.0.0.0/0` | the API (called by Vercel and LiveKit) |

   Do **not** add 3000, 4000, 5432, 6379, 9000, 9001. The demo config in B.6
   keeps those inside Docker.

3. **Launch instance** → **View all instances**. Wait for *Running* and *2/2
   checks passed* (~1 min).
4. Click the instance and copy the **Instance ID** (`i-0…`) into your notes.

#### B.3.3 Secure the key file on your laptop

```bash
mkdir -p ~/.ssh
mv /mnt/c/Users/<you>/Downloads/ai-interview-demo.pem ~/.ssh/   # Mac: ~/Downloads/
chmod 400 ~/.ssh/ai-interview-demo.pem
```

Back it up in a password manager. AWS cannot re-issue it.

> **In this deployment the key is `Ai-Platform.pem`, not `ai-interview-demo.pem`** —
> substitute the real name wherever this guide shows the generic one.
> On **Windows without WSL**, `chmod 400` does nothing; OpenSSH checks the NTFS
> ACL instead and refuses a key other accounts can read
> (*"UNPROTECTED PRIVATE KEY FILE"*). Fix it with:
>
> ```powershell
> icacls "$env:USERPROFILE\.ssh\Ai-Platform.pem" /inheritance:r /grant:r "$env:USERNAME:(R)"
> ```

#### B.3.4 Fixed address: Elastic IP

1. EC2 left menu → **Network & Security → Elastic IPs** → **Allocate Elastic IP
   address** → **Allocate**.
2. Tick the new row → **Actions → Associate Elastic IP address** → *Instance*
   → `ai-interview-demo` → **Associate**.
3. Copy the **Allocated IPv4 address** (e.g. `13.233.10.42`) into your notes.

#### B.3.5 Spending alarm (also unlocks credit)

Search **Budgets** → **Create budget** → **Use a template** → **Monthly cost
budget** → Amount `20` → your email → **Create budget**.

### B.4 Free hostname for the API: DuckDNS (5 min)

1. Sign in at https://www.duckdns.org. Under **domains**, type a sub-domain
   name, e.g. `ai-interview-demo`, click **add domain**. (Must be the same name
   you used in the LiveKit webhook in B.2.)
2. In the new row, paste your **Elastic IP** into the *current ip* box and click
   **update ip**.
3. Copy your DuckDNS **token** (top of the page) into your notes.

Check from your terminal (may take a minute):

```bash
nslookup ai-interview-demo.duckdns.org     # must show your Elastic IP
```

Because the Elastic IP never changes, you set this once and never again.

### B.5 Log in to the server and install Docker (10 min)

```bash
ssh -i ~/.ssh/ai-interview-demo.pem ubuntu@<name>.duckdns.org
```

Type `yes` at the fingerprint question. The prompt changes to `ubuntu@ip-…`:
you are now typing *on the AWS server*. Run block by block:

```bash
sudo apt-get update && sudo apt-get upgrade -y
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker ubuntu
sudo apt-get install -y git
exit
```

Log in again with the same `ssh` command, then:

```bash
docker --version && docker compose version
```

Both print a version. "Permission denied" means you skipped the `exit`/re-login.

### B.6 Put the code on the server and add the demo files (20 min)

#### B.6.1 Clone

> **Branch:** `main` is the deploy branch, always. Merge the
> `feat/recruiter-flow` pull request before cloning: it carries the invite flow
> used in B.10, the LiveKit webhook fix, and the Vercel proxy rule that B.9
> depends on. The server and Vercel both read from GitHub, not from your laptop.

```bash
cd ~
git clone https://github.com/AI-virtual-interviewer/Ai-platform.git ai-interview-platform
cd ai-interview-platform
```

(The folder name matters: the Docker network in B.8 is derived from it.)

Private repo? Create a GitHub **fine-grained personal access token** (Settings
→ Developer settings → Personal access tokens → read-only *Contents* on this
repo) and paste it as the password when prompted.

#### B.6.2 Caddyfile: the HTTPS front door for the API

The server only serves the API now. Replace the whole content of
`infra/Caddyfile` (`nano infra/Caddyfile`, delete all, paste, `Ctrl+O` `Enter`
`Ctrl+X`):

```
<name>.duckdns.org {
    header {
        X-Content-Type-Options "nosniff"
        X-Frame-Options "DENY"
        Referrer-Policy "strict-origin-when-cross-origin"
        -Server
    }
    # Prometheus metrics have no auth; keep them off the public internet
    handle /metrics {
        respond 404
    }
    handle {
        reverse_proxy api:4000
    }
}
```

Caddy sees a real hostname, fetches a free Let's Encrypt certificate on first
start and renews it forever.

#### B.6.3 `docker-compose.demo.yml`: the AWS-only service set

Create this file in the repo root (`nano docker-compose.demo.yml`). It is
layered **on top of** `docker-compose.yml`: removes the frontend (Vercel),
removes self-hosted LiveKit/egress (LiveKit Cloud), removes monitoring (saves
RAM), and hides every internal port.

```yaml
# Demo / pilot: API + agent + data on AWS, frontend on Vercel, media on LiveKit Cloud.
# Run with:
#   docker compose -f docker-compose.yml -f docker-compose.demo.yml up -d --build
services:

  # ── Not needed on this server ───────────────────────────
  web:               { profiles: ["disabled"] }   # lives on Vercel
  livekit:           { profiles: ["disabled"] }   # LiveKit Cloud
  egress:            { profiles: ["disabled"] }   # LiveKit Cloud
  prometheus:        { profiles: ["disabled"] }
  grafana:           { profiles: ["disabled"] }
  postgres-exporter: { profiles: ["disabled"] }
  redis-exporter:    { profiles: ["disabled"] }
  minio:             { profiles: ["disabled"] }   # see note below
  minio-init:        { profiles: ["disabled"] }

  # ── HTTPS front door ────────────────────────────────────
  caddy:
    depends_on: !reset
      - api

  # ── Backend API ─────────────────────────────────────────
  api:
    ports: !reset []                      # reachable only through Caddy
    environment:
      - NODE_ENV=production
      - DATABASE_URL=postgresql://${DB_USER}:${DB_PASSWORD}@postgres:5432/${DB_NAME}
      - REDIS_URL=redis://:${REDIS_PASSWORD}@redis:6379
      - LIVEKIT_URL=${LIVEKIT_URL}
      - API_BASE_URL=http://api:4000
      - CORS_ORIGIN=${FRONTEND_ORIGIN}

  # ── AI interviewer ──────────────────────────────────────
  ai-agent:
    depends_on: !reset
      - api
    environment:
      - LIVEKIT_URL=${LIVEKIT_URL}
      - API_BASE_URL=http://api:4000

  # ── Data: internal only ─────────────────────────────────
  postgres: { ports: !reset [] }
  redis:    { ports: !reset [] }
```

> `!reset` tells Docker Compose "ignore what the base file had for this key".
> It needs Compose v2.24+, which the Docker install script provides (this
> deployment has Docker 29.9.3 and Compose v5.7.0).

> **Why MinIO is disabled (decided 2026-12-01).** `docker-compose.yml` pins
> `minio/minio:latest` and `minio/mc:latest`, and **neither is anonymously
> pullable any more** — Docker Hub and quay.io both return 401 / `pull access
> denied`, while `postgres:16-alpine` pulls fine from the same box, so it is not
> a rate limit or an egress problem. Rather than find a replacement image, MinIO
> was dropped, because in this deployment it does nothing:
>
> - Its only consumer is `getSignedUrl` in `backend/src/services/storage.service.ts`,
>   called from exactly one place — `backend/src/routes/sessions.ts:255`, the
>   "download recording" endpoint.
> - That route returns **404** before reaching it whenever `session.recordingUrl`
>   is null, and it is always null here because **egress/recording is off** (F.2).
> - LiveKit Cloud egress could never have written to a MinIO inside this server
>   anyway (F.2 gap 1), so recordings always required real S3.
> - `api` declares no `depends_on` for MinIO, so nothing breaks by removing it.
>
> Net effect: one fewer container and ~150 MB of RAM back on a 908 MiB box, with
> no change in behaviour. If you ever enable recordings, use an S3 bucket per
> `DEPLOYMENT.md` §4 — not MinIO.

### B.7 The secrets file `.env` (10 min)

`.env` is git-ignored; it exists only on the server. First create fresh random
passwords. **Do not reuse the ones in the repo; they are public on GitHub.**

```bash
for n in JWT DB REDIS INTERNAL; do echo "$n=$(openssl rand -hex 32)"; done
for n in MINIO_KEY MINIO_SECRET; do echo "$n=$(openssl rand -hex 16)"; done
```

Copy the output to your notes. Then `nano .env` and paste, filling every `<…>`.
You do not yet know the exact Vercel URL. Write the literal placeholder
`https://REPLACE-VERCEL.vercel.app` and replace it in B.9 step 4 once Vercel
tells you the real one — it is very likely **not** the name you asked for.
Leaving the placeholder in is what causes the CORS failure in Part E.

```bash
# ─── Public names ────────────────────────────
FRONTEND_ORIGIN=https://<project>.vercel.app

# ─── Email ───────────────────────────────────
# log = send nothing. To send for real, use resend, or smtp for any other
# provider (SES, Postmark, Brevo...). Both need MAIL_FROM on a domain verified
# with that provider. The API refuses to start if a required value is missing.
# Links in emails use FRONTEND_ORIGIN unless APP_URL is set.
EMAIL_PROVIDER=log
# Most emails one company can send per day (resets at midnight UTC)
EMAIL_DAILY_LIMIT_PER_COMPANY=50
# Most emails sent per day across all companies (Resend's free plan allows 100)
EMAIL_DAILY_LIMIT_TOTAL=90
# MAIL_FROM="InterviewAI <no-reply@yourdomain.com>"
# RESEND_API_KEY=
# SMTP_HOST=
# SMTP_PORT=587
# Only if the port alone does not decide it (465 and 2465 use TLS from the start)
# SMTP_SECURE=
# SMTP_USER=
# SMTP_PASS=

# ─── Database ────────────────────────────────
DB_USER=interview
DB_PASSWORD=<DB hex>
DB_NAME=interview_platform
DATABASE_URL=postgresql://interview:<DB hex>@postgres:5432/interview_platform

# ─── Redis ───────────────────────────────────
REDIS_PASSWORD=<REDIS hex>
REDIS_URL=redis://:<REDIS hex>@redis:6379

# ─── JWT Auth ────────────────────────────────
JWT_SECRET=<JWT hex>
JWT_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d

# ─── Service-to-service auth (api <-> ai-agent) ─
# The API refuses to start without this; the agent sends it on every call.
INTERNAL_API_KEY=<INTERNAL hex>

# ─── LiveKit Cloud (B.2) ─────────────────────
# Must be the key the webhook is signed with, or webhooks return 400.
# The secret is 32+ characters. A short value means it was never filled in —
# that exact mistake cost 25 days of a silently broken agent (B.2).
LIVEKIT_URL=wss://ai-interview-fvquupx4.livekit.cloud
LIVEKIT_API_KEY=<LIVEKIT_API_KEY>
LIVEKIT_API_SECRET=<the secret shown once when that key was created>

# ─── MinIO (file storage) — UNUSED in this deployment ──
# Kept only so the backend's env parsing is happy. The MinIO container is
# disabled (B.6.3) and nothing reads these. Point them at a real S3 bucket if
# you ever enable recordings.
MINIO_ENDPOINT=http://minio:9000
MINIO_ACCESS_KEY=<MINIO_KEY hex>
MINIO_SECRET_KEY=<MINIO_SECRET hex>
MINIO_BUCKET_RECORDINGS=recordings
MINIO_BUCKET_ASSETS=assets

# ─── AI providers (B.1) ──────────────────────
STT_PROVIDER=deepgram
LLM_PROVIDER=gemini
TTS_PROVIDER=edge
DEEPGRAM_API_KEY=<Deepgram key>
GOOGLE_API_KEY=<Gemini key>
GROQ_API_KEY=<Groq key>
EDGE_TTS_VOICE=en-US-GuyNeural

# ─── Backend ─────────────────────────────────
PORT=4000
API_BASE_URL=http://api:4000
NODE_ENV=production
CORS_ORIGIN=https://<project>.vercel.app
```

Then `chmod 600 .env`.

### B.8 First start of the AWS side (15 min, mostly waiting)

```bash
docker compose -f docker-compose.yml -f docker-compose.demo.yml up -d --build
```

> **Run the build inside `tmux`.** It takes 15–30 minutes on the `t3.micro`
> (5–10 on a `t3.medium`), and a dropped SSH session kills a foreground build:
>
> ```bash
> tmux new -s build          # then run the compose command below
> #   detach: Ctrl+B then D      reattach: tmux attach -t build
> ```
>
> Watch for `Killed` or `exit code 137` — that is the OOM killer, and the answer
> is to resize to `t3.small`/`t3.medium` for the build and back down afterwards.
> With the 4 GB swap in place the `t3.micro` completed it without incident.

Then create the database tables (one-off).
The production `api` image contains neither drizzle-kit nor the schema source,
so the push runs from the image's *builder* stage, on the compose network,
reading the same `.env`:

```bash
docker build --target builder -t api-migrate ./backend
docker run --rm -it --network ai-interview-platform_default --env-file .env \
  api-migrate npx drizzle-kit push
```

Answer **Yes** to prompts. Check status:

```bash
docker compose -f docker-compose.yml -f docker-compose.demo.yml ps
```

Expected: **five** containers — `caddy`, `api`, `ai-agent`, `postgres`, `redis`
— all *running*, with `postgres` and `redis` *healthy*. No MinIO (see B.6.3).

Confirm the schema really landed, because `/health` does **not** touch Postgres
and will return `ok` against an empty database:

```bash
set -a; . ./.env; set +a
docker compose -f docker-compose.yml -f docker-compose.demo.yml exec -T postgres \
  psql -U "$DB_USER" -d "$DB_NAME" -c '\dt'
```

Expect **8** tables: `evaluations`, `interview_sessions`,
`interview_templates`, `invitations`, `job_postings`, `tenants`,
`transcript_entries`, `users`.

> **This deployment recorded only 7 — `invitations` was missing.** That table
> is defined in `schema.ts` (commit `869cf76`, the recruiter flow) and is used
> by the invite step of B.10, which would otherwise fail with
> *`relation "invitations" does not exist`*. If `\dt` shows 7, do not re-run
> `push` — go to **B.12.7** and apply the baseline migration, which creates
> what is missing and starts recording history.

> **Once B.12 is set up, this step is obsolete.** Use
> `docker compose … run --rm api node dist/db/migrate.js` instead of
> `drizzle-kit push`, and never mix the two: `push` mutates the database
> without updating `drizzle.__drizzle_migrations`, so the next real migration
> starts from a false picture of what has been applied.

Also check the agent actually connected — `restart: unless-stopped` hides a
crash loop, and the only visible symptom is an uptime far shorter than its
siblings':

```bash
docker compose -f docker-compose.yml -f docker-compose.demo.yml logs --tail 20 ai-agent
docker inspect -f 'restarts={{.RestartCount}}' ai-interview-platform-ai-agent-1
```

Want `registered worker` and `restarts=0`. Then test from your laptop:

```bash
curl https://<name>.duckdns.org/health
```

Expected: `{"status":"ok","timestamp":"…"}` with no certificate warning.

### B.9 Deploy the frontend on Vercel (15 min)

`frontend/next.config.js` on the deploy branch contains a rewrite rule: when
the `BACKEND_URL` variable is set, every `/api/*` request to the Vercel site is
forwarded server-side to that backend. That is what makes a custom domain
unnecessary. Vercel builds from GitHub, so that rule must be **committed and
pushed** on the branch Vercel deploys (see the branch note in B.6.1); without
it every action returns 404.

1. https://vercel.com → **Add New… → Project**.

   The import list is scoped to **one GitHub account at a time**. It opens on
   your personal account, so `AI-virtual-interviewer/Ai-platform` will not be
   listed. Use the account dropdown → `AI-virtual-interviewer`, or **Adjust
   GitHub App Permissions** / **Add GitHub Account** to install the Vercel
   GitHub App on that organisation (grant it `Ai-platform`). Pasting the repo
   URL into the box at the top reaches the same place in one step.

   > **Hobby cannot deploy a private GitHub *organisation* repo.** Vercel shows
   > *"Deploying from a private GitHub organization requires a Vercel Pro plan."*
   > Private repos owned by a **personal** account are fine on Hobby; the
   > restriction is specific to organisations. If you hit this, the options are:
   > a 14-day Pro trial (then $20/user/month); mirroring the repo to a private
   > personal repo (free, but frontend and backend then deploy from two
   > different remotes and can drift — mitigate with
   > `git remote set-url --add --push origin <both URLs>`); or dropping Vercel
   > and serving the frontend from the EC2 box behind the same Caddy, which is
   > same-origin and removes CORS entirely but needs `frontend/Dockerfile` to
   > accept `NEXT_PUBLIC_*` as build args (see the note in step 3).

2. Vercel detects a monorepo and offers `ai-agent`, `backend` and `frontend`.
   Click **Import single project** on **`frontend`** only — that sets Root
   Directory to `frontend` for you.

   Do **not** use *Import multi-service project* / `vercel.json`: `backend` and
   `ai-agent` run on EC2, and Vercel cannot host a long-lived LiveKit worker.

   | Field | Value |
   |---|---|
   | Project Name | whatever you like — **Vercel may not grant it** (see below) |
   | Framework Preset | Next.js (auto) |
   | **Root Directory** | **`frontend`** |
   | Build / Output | defaults |

3. Add the three environment variables **before the first deploy**, each with
   **Type → Config** (not Secret) and **Environments → Production and Preview**:

   | Name | Value | Purpose |
   |---|---|---|
   | `BACKEND_URL` | `https://hireiq.duckdns.org` | where Vercel forwards `/api/*` |
   | `NEXT_PUBLIC_API_URL` | the site's **own** URL — see step 4 | so the browser calls itself |
   | `NEXT_PUBLIC_LIVEKIT_URL` | `wss://ai-interview-fvquupx4.livekit.cloud` | browser connects to LiveKit directly (URL only, never the secret) |

   > **Type must be `Config`, not `Secret`.** Vercel's *Secret* type is
   > write-only: you can never read the value back, which makes a wrong value
   > undiagnosable. None of these three are secrets — they are a hostname and two
   > public URLs, and `NEXT_PUBLIC_*` is compiled into the browser bundle anyway
   > (Vercel itself warns: *"Public prefixes expose values to the browser"*). A
   > variable already saved as Secret **cannot be converted**; delete it and
   > re-add it as Config. The real secrets live in the server's `.env` and never
   > touch Vercel.
   >
   > **`NEXT_PUBLIC_*` is baked in at build time.** `frontend/src/lib/api.ts:3`
   > compiles to `process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000"`,
   > and `frontend/src/app/interview/[id]/page.tsx:10` does the same for the
   > LiveKit URL. Editing either variable does nothing until you **Redeploy** —
   > and if it is unset at build time, the browser ends up calling
   > `http://localhost:4000` from an HTTPS page, which fails as mixed content.

4. **Deploy**, then read the production URL Vercel actually assigned.

   **It is probably not the name you asked for.** Here, `ai-interview-demo` was
   taken and Vercel issued `ai-platform-demo-one.vercel.app`. Settings →
   Environments → *Domains* shows the authoritative value.

   Now set the two URL-dependent values to that **exact** URL:

   - Vercel: `NEXT_PUBLIC_API_URL` → the real URL → **Deployments → ⋯ → Redeploy**
   - Server: `FRONTEND_ORIGIN` and `CORS_ORIGIN` in `.env`

   ```bash
   cd ~/ai-interview-platform
   VURL="https://ai-platform-demo-one.vercel.app"     # ← the URL Vercel gave you
   sed -i "s|https://REPLACE-VERCEL.vercel.app|${VURL}|g" .env
   grep -E '^(FRONTEND_ORIGIN|CORS_ORIGIN)=' .env
   docker compose -f docker-compose.yml -f docker-compose.demo.yml up -d --force-recreate api
   ```

   Optional: **Settings → Functions → Function Region** → the Vercel region
   nearest your AWS region (`iad1` for `us-east-1`), so server-rendered pages run
   next to the API. The `/api/*` proxy runs at Vercel's edge and needs no region
   setting.

5. **Verify in DevTools, not by eye.** F12 → Network → attempt a sign-in → click
   the request → *Request URL*. It must be
   `https://<your-vercel-url>/api/v1/auth/login` — the **same origin as the
   page**. Then:

   | What you see | Meaning |
   |---|---|
   | **401** on `/auth/refresh` at page load | ✅ correct — no session yet, the app shows the login form |
   | **404** on the same-origin URL | `BACKEND_URL` missing, so no rewrite was generated |
   | request to `http://localhost:4000` | `NEXT_PUBLIC_API_URL` was unset at build time |
   | request to a *different* `.vercel.app` | `NEXT_PUBLIC_API_URL` points at the wrong site — CORS blocked |

> **Why `NEXT_PUBLIC_*` need a redeploy:** Next.js bakes them into the
> JavaScript at build time. `BACKEND_URL` is read at request time and only
> needs a redeploy too because rewrites are compiled with the build.

> Every push to the repo's default branch now redeploys the frontend. Pushes to
> other branches create preview URLs; previews **also work for login** because
> the proxy keeps everything first-party. They just need `NEXT_PUBLIC_API_URL`
> to match their own URL, so for previews leave it as production (login works,
> but previews will talk to the production site's `/api`).

### B.10 End-to-end test (10 min)

1. Open **https://<project>.vercel.app**. Padlock valid.
2. Register the first recruiter account, log in, **refresh the page**: you must
   stay logged in. (Bounced to login? See Part E, "refresh logs you out".)
3. Create a job and an invite, open the invite link in an incognito window as
   the candidate, allow mic/camera, run a 2-minute interview. The AI should
   greet you within ~5 seconds.
4. LiveKit Cloud → **Sessions** shows the room with 2 participants.
5. End the interview; the recruiter view status updates (proves the webhook).

Logs on the server if anything fails:

```bash
docker compose -f docker-compose.yml -f docker-compose.demo.yml logs -f api
docker compose -f docker-compose.yml -f docker-compose.demo.yml logs -f ai-agent
docker compose -f docker-compose.yml -f docker-compose.demo.yml logs -f caddy
```

(`Ctrl+C` stops following.)

### B.11 Let your laptop start and stop the server (10 min) — *optional*

> **Is this worth doing?** At `t3.micro` it saves ~7.60 USD/month (A.5). The
> real argument for skipping it is that an always-on box means the demo URL
> works at any moment with no 2-minute warm-up. The real argument for doing it
> is that a stopped box cannot be attacked and cannot surprise you on the bill.
> **Neither answer is wrong — this is the one step in Part B you may legitimately
> leave undone.** B.10 is not optional; this is.

#### B.11.1 Install the AWS CLI

On **Windows** (this project's deploy laptop):

```powershell
winget install -e --id Amazon.AWSCLI
# or download https://awscli.amazonaws.com/AWSCLIV2.msi and run it
aws --version
```

On **Linux / WSL / macOS**:

```bash
cd /tmp && curl -s "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o awscliv2.zip \
  && unzip -q awscliv2.zip && sudo ./aws/install && aws --version
```

#### B.11.2 Create an access key

> **On a work laptop, do not use a root access key.** Create an IAM user with
> an inline policy allowing only `ec2:StartInstances`, `ec2:StopInstances` and
> `ec2:DescribeInstances` on this one instance. A root key on an office machine
> can do anything to the account, including spend the whole balance, and there
> is no reason for these two scripts to hold that power.

IAM → Users → **Create user** → no console access → attach an inline policy:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    { "Effect": "Allow",
      "Action": ["ec2:StartInstances", "ec2:StopInstances"],
      "Resource": "arn:aws:ec2:us-east-1:*:instance/<EC2_INSTANCE_ID>" },
    { "Effect": "Allow", "Action": "ec2:DescribeInstances", "Resource": "*" }
  ]
}
```

Then that user → **Security credentials** → **Create access key** → *Command
Line Interface* → copy both values (the secret is shown once).

```bash
aws configure
#   AWS Access Key ID:      <paste>
#   AWS Secret Access Key:  <paste>
#   Default region name:    us-east-1
#   Default output format:  json
```

Test:

```bash
aws ec2 describe-instances --instance-ids <EC2_INSTANCE_ID> \
  --query "Reservations[].Instances[].State.Name"
```

prints `["running"]` (or `["stopped"]`).

#### B.11.3 The two scripts — PowerShell (Windows)

`~\demo-up.ps1`:

```powershell
$ErrorActionPreference = "Stop"
$INSTANCE = "<EC2_INSTANCE_ID>"
$SERVER   = "hireiq.duckdns.org"      # NOT $HOST — PowerShell reserves that name
$KEY      = "$env:USERPROFILE\.ssh\Ai-Platform.pem"
$COMPOSE  = "cd ~/ai-interview-platform && docker compose -f docker-compose.yml -f docker-compose.demo.yml"

Write-Host "Starting AWS server..."
aws ec2 start-instances --instance-ids $INSTANCE | Out-Null
aws ec2 wait instance-running --instance-ids $INSTANCE
Write-Host "Waiting for SSH..."
Start-Sleep -Seconds 30
ssh -o StrictHostKeyChecking=accept-new -i $KEY "ubuntu@$SERVER" "$COMPOSE up -d"
Write-Host "OK - API up at https://$SERVER"
```

`~\demo-down.ps1`:

```powershell
$INSTANCE = "<EC2_INSTANCE_ID>"
$SERVER   = "hireiq.duckdns.org"
$KEY      = "$env:USERPROFILE\.ssh\Ai-Platform.pem"
$COMPOSE  = "cd ~/ai-interview-platform && docker compose -f docker-compose.yml -f docker-compose.demo.yml"

ssh -i $KEY "ubuntu@$SERVER" "$COMPOSE down"     # ignore failure if already off
aws ec2 stop-instances --instance-ids $INSTANCE | Out-Null
Write-Host "OK - AWS server stopped. Idle cost ~6 USD/month."
```

Run them with `powershell -ExecutionPolicy Bypass -File $HOME\demo-up.ps1`, or
once per machine: `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

> **`$HOST` is an automatic variable in PowerShell** (it holds the host object)
> and assigning to it fails with *"Cannot overwrite variable Host"*. The bash
> version of this script uses `HOST=`; the PowerShell translation must not.

#### B.11.4 The same two scripts — bash (WSL / Git Bash / Linux)

`~/demo-up.sh`:

```bash
#!/usr/bin/env bash
set -e
INSTANCE="<EC2_INSTANCE_ID>"
HOST="hireiq.duckdns.org"
KEY="$HOME/.ssh/Ai-Platform.pem"

echo "▶ Starting AWS server…"
aws ec2 start-instances --instance-ids "$INSTANCE" >/dev/null
aws ec2 wait instance-running --instance-ids "$INSTANCE"
echo "▶ Waiting for SSH…"; sleep 30
ssh -o StrictHostKeyChecking=accept-new -i "$KEY" ubuntu@"$HOST" \
  'cd ~/ai-interview-platform && docker compose -f docker-compose.yml -f docker-compose.demo.yml up -d'
echo "✔ API up at https://$HOST — open https://ai-platform-demo-one.vercel.app"
```

`~/demo-down.sh`:

```bash
#!/usr/bin/env bash
set -e
INSTANCE="<EC2_INSTANCE_ID>"
HOST="hireiq.duckdns.org"
KEY="$HOME/.ssh/Ai-Platform.pem"

ssh -i "$KEY" ubuntu@"$HOST" \
  'cd ~/ai-interview-platform && docker compose -f docker-compose.yml -f docker-compose.demo.yml down' || true
aws ec2 stop-instances --instance-ids "$INSTANCE" >/dev/null
echo "✔ AWS server stopped. Idle cost ≈ 6 USD/month."
```

```bash
chmod +x ~/demo-up.sh ~/demo-down.sh
```

> **The security group will bite you here.** Both scripts SSH in, and B.3.2 set
> the SSH rule to *My IP*. On a different network — home Wi-Fi, VPN on, a new
> ISP lease — `demo-up` hangs at the `ssh` line even though the instance started
> fine. Either fix the SG rule, or use the **no-SSH variant** below.
>
> **No-SSH variant.** Every service in `docker-compose.yml` is
> `restart: unless-stopped`, so Docker brings the whole stack back by itself
> when the instance boots — *provided the containers still exist*. That means
> dropping the `ssh` line from **both** scripts: `demo-down` must stop the
> instance only, and must **not** run `compose down`, because `down` removes the
> containers and then there is nothing for the restart policy to bring back.
> Reduced to `aws ec2 start-instances` / `aws ec2 stop-instances`, the scripts
> need no SSH, no key and no security-group rule — just the IAM permissions from
> B.11.2. Give the stack ~90 s after `instance-running` before the API answers.

Vercel, DuckDNS and LiveKit Cloud stay up permanently for free; only the AWS
box is switched off. While it is off the site still loads but every action
fails with a network error, which is fine for a demo setup.

---

### B.12 CI/CD pipeline and real migrations (45 min) — *optional but recommended*

Everything up to here deploys **by hand**: SSH in, `git pull`, rebuild on the
box, re-run `drizzle-kit push`. That works, but it has three problems:

1. **The build runs on the `t3.micro`** — 15–30 minutes, leaning on swap.
2. **`drizzle-kit push` has no history.** It diffs `schema.ts` against the live
   database and mutates it. Nothing is recorded, nothing is reviewable, and
   nothing stops it silently dropping a column.
3. **Nothing verifies the two are in sync.** A merged schema change that never
   reached the server is invisible until a query fails at runtime.

B.12 fixes all three. CI builds the images, GHCR stores them, the server only
pulls, and the schema moves through committed migration files.

```
  git push main
        │
        ▼
  ┌──────────────────────┐   ci.yml       tsc --noEmit · next build
  │   GitHub Actions     │                migration-drift check
  │                      │   deploy.yml   build api + ai-agent
  └──────────┬───────────┘                push to ghcr.io
             │
             │ OIDC → assume role → SSM SendCommand (no inbound SSH)
             ▼
  ┌──────────────────────┐   infra/deploy.sh
  │   EC2 demo box       │     pull → migrate → up -d → health check
  └──────────────────────┘
```

> **Deploys no longer need port 22 at all.** SSM is an *outbound* agent
> connection from the instance to AWS, so the "My IP" security-group problem
> (B.3.2, Part C) stops applying to deployment. You still need SSH for
> interactive debugging.

#### B.12.0 Prerequisite: commit the server-local files

**Do this first.** `deploy.sh` is reached through `git checkout -f <SHA>`, and
`-f` discards local modifications to tracked files. The server's `infra/Caddyfile`
currently differs from the repo, so the first deploy would overwrite it and Caddy
would restart on the wrong config. See the boxed warning at the end of Part D for
the commands.

#### B.12.1 What is in the repo

| File | What it does |
|---|---|
| `backend/src/db/migrations/` | Generated SQL + `meta/` snapshot. **Commit these.** |
| `backend/src/db/migrate.ts` | Applies pending migrations, then exits |
| `docker-compose.ghcr.yml` | Replaces `build:` with GHCR `image:` for `api` and `ai-agent` |
| `infra/deploy.sh` | pull → migrate → `up -d` → health-gate → prune |
| `.github/workflows/ci.yml` | PR checks |
| `.github/workflows/deploy.yml` | Build, push, deploy |

> **Why not `drizzle-kit migrate`?** `drizzle-kit` is a *devDependency*, and
> `backend/Dockerfile`'s runtime stage runs `npm ci --production` — the CLI is
> not in the shipped image. `migrate.ts` uses `drizzle-orm/postgres-js/migrator`
> instead, because `drizzle-orm` **is** a production dependency. The Dockerfile
> also has to copy the `.sql` files explicitly (`COPY --from=builder
> /app/src/db/migrations ./dist/db/migrations`) — `tsc` only emits `.js`.

#### B.12.2 Turn on SSM for the instance (10 min)

The SSM agent ships with Ubuntu AMIs; it just needs permission to talk to AWS.

1. IAM → **Roles** → **Create role** → *AWS service* → **EC2**
2. Attach the managed policy **`AmazonSSMManagedInstanceCore`**
3. Name it `ec2-ssm-role` → **Create**
4. EC2 → select `<EC2_INSTANCE_ID>` → **Actions** → **Security** →
   **Modify IAM role** → pick `ec2-ssm-role` → **Update**

No reboot needed, but the agent can take ~5 minutes to register. Verify:

```bash
aws ssm describe-instance-information \
  --query "InstanceInformationList[].{Id:InstanceId,Ping:PingStatus}" --output table
```

`<EC2_INSTANCE_ID>` must appear with `Online`. If it never does, the instance
has no route to the SSM endpoints — check it still has outbound internet.

#### B.12.3 Let GitHub assume an AWS role (15 min)

This is what replaces storing AWS keys in GitHub. No long-lived credentials.

**Create the identity provider** — IAM → **Identity providers** → **Add
provider** → *OpenID Connect*:

- Provider URL: `https://token.actions.githubusercontent.com`
- Audience: `sts.amazonaws.com`

**Create the role** — IAM → **Roles** → **Create role** → *Web identity* →
pick the provider you just made → **Create**. Then edit its **Trust
relationship** to pin it to this repo and branch:

```json
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Principal": {
      "Federated": "arn:aws:iam::<ACCOUNT_ID>:oidc-provider/token.actions.githubusercontent.com"
    },
    "Action": "sts:AssumeRoleWithWebIdentity",
    "Condition": {
      "StringEquals": {
        "token.actions.githubusercontent.com:aud": "sts.amazonaws.com"
      },
      "StringLike": {
        "token.actions.githubusercontent.com:sub": "repo:AI-virtual-interviewer/ai-interview-platform:ref:refs/heads/main"
      }
    }
  }]
}
```

> **The `sub` condition is the security boundary.** Without it, *any* GitHub
> repository on the internet could assume this role. Pin it to the repo, and to
> `ref:refs/heads/main` so a pull request from a fork cannot deploy.

Attach an inline policy — only what the workflow actually calls:

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": "ssm:SendCommand",
      "Resource": [
        "arn:aws:ec2:us-east-1:*:instance/<EC2_INSTANCE_ID>",
        "arn:aws:ssm:us-east-1::document/AWS-RunShellScript"
      ]
    },
    {
      "Effect": "Allow",
      "Action": ["ssm:GetCommandInvocation", "ssm:ListCommandInvocations"],
      "Resource": "*"
    },
    {
      "Effect": "Allow",
      "Action": "ec2:DescribeInstances",
      "Resource": "*"
    }
  ]
}
```

Name it `github-deploy-role` and copy its **ARN**.

(`ec2:DescribeInstances` cannot be scoped to one instance — AWS does not
support resource-level permissions on it. It is read-only.)

#### B.12.4 Repository secret and variable

GitHub repo → **Settings** → **Secrets and variables** → **Actions**:

| Tab | Name | Value |
|---|---|---|
| **Secrets** | `AWS_DEPLOY_ROLE_ARN` | `arn:aws:iam::<ACCOUNT_ID>:role/github-deploy-role` |
| **Variables** | `EC2_INSTANCE_ID` | `<EC2_INSTANCE_ID>` |

The instance ID is a variable, not a secret — it is not sensitive, and keeping
it readable makes failed runs diagnosable.

#### B.12.5 Let the server pull private images (5 min)

The GHCR packages inherit the repo's visibility, so they are **private**. The
server needs to authenticate once:

1. GitHub → your avatar → **Settings** → **Developer settings** →
   **Personal access tokens** → **Tokens (classic)** → **Generate new token**
2. Scope: **`read:packages`** only. No expiry, or diarise the renewal.
3. On the server:

```bash
read -s -p "Paste the read:packages PAT: " GHCR_PAT; echo
echo "$GHCR_PAT" | docker login ghcr.io -u <your-github-username> --password-stdin
unset GHCR_PAT
```

`read -s` keeps the token out of `~/.bash_history`. Credentials persist in
`~/.docker/config.json`, so this is genuinely one-time.

#### B.12.6 Check the server can fetch non-interactively

**Do not skip this.** `infra/deploy.sh` is reached through
`sudo -u ubuntu git fetch origin main`. This repo is private, so if git prompts
for credentials the SSM command hangs until it times out, and the failure looks
nothing like its cause.

```bash
sudo -u ubuntu git -C /home/ubuntu/ai-interview-platform fetch origin main --prune && echo "FETCH OK"
```

If it prompts or fails, give the server its own read-only access — a deploy key
is the tidiest:

```bash
sudo -u ubuntu ssh-keygen -t ed25519 -C "ec2-demo-deploy" -f /home/ubuntu/.ssh/id_ed25519 -N ""
sudo -u ubuntu cat /home/ubuntu/.ssh/id_ed25519.pub
# GitHub repo → Settings → Deploy keys → Add deploy key → paste → leave write access OFF
sudo -u ubuntu git -C /home/ubuntu/ai-interview-platform remote set-url origin \
  git@github.com:AI-virtual-interviewer/ai-interview-platform.git
```

A deploy key is scoped to this one repository and read-only, which a personal
access token is not. Note this path *does* use outbound SSH to github.com — the
B.3.2 inbound rule is unrelated and still does not matter.

#### B.12.7 Baseline the existing database

The live database was built by `drizzle-kit push`, so it has tables but no
migration history. The first run of `migrate.ts` creates the tracking table
`drizzle.__drizzle_migrations` and applies `0000`.

**That is safe here, and it has been rehearsed.** Every statement in the
generated baseline is idempotent: `CREATE TABLE IF NOT EXISTS`, `CREATE INDEX
IF NOT EXISTS`, and foreign keys wrapped in `DO $$ ... EXCEPTION WHEN
duplicate_object THEN null`. There are no enum types to collide with.

> **Verified on 2026-12-01 against the local dev database**, which is the same
> shape as the server's: built by `drizzle-kit push`, no `drizzle` schema, real
> rows in it. Result:
>
> | | Before | After |
> |---|---|---|
> | Tables | 8 | 8 — none dropped or recreated |
> | `drizzle.__drizzle_migrations` | absent | 1 row |
> | `users` | 24 | **24 — no data loss** |
>
> Postgres emitted `relation "…" already exists, skipping` for every existing
> object, exactly as intended. Re-running is a true no-op: the only SQL that
> executes on a second pass is drizzle's own
> `CREATE SCHEMA/TABLE IF NOT EXISTS` bookkeeping, and `0000` is skipped by
> hash.

> **Check the table count before and after.** `schema.ts` defines **8** tables
> and the local dev database has all 8, but B.8 recorded only **7** on the
> server — `invitations` appears to be missing there, which would make the
> recruiter invite flow in B.10 fail with
> *`relation "invitations" does not exist`*. The baseline migration creates it.
>
> Treat the count as unconfirmed until you run `\dt` yourself: the "7" comes
> from a reading taken during B.8, not from a live check. Either way this step
> is the fix, and it is harmless if the table turns out to be present.
>
> ```bash
> cd ~/ai-interview-platform
> docker compose -f docker-compose.yml -f docker-compose.demo.yml exec postgres \
>   psql -U "$DB_USER" -d "$DB_NAME" -c '\dt'
> ```

Take a dump first anyway — it costs seconds:

```bash
cd ~/ai-interview-platform
docker compose -f docker-compose.yml -f docker-compose.demo.yml exec -T postgres \
  pg_dump -U "$DB_USER" "$DB_NAME" > ~/pre-migration-backup.sql
wc -l ~/pre-migration-backup.sql
```

(`~`, not the repo directory — a dump inside the checkout can be committed by
accident.)

#### B.12.8 First run

Commit the pipeline files and push to `main`. Then watch GitHub → **Actions**:

| Stage | Expect |
|---|---|
| `CI / Backend typecheck` | green |
| `CI / Migrations match schema` | green |
| `CI / Frontend build` | green |
| `Deploy / Build api`, `Build ai-agent` | ~3–6 min first time, ~1 min after (layer cache) |
| `Deploy / Migrate and deploy` | prints the `deploy.sh` output, ending `Deploy complete` |

If the instance is **stopped**, the deploy step is skipped on purpose — the
images still reach GHCR, and the next `demo-up` picks them up. The run stays
green and the reason appears in the job summary.

Verify on the server:

```bash
docker compose -f docker-compose.yml -f docker-compose.demo.yml exec postgres \
  psql -U "$DB_USER" -d "$DB_NAME" -c '\dt'                      # now 8 tables
docker compose -f docker-compose.yml -f docker-compose.demo.yml exec postgres \
  psql -U "$DB_USER" -d "$DB_NAME" -c 'select * from drizzle.__drizzle_migrations'
curl -s https://hireiq.duckdns.org/health
```

#### B.12.9 Working with migrations from now on

**Never edit a migration that has been applied.** The migrator records a hash;
changing an applied file does not re-run it and puts the recorded history out of
step with the database.

```bash
cd backend
# 1. edit src/db/schema.ts
npm run db:generate          # writes the next NNNN_*.sql — read it before committing
git add src/db/migrations
git commit -m "feat(db): <what changed>"
```

CI fails the pull request if `schema.ts` changed without a matching migration,
which is the check that keeps the two from drifting.

> **`deploy.sh` runs migrations against the still-running old API.** Additive
> changes (new table, new nullable column) are fine. A destructive one —
> dropping or renaming a column the live code still selects — breaks the API for
> the seconds between `migrate` and `up -d`. For those, do it in two deploys:
> ship code that no longer uses the column, then drop it.

---

## Part C — Every demo (3 minutes of work)

| When | Do |
|---|---|
| 15 min before | `~/demo-up.sh` (~2 min). Open https://<project>.vercel.app, log in. |
| 5 min before | Incognito window: join a test interview for 10 seconds. Confirms LiveKit, the agent and your mic. |
| During | Nothing. If audio fails, LiveKit Cloud → **Sessions** shows live rooms. |
| After | `~/demo-down.sh`. |

Changed Wi-Fi since setup? SSH hangs. Fix: EC2 → **Security Groups** →
`ai-interview-demo-sg` → **Edit inbound rules** → SSH row → Source **My IP**.

---

## Part D — Updating code

### D.1 With the pipeline (after B.12)

| What changed | What to do |
|---|---|
| Frontend | Push to `main`. Vercel redeploys in ~2 min. |
| Backend / agent | Push to `main`. Actions builds, pushes to GHCR and deploys. ~4 min. |
| Database schema | `cd backend && npm run db:generate`, **commit the SQL**, push. `deploy.sh` applies it before the new image starts. |
| A `.env` value | Still manual — `.env` lives only on the server and is not in git. Edit it, then `… up -d --force-recreate <service>`. |
| A Vercel env var | Settings → Environment Variables → edit → **Redeploy** (mandatory for `NEXT_PUBLIC_*`) |
| `docker-compose*.yml`, `Caddyfile`, `deploy.sh` | Push to `main`; the deploy `git checkout`s the new commit before running. Note a change to `deploy.sh` itself takes effect on the *next* deploy, since the running copy was read before the checkout. |

If the instance is stopped when you push, the deploy step skips with a note in
the job summary. The images are in GHCR; the next `demo-up` pulls them.

### D.2 Without the pipeline (manual fallback)

Still valid, and what to use if Actions is down or you are mid-debug:

```bash
cd ~/ai-interview-platform && git pull
docker compose -f docker-compose.yml -f docker-compose.demo.yml up -d --build
docker compose -f docker-compose.yml -f docker-compose.demo.yml run --rm api node dist/db/migrate.js
```

Note the third line: once B.12 is done, **apply migrations with `migrate.js`,
not `drizzle-kit push`**. Mixing the two is what puts the recorded history out
of step with the database.

To pull the CI-built images by hand instead of rebuilding locally, add
`-f docker-compose.ghcr.yml` and run `infra/deploy.sh`.

### D.3 What never repeats

Nothing in Part B repeats. LiveKit keys, the webhook, DuckDNS, the Elastic IP,
Docker, swap, the Vercel project, the IAM roles and the GHCR login are all
permanent. The frontend half is automatic — Vercel's Branch Tracking creates a
Production Deployment on every push to `main`.

> ### ⚠ Commit the two server-local files *before* enabling B.12
>
> `docker-compose.demo.yml` is untracked on the box, and `infra/Caddyfile` is
> **modified relative to the repo**. That second one is not just untidy — it
> breaks the pipeline:
>
> `infra/deploy.sh` is reached via `git checkout -f <SHA>`, and **`-f` discards
> local modifications to tracked files**. The first deploy would silently
> replace the server's working Caddyfile with the repo's version, and Caddy
> would come back with the wrong hostname or routing. The untracked
> `docker-compose.demo.yml` survives a checkout, but losing the instance still
> loses it — along with the reasoning behind the MinIO removal.
>
> ```bash
> cd ~/ai-interview-platform
> git status --porcelain                 # confirm what actually differs
> git diff infra/Caddyfile               # read this before committing it
> git add docker-compose.demo.yml infra/Caddyfile
> git commit -m "chore: demo compose override and Caddyfile for the EC2 deployment"
> git push origin main
> ```
>
> After this, `git checkout -f` is a no-op on those files rather than a
> regression. (The push triggers a Vercel redeploy, which is harmless.)

---

## Part E — Troubleshooting

### E.1 Deployment and runtime

| Symptom | Likely cause | Fix |
|---|---|---|
| Site loads, every action "network error" | AWS server stopped, or DuckDNS not pointing at the Elastic IP | `~/demo-up.sh`; `nslookup <name>.duckdns.org` |
| Actions return **404** from Vercel | `BACKEND_URL` missing on Vercel, so no rewrite | add it, **Redeploy** |
| Browser console shows **CORS** error | `NEXT_PUBLIC_API_URL` is not the site's own URL (browser calls AWS directly) | set it to `https://<project>.vercel.app`, **Redeploy** |
| Login works but refresh logs you out | same cause as CORS row: calls are bypassing the proxy | same fix |
| `https://<name>.duckdns.org` certificate error | Caddy could not get a cert | ports 80 + 443 open; DuckDNS IP correct; `logs caddy` |
| Interview room opens, no audio | LiveKit URL/key mismatch, or free minutes used up | compare `.env` with LiveKit → Keys; LiveKit → Usage |
| AI never speaks | `ai-agent` never connected to LiveKit, crashed, or an AI key is bad | `logs ai-agent`. `401, message='Invalid response status'` at `wss://…/agent` = wrong `LIVEKIT_API_KEY`/`SECRET` pair (B.2) — check the secret's **length**, 32+. `restart: unless-stopped` masks the crash loop; compare the agent's uptime with the other containers' and check `docker inspect -f '{{.RestartCount}}'` |
| `ai-agent` uptime much shorter than the other containers | It is crash-looping; the worker exits after 16 failed retries and is restarted | `logs ai-agent` and `docker inspect -f 'restarts={{.RestartCount}}' ai-interview-platform-ai-agent-1` |
| Agent log shows a `loop_monitor.py` traceback at startup | Loading the Silero VAD model blocked the event loop | Harmless on a `t3.micro` — a slow-machine warning, not a failure |
| Interview status never updates after the call | Webhook not reaching the API, or rejected. **400** = signing key ≠ `LIVEKIT_API_KEY`/`SECRET` in `.env` (B.2). **415** = the API build predates the `application/webhook+json` parser in `backend/src/routes/webhooks.ts`. Timeout = EC2 stopped | LiveKit → Settings → Webhooks → `demo-ec2` → delivery log; URL must be `https://hireiq.duckdns.org/api/v1/webhooks/livekit`; on 400 **delete and recreate the webhook** against the right key — the signing key cannot be edited (B.2); on 415 `git pull` and rebuild (Part D) |
| Vercel build fails | Root Directory not `frontend` | Settings → General → Root Directory |
| `ssh` hangs | Your IP changed | Security group SSH rule → **My IP** |
| First build killed / very slow | Out of RAM on `t3.small` | use `t3.medium`, or add swap: `sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile` |
| AWS console shows nothing | Wrong region selected | top-right region dropdown → the region from B.3.1 |
| `ssh` **times out** (not "refused") | The instance is stopped, or the SG drops your IP | Probe both ports. **22 and 443 both time out** → instance stopped (or the Elastic IP came unassociated). **443 refused but 22 times out** → instance is up, it is the SG rule. Note 443 *refused* is correct before B.8 — nothing listens there until Caddy runs |
| `ssh` times out from a new office / network | The B.3.2 SSH rule is pinned to a different "My IP" | SG → **Add rule** (don't edit) → SSH → My IP, so both machines keep access. First rule out a corporate block on outbound 22 with `Test-NetConnection github.com -Port 22` |
| Windows: `UNPROTECTED PRIVATE KEY FILE` | `chmod 400` is a Unix concept; Windows checks ACLs | `icacls "$env:USERPROFILE\.ssh\<key>.pem" /inheritance:r /grant:r "${env:USERNAME}:R"` |
| `pull access denied for minio/minio` during the build | MinIO's images are no longer anonymously pullable | Expected — MinIO is disabled in `docker-compose.demo.yml` (B.6.3). Confirm it is not a Docker Hub problem by pulling `postgres:16-alpine`, which still works |
| Vercel: *"requires a Vercel Pro plan"* | The repo is private **and** owned by a GitHub org | See the options in B.9 step 1 |
| Vercel env var value can't be read back | It was saved with Type **Secret** (write-only) | Delete and re-add as **Config** — Secret cannot be converted (B.9 step 3) |
| Login fails with **"Failed to fetch"** | The browser never completed the request | DevTools → Network → *Request URL*. `http://localhost:4000` = `NEXT_PUBLIC_API_URL` unset at build; a different `.vercel.app` = it points at the wrong site (B.9 step 5) |
| **401** on `/api/v1/auth/refresh` at page load | None — this is correct | The app is asking "do I have a session?" and the answer is no. `refreshAccessToken()` returns `null` and shows the login form |

### E.2 Pipeline (B.12)

| Symptom | Likely cause | Fix |
|---|---|---|
| `relation "invitations" does not exist` | The schema was applied by `drizzle-kit push` before that table existed | Run the baseline migration (B.12.7). `\dt` should show **8** tables, not 7 |
| Deploy step: `InvalidInstanceId` | SSM cannot see the instance — no instance profile, agent not registered yet, or the box is stopped | `aws ssm describe-instance-information` must list it as `Online` (B.12.2). Allow ~5 min after attaching the role |
| Deploy hangs, then `TimedOut` after 10 min | `git fetch` is prompting for credentials on the server | Run the B.12.6 check by hand. Add a read-only deploy key |
| `Error response from daemon: denied` on `docker compose pull` | The server is not logged in to GHCR, or the PAT expired | Redo B.12.5. Confirm with `docker pull ghcr.io/ai-virtual-interviewer/ai-interview-platform/api:latest` |
| `Not authorized to perform sts:AssumeRoleWithWebIdentity` | The trust policy `sub` does not match | It must be `repo:AI-virtual-interviewer/ai-interview-platform:ref:refs/heads/main`. A run from a branch or a fork will not match — by design (B.12.3) |
| `Credentials could not be loaded` in the deploy job | `id-token: write` permission missing, or `AWS_DEPLOY_ROLE_ARN` unset | Both are required; the secret name is case-sensitive |
| CI: *"schema.ts was changed without a matching migration"* | Someone edited `schema.ts` and did not run `db:generate` | `cd backend && npm run db:generate`, commit `src/db/migrations/`, push |
| Deploy succeeded but the site shows old behaviour | Vercel deploys the frontend, Actions deploys the server — they are independent | Check both. A `NEXT_PUBLIC_*` change needs a Vercel **Redeploy**, not a server deploy |
| Deploy job says "skipped" and is still green | The instance was stopped | Intended. Images are in GHCR; `demo-up` picks them up |
| `docker compose` errors on `!reset` | Compose older than v2.24 | `docker compose version` — the server runs v5.7.0, so this means you are on a different machine |

---

## Part F — Limits, gaps and the calendar

### F.0 Credentials that expire (and fail silently)

Two credentials can lapse and take the pipeline or the demo down. Neither
announces itself — both fail with messages that read like a misconfiguration,
which is the expensive part.

| Credential | Where | On expiry you see | Fix |
|---|---|---|---|
| **GHCR pull token** (classic PAT, `read:packages`) | `/home/ubuntu/.docker/config.json` on the server | deploy fails at `compose pull` with `unauthorized` | rotate, see below |
| **Deepgram / Groq / Gemini keys** | `.env` on the server | `healthcheck.py` fails the deploy and names the provider | new key in `.env`, recreate `ai-agent` |

`unauthorized` from GHCR looks identical to a wrong image name or a permissions
problem. It usually is not — check the token's expiry first. Note that GHCR
answers **`denied`** for an image that does not exist and **`unauthorized`** for
one that exists but is not readable, so the two cases are distinguishable:

```bash
docker manifest inspect ghcr.io/ai-virtual-interviewer/ai-platform/api:latest
```

**Rotating the GHCR token:**

```bash
# github.com → Settings → Developer settings → Tokens (classic)
#   → Generate new token, scope: read:packages ONLY
ssh -i ~/.ssh/Ai-Platform.pem ubuntu@hireiq.duckdns.org
read -s -p "GHCR token: " PAT          # paste ONCE, then Enter
echo "len=${#PAT} prefix=${PAT:0:4}"   # want len=40 prefix=ghp_
echo "$PAT" | docker login ghcr.io -u <github-user> --password-stdin
unset PAT
docker manifest inspect ghcr.io/ai-virtual-interviewer/ai-platform/api:latest >/dev/null && echo OK
```

> Run those lines **one at a time**. Pasting the block in one go makes `read`
> swallow the next line as the token value, and you get `denied: denied` with a
> perfectly valid token.

Set a calendar reminder ten days before the token expires, or issue it without
an expiry — for a demo box, a surprise outage mid-demo is worse than a
long-lived read-only token.

### F.0.1 AWS account hygiene

The initial setup was done as the **root** user. Root cannot be scoped down and
its access cannot be limited, so it should not be used for routine work. Create
an admin IAM user (IAM → Users → Create user → attach `AdministratorAccess`),
enable MFA on both it and root, then use the IAM user from then on. Root stays
for the handful of things that genuinely require it, such as closing the account
or changing the support plan.

The deploy role (`github-deploy-role`) is already least-privilege: it can call
`ec2:DescribeInstances`, and `ssm:SendCommand` against **one** instance with
**one** document. A compromised workflow cannot reach anything else.

### F.1 Free-tier limits

| Resource | Free allowance | At the limit | Check at |
|---|---|---|---|
| LiveKit participant-minutes | 5,000 / month (≈ 50–80 demo interviews) | new calls fail, no charge | cloud.livekit.io → Usage |
| LiveKit concurrent connections | 100 | plenty | — |
| AWS credit | 100 USD + 100 USD, up to 6 months | pay-as-you-go begins | Billing → Credits |
| Vercel Hobby | 100 GB bandwidth / month; proxied API responses count | throttled | vercel.com → Usage |
| Vercel rewrite timeout | ~30 s per proxied request | slow requests fail | — (none in this app are that slow) |
| Deepgram | 200 USD credit | STT stops | console.deepgram.com |
| Gemini free tier | ~1,500 req/day | LLM errors → set `LLM_PROVIDER=groq` | aistudio.google.com |
| Groq free tier | 30 req/min | slow replies | console.groq.com |

**Calendar reminder for month 5** after AWS signup: decide whether to keep
paying (~6 USD/month stopped, ~13 USD/month if left running on the `t3.micro`)
or shut down. Note that stop/start therefore saves only ~7.60 USD/month at this
instance size — on a `t3.medium` it would be ~24 USD/month, which is where the
"always shut it down" advice originally came from.

### F.2 Known gaps of this demo setup

1. **No interview recordings, and no object storage at all.** Egress is
   disabled, and MinIO was removed from the stack on 2026-12-01 (B.6.3) — its
   images are no longer anonymously pullable, and nothing in the demo path used
   it. `GET /api/v1/sessions/:id/recording` therefore returns 404, as it already
   did. To add recording: enable **Egress** in LiveKit Cloud writing to a real
   **AWS S3** bucket, and point `MINIO_*` in `.env` at that bucket
   (`storage.service.ts` is the AWS SDK and S3-compatible already). Cloud egress
   could never reach a MinIO inside the server, so S3 was always the real path.
   ~30-minute addition.
2. **No automatic database backups.** Before milestones: EC2 → **Volumes** →
   select → **Actions → Create snapshot**. Costs cents.
3. ~~**Schema via `drizzle-kit push`.**~~ **Fixed by B.12** — the schema now
   moves through committed, reviewable migration files, applied by
   `dist/db/migrate.js` as a deploy step, with a CI check that fails any pull
   request where `schema.ts` and the migrations have drifted apart. If you have
   not done B.12, this gap still stands.
4. **Refresh cookie not marked `Secure`.** Works because everything is HTTPS,
   but add `secure: process.env.NODE_ENV === "production"` in
   `backend/src/routes/auth.ts` before a pilot.
5. **Docker images are `latest`.** Pin versions in `docker-compose.yml` before a
   long-running pilot.
6. **DuckDNS is a hobby service.** Fine for demos; a paid pilot should move to a
   real domain (then B.9's proxy is still fine, or go direct per `DEPLOYMENT.md`).

---

## Part G — Checklist (print this)

### What is actually deployed (2026-12-01)

| | |
|---|---|
| Frontend | `https://ai-platform-demo-one.vercel.app` (Vercel Hobby, root `frontend`) |
| API | `https://hireiq.duckdns.org` → Caddy → `api:4000` |
| EC2 | `<EC2_INSTANCE_ID>`, `us-east-1`, **`t3.micro`**, Ubuntu **26.04 LTS**, 28 GiB disk, 4 GB swap |
| Elastic IP | `<ELASTIC_IP>` |
| Containers | 5: `caddy`, `api`, `ai-agent`, `postgres`, `redis` (no MinIO) |
| Docker | 29.9.3, Compose v5.7.0 |
| LiveKit | project `Ai-interview`, key `<LIVEKIT_API_KEY>`, webhook `demo-ec2` signed with the same key |
| Repo HEAD on server | `4cb066f` (PR #9 — the deepgram/openai plugin declarations) |
| Schema | **7** tables via `drizzle-kit push` — `schema.ts` defines **8**; `invitations` is missing (B.8, B.12.7) |
| Deploys | Manual (`git pull` + rebuild on the box). B.12 replaces this with Actions → GHCR → SSM |

**One-time** (status as of 2026-12-01)
- [x] Accounts: AWS, Vercel, DuckDNS, LiveKit, Deepgram, Gemini, Groq (B.1)
- [x] LiveKit project `Ai-interview`, key **`<LIVEKIT_API_KEY>`**, webhook `demo-ec2` → `hireiq.duckdns.org` signed with that key (B.2) — key rotated 2026-12-01; old `<previous LIVEKIT_API_KEY>` deleted
- [x] Region `us-east-1`; EC2 `<EC2_INSTANCE_ID>`, Ubuntu 26.04, **`t3.micro`** (deliberate), SG 22/80/443 (B.3) — root volume is 28 GiB ✅ (the earlier 8 GiB warning was stale)
- [x] `.pem` key (`Ai-Platform.pem`, **not** `ai-interview-demo.pem`) on the deploy machine (B.3.3)
- [x] Elastic IP `<ELASTIC_IP>` associated (B.3.4); budget alarm (B.3.5)
- [x] DuckDNS `hireiq.duckdns.org` → the Elastic IP (B.4)
- [x] Docker 29.9.3 + Compose v5.7.0 on the server, 4 GB swap in `/etc/fstab` (B.5)
- [x] `feat/recruiter-flow` merged (PR #8, `2aa4b0e`) **and** the agent plugin fix (PR #9, `4cb066f`, 2026-11-29) — the server clone must be at `4cb066f` or the AI never speaks (B.6.1)
- [x] Repo cloned (`main`); Caddyfile; `docker-compose.demo.yml` with MinIO disabled (B.6)
- [x] `.env` with fresh passwords **including `INTERNAL_API_KEY`**, `chmod 600` (B.7)
- [x] `up -d --build`; builder-stage `drizzle-kit push`; `/health` returns 200 over HTTPS with a valid cert (B.8) — ⚠ only **7** of 8 tables landed, see below
- [x] Agent `registered worker`, `restarts=0` (B.8)
- [x] Vercel project: root `frontend`, 3 env vars as **Config**, `NEXT_PUBLIC_API_URL` matches the assigned URL, `.env` origins updated (B.9)
- [ ] Full test interview passed; refresh keeps login; webhook updates status (B.10)
- [ ] *(optional)* AWS CLI configured; `demo-up` / `demo-down` work; server stopped (B.11) — worth ~7.60 USD/month at `t3.micro`; skipping it is a defensible choice
- [ ] `docker-compose.demo.yml` + `infra/Caddyfile` committed to the repo (Part D) — **required before B.12**, `git checkout -f` would otherwise overwrite the Caddyfile

**CI/CD and migrations** (B.12, optional but recommended)
- [ ] Server-local files committed (B.12.0) — the prerequisite above
- [ ] `AmazonSSMManagedInstanceCore` instance profile attached; instance shows `Online` in `describe-instance-information` (B.12.2)
- [ ] GitHub OIDC provider + `github-deploy-role`, trust policy pinned to `…:ref:refs/heads/main` (B.12.3)
- [ ] Secret `AWS_DEPLOY_ROLE_ARN`, variable `EC2_INSTANCE_ID` (B.12.4)
- [ ] Server logged in to GHCR with a `read:packages` PAT (B.12.5)
- [ ] `sudo -u ubuntu git fetch origin main` works **non-interactively** (B.12.6) — the silent killer; a prompt here looks like a 10-minute timeout
- [ ] `pg_dump` taken, baseline migration applied, `\dt` now shows **8** tables incl. `invitations` (B.12.7)
- [ ] First pipeline run green end to end (B.12.8)

**The two steps that have actually broken before** — watch these in B.10:
refresh-keeps-you-logged-in (step 2) and status-flips-to-completed (step 5).
If the invite step fails with *`relation "invitations" does not exist`*, that is
the missing table — fix it with B.12.7, not by re-running `push`.

**Every demo**
- [ ] `~/demo-up.sh` 15 min before
- [ ] test join 5 min before
- [ ] `~/demo-down.sh` after
