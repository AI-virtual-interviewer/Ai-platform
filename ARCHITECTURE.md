# AI Interview Platform - Architecture Document

## Table of Contents

1. [System Overview](#1-system-overview)
2. [High-Level Architecture](#2-high-level-architecture)
3. [Component Deep Dive](#3-component-deep-dive)
4. [Data Flow](#4-data-flow)
5. [Database Schema](#5-database-schema)
6. [AI Pipeline](#6-ai-pipeline)
7. [API Reference](#7-api-reference)
8. [Real-Time Communication](#8-real-time-communication)
9. [Security](#9-security)
10. [Infrastructure](#10-infrastructure)

---

## 1. System Overview

The AI Interview Platform is a real-time, voice-based interview simulation system. Candidates join a video room and have a live conversation with an AI interviewer that listens, responds naturally, and evaluates performance.

### Key Capabilities

- Real-time voice conversation with AI interviewer
- Speech-to-text transcription (Deepgram)
- LLM-powered intelligent responses (Google Gemini)
- Text-to-speech audio output (Microsoft Edge TTS)
- Post-interview scoring and evaluation
- Multi-tenant support for B2B use cases
- Template-based interview customization

### Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 14, React, Tailwind CSS, LiveKit Client SDK |
| Backend API | Node.js, Fastify, Drizzle ORM, TypeScript |
| AI Agent | Python, LiveKit Agents SDK, Pydantic |
| Database | PostgreSQL 16 |
| Cache | Redis 7 |
| Object Storage | MinIO (S3-compatible) |
| Real-Time | LiveKit Server (WebRTC) |
| STT | Deepgram API |
| LLM | Google Gemini 2.0 Flash (via OpenAI-compatible adapter) |
| TTS | Microsoft Edge TTS (free, no API key) |
| VAD | Silero (local, runs on CPU) |

---

## 2. High-Level Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                         USER (Browser)                          │
│  ┌──────────────────────┐    ┌─────────────────────────────┐    │
│  │   Next.js Frontend   │    │  LiveKit Client SDK         │    │
│  │   (localhost:3000)   │    │  (WebRTC audio/video)       │    │
│  └──────────┬───────────┘    └──────────────┬──────────────┘    │
└─────────────┼───────────────────────────────┼───────────────────┘
              │ REST API                      │ WebRTC
              ▼                               ▼
┌─────────────────────────┐    ┌──────────────────────────────┐
│   Fastify Backend API   │    │     LiveKit Server           │
│   (localhost:4000)      │◄──►│     (localhost:7880)         │
│                         │    │                              │
│  - Auth (JWT)           │    │  - Room management           │
│  - Session CRUD         │    │  - WebRTC SFU               │
│  - Template management  │    │  - Agent dispatch            │
│  - Transcript storage   │    │  - Webhook events            │
│  - Evaluation storage   │    │                              │
└──────────┬──────────────┘    └──────────────┬───────────────┘
           │                                  │ WebSocket
           ▼                                  ▼
┌─────────────────────┐         ┌──────────────────────────────┐
│   PostgreSQL        │         │     Python AI Agent          │
│   (localhost:5432)  │         │                              │
│                     │         │  ┌────────┐  ┌────────────┐  │
│  - Users            │         │  │ Silero  │  │  Deepgram  │  │
│  - Templates        │         │  │  VAD    │  │   STT      │  │
│  - Sessions         │         │  └───┬────┘  └─────┬──────┘  │
│  - Transcripts      │         │      │             │         │
│  - Evaluations      │         │      ▼             ▼         │
│  - Job Postings     │         │  ┌─────────────────────┐     │
│                     │         │  │   Gemini LLM        │     │
│   Redis             │         │  │   (generates reply)  │     │
│   (localhost:6379)  │         │  └──────────┬──────────┘     │
│                     │         │             │                │
│   MinIO             │         │             ▼                │
│   (localhost:9000)  │         │  ┌─────────────────────┐     │
│   - Recordings      │         │  │   Edge TTS          │     │
│   - Assets          │         │  │   (speaks reply)     │     │
└─────────────────────┘         │  └─────────────────────┘     │
                                └──────────────────────────────┘
```

---

## 3. Component Deep Dive

### 3.1 Frontend (`frontend/`)

**Framework:** Next.js 14 (App Router) with Tailwind CSS

**Pages:**

| Route | File | Purpose |
|-------|------|---------|
| `/` | `app/page.tsx` | Landing page |
| `/login` | `app/(auth)/login/page.tsx` | User login form |
| `/register` | `app/(auth)/register/page.tsx` | User registration form |
| `/practice` | `app/practice/page.tsx` | Browse & start interviews |
| `/interview/[id]` | `app/interview/[id]/page.tsx` | Live interview room |
| `/results/[id]` | `app/results/[id]/page.tsx` | Scores, transcript, feedback |
| `/dashboard` | `app/dashboard/page.tsx` | Interview history & stats |
| `/dashboard/templates` | `app/dashboard/templates/page.tsx` | Manage templates (admin) |
| `/dashboard/jobs` | `app/dashboard/jobs/page.tsx` | Job postings (B2B) |

**Key Components:**

- `interview-room.tsx` - LiveKit video room with mic/camera controls, echo cancellation
- `transcript-viewer.tsx` - Real-time transcript sidebar (polls every 3s)
- `evaluation-card.tsx` - Score display with charts
- `navbar.tsx` - Navigation with auth state

**API Client (`lib/api.ts`):**
- Centralized HTTP client with JWT auth
- Automatic token refresh on 401 responses
- All API calls exported as named functions

**Auth (`lib/auth.ts`):**
- JWT access token stored in `localStorage`
- Refresh token stored in HTTP-only cookie
- `isAuthenticated()` helper for route guards

### 3.2 Backend API (`backend/`)

**Framework:** Fastify with TypeScript

**Architecture:** Route-based with service layer

```
backend/src/
├── server.ts              # Entry point, plugin registration
├── db/
│   ├── index.ts           # Drizzle ORM connection (PostgreSQL)
│   └── schema.ts          # All table definitions
├── middleware/
│   ├── auth.ts            # JWT verification guard
│   └── tenant.ts          # Multi-tenant scoping
├── routes/
│   ├── auth.ts            # POST /register, /login, /refresh, GET /me
│   ├── sessions.ts        # CRUD + LiveKit integration + internal APIs
│   ├── templates.ts       # Template CRUD
│   ├── evaluations.ts     # Score viewing & comparison
│   ├── jobs.ts            # Job postings (B2B feature)
│   └── webhooks.ts        # LiveKit event receiver
└── services/
    ├── livekit.service.ts # Room creation, token generation, agent dispatch
    └── storage.service.ts # MinIO signed URL generation
```

**Key Design Decisions:**
- `dotenv` loads `../.env` (root-level env file shared across all services)
- LiveKit config is read lazily (at call time, not module load) to avoid import-order issues
- Internal endpoints (`/api/v1/internal/*`) have no auth — called by the AI agent only
- Sessions use UUID primary keys for security (not sequential IDs)

### 3.3 AI Agent (`ai-agent/`)

**Framework:** Python with LiveKit Agents SDK v1.5.6

**Architecture:** Voice Pipeline Agent

```
ai-agent/
├── agent.py               # Entry point, voice pipeline setup
├── config.py              # Pydantic settings (reads ../.env)
├── transcript.py          # TranscriptSync - batched API writes
├── evaluation.py          # Post-interview LLM scoring
├── prompts/
│   ├── system_prompt.py   # AI interviewer personality & rules
│   └── evaluation_prompt.py # Scoring rubric for evaluation
└── plugins/
    ├── factory.py         # Provider factory (STT/LLM/TTS selection)
    └── tts/
        └── edge_tts_plugin.py  # Custom Edge TTS adapter for LiveKit
```

**Voice Pipeline:**

```
Microphone Audio → Silero VAD → Deepgram STT → Gemini LLM → Edge TTS → Speaker Audio
                   (detects      (transcribes   (generates    (speaks
                    speech)       to text)        reply)       reply)
```

**Agent Lifecycle:**
1. Registers as a worker with LiveKit server on startup
2. When a room is created, LiveKit dispatches the agent via `AgentDispatch`
3. Agent connects to the room and waits for participant
4. Creates `Agent` with instructions (system prompt) and plugins
5. `AgentSession` handles the voice pipeline loop automatically
6. Transcript entries are buffered and flushed to backend every 2 seconds
7. On disconnect, runs evaluation and posts results

---

## 4. Data Flow

### 4.1 Interview Lifecycle (End-to-End)

```
Step 1: CREATE SESSION
────────────────────────────────────────────────────────
User clicks "Start Interview"
    │
    ▼
Frontend: POST /api/v1/sessions { templateId }
    │
    ▼
Backend:
    ├── Fetches template from PostgreSQL
    ├── Creates LiveKit room (with template metadata)
    ├── Dispatches AI agent to room (AgentDispatchClient)
    ├── Inserts session row (status: "scheduled")
    ├── Generates LiveKit JWT token for user
    └── Returns { session, livekitToken }
    │
    ▼
Frontend: Redirects to /interview/{sessionId}


Step 2: JOIN ROOM
────────────────────────────────────────────────────────
Frontend: POST /api/v1/sessions/{id}/join
    │
    ▼
Backend:
    ├── Updates session status → "in_progress"
    ├── Generates new LiveKit token
    └── Returns { livekitToken, roomName }
    │
    ▼
Frontend:
    ├── Connects to LiveKit via WebRTC (audio + video)
    ├── Starts polling GET /api/v1/sessions/{id}/transcript
    └── Starts elapsed timer


Step 3: LIVE INTERVIEW (Real-Time Voice Loop)
────────────────────────────────────────────────────────

    User speaks into microphone
         │
         ▼ (WebRTC audio stream)
    LiveKit Server
         │
         ▼ (WebRTC audio stream)
    AI Agent receives audio
         │
         ▼
    Silero VAD: Detects speech start/end
         │
         ▼ (audio segment)
    Deepgram STT: Converts speech → text
         │
         ├──► TranscriptSync: Buffers entry { speaker: "candidate", content: "..." }
         │
         ▼
    Gemini LLM: Generates contextual response
         │
         ├──► TranscriptSync: Buffers entry { speaker: "ai", content: "..." }
         │
         ▼
    Edge TTS: Converts response text → audio (MP3 → PCM)
         │
         ▼ (WebRTC audio stream)
    LiveKit Server
         │
         ▼ (WebRTC audio stream)
    User hears AI response through speakers

    [TranscriptSync flushes buffer every 2 seconds]
         │
         ▼
    Backend: POST /api/v1/internal/transcripts
         │
         ▼
    PostgreSQL: INSERT into transcript_entries

    [Frontend polls every 3 seconds]
         │
         ▼
    Backend: GET /api/v1/sessions/{id}/transcript
         │
         ▼
    Frontend: Renders live transcript in sidebar


Step 4: END INTERVIEW
────────────────────────────────────────────────────────
User clicks red phone button (or timer expires)
    │
    ▼
Frontend: POST /api/v1/sessions/{id}/end
    │
    ▼
Backend: Updates session status → "completed", sets endedAt
    │
    ▼
Frontend: Redirects to /results/{id}

Meanwhile, AI Agent detects participant disconnect:
    │
    ▼
Agent: Flushes remaining transcript entries
    │
    ▼
Agent: Fetches full transcript from GET /api/v1/sessions/{id}/transcript
    │
    ▼
Agent: Sends transcript to Gemini LLM with evaluation prompt
    │
    ▼
Gemini returns JSON:
    {
      overallScore: 75,
      technicalScore: 80,
      communicationScore: 70,
      confidenceScore: 65,
      problemSolvingScore: 85,
      summary: "The candidate demonstrated...",
      recommendation: "yes",
      perQuestionFeedback: [...]
    }
    │
    ▼
Agent: POST /api/v1/internal/evaluations
    │
    ▼
Backend: INSERT into evaluations table
Backend: UPDATE session status → "completed"


Step 5: VIEW RESULTS
────────────────────────────────────────────────────────
Frontend: GET /api/v1/sessions/{id}
    │
    ▼
Backend returns: { session, evaluation, template }
    │
    ▼
Frontend renders:
    ├── Overall score (circular chart)
    ├── Category scores (technical, communication, confidence, problem-solving)
    ├── AI recommendation (Strong Yes / Yes / Maybe / No / Strong No)
    ├── AI summary (written feedback)
    └── Full transcript (with timestamps)
```

### 4.2 Transcript Data Flow

```
Agent (Python)                    Backend (Node.js)               Frontend (React)
─────────────                     ────────────────                ────────────────

User speaks →
Deepgram transcribes →
add_entry("candidate", text)
    │
    ▼ (buffer, 2s interval)
POST /api/v1/internal/transcripts ─→ INSERT transcript_entries
    { sessionId, entries[] }

                                                           GET /api/v1/sessions/{id}/transcript
                                  SELECT * FROM            ←──── (polls every 3s)
                                  transcript_entries ──────────→ Render in sidebar
                                  WHERE session_id = ?
```

### 4.3 Authentication Flow

```
Register/Login
    │
    ▼
Backend: Creates JWT access token (15min) + refresh token (7d cookie)
    │
    ▼
Frontend: Stores accessToken in localStorage
    │
    ▼
All API calls: Authorization: Bearer <accessToken>
    │
    ▼
On 401 response:
    ├── POST /api/v1/auth/refresh (sends cookie)
    ├── Backend validates refresh token, issues new access token
    ├── Frontend stores new accessToken
    └── Retries original request
```

---

## 5. Database Schema

### Entity Relationship Diagram

```
tenants (1) ─────────── (N) users
   │                          │
   │                          │
   ├── (N) interview_templates │
   │         │                │
   │         │                │
   │         ├── (N) interview_sessions ──── (1) users (candidateId)
   │         │         │
   │         │         ├── (N) transcript_entries
   │         │         │
   │         │         └── (1) evaluations
   │         │
   │         └── (N) job_postings
   │
   └── (N) job_postings
```

### Tables

**`tenants`** - Organizations (B2B multi-tenancy)
| Column | Type | Description |
|--------|------|-------------|
| id | UUID (PK) | Unique tenant ID |
| name | VARCHAR(255) | Organization name |
| slug | VARCHAR(100) | URL-friendly identifier |
| plan | VARCHAR(50) | Subscription plan (free, pro, enterprise) |
| settings | JSONB | Tenant-specific config |

**`users`** - All user accounts
| Column | Type | Description |
|--------|------|-------------|
| id | UUID (PK) | Unique user ID |
| tenant_id | UUID (FK) | Optional org membership |
| email | VARCHAR(255) | Login email (unique) |
| password_hash | VARCHAR(255) | Bcrypt hash |
| full_name | VARCHAR(255) | Display name |
| role | VARCHAR(50) | candidate, interviewer, admin |
| auth_provider | VARCHAR(50) | email, google, etc. |

**`interview_templates`** - Reusable interview configurations
| Column | Type | Description |
|--------|------|-------------|
| id | UUID (PK) | Template ID |
| tenant_id | UUID (FK) | Owning organization |
| title | VARCHAR(255) | "Frontend Developer Screen" |
| role_type | VARCHAR(100) | "Frontend Engineer" |
| difficulty | VARCHAR(50) | easy, medium, hard |
| duration_minutes | INTEGER | Interview time limit |
| system_prompt | TEXT | Custom AI personality/instructions |
| questions | JSONB | Array of question objects |
| scoring_criteria | JSONB | Weighted scoring config |
| is_public | BOOLEAN | Visible to all users |

**`interview_sessions`** - Individual interview instances
| Column | Type | Description |
|--------|------|-------------|
| id | UUID (PK) | Session ID |
| template_id | UUID (FK) | Which template was used |
| candidate_id | UUID (FK) | Who took the interview |
| livekit_room_name | VARCHAR(255) | LiveKit room identifier |
| status | VARCHAR(50) | scheduled → in_progress → completed |
| recording_url | TEXT | MinIO path to recording |
| started_at | TIMESTAMP | When candidate joined |
| ended_at | TIMESTAMP | When interview ended |

**`transcript_entries`** - Every utterance in an interview
| Column | Type | Description |
|--------|------|-------------|
| id | UUID (PK) | Entry ID |
| session_id | UUID (FK) | Which interview |
| speaker | VARCHAR(20) | "candidate" or "ai" |
| content | TEXT | What was said |
| timestamp_ms | INTEGER | Milliseconds from interview start |
| confidence | REAL | STT confidence score (0-1) |

**`evaluations`** - AI-generated interview scores
| Column | Type | Description |
|--------|------|-------------|
| id | UUID (PK) | Evaluation ID |
| session_id | UUID (FK) | One-to-one with session |
| overall_score | INTEGER | 0-100 composite score |
| technical_score | INTEGER | 0-100 |
| communication_score | INTEGER | 0-100 |
| confidence_score | INTEGER | 0-100 |
| problem_solving_score | INTEGER | 0-100 |
| scores_detail | JSONB | Per-question feedback array |
| summary | TEXT | AI-written performance summary |
| recommendation | VARCHAR(50) | strong_yes, yes, maybe, no, strong_no |

**`job_postings`** - Public interview links (B2B feature)
| Column | Type | Description |
|--------|------|-------------|
| id | UUID (PK) | Job ID |
| tenant_id | UUID (FK) | Owning organization |
| template_id | UUID (FK) | Linked interview template |
| title | VARCHAR(255) | Job title |
| public_url_slug | VARCHAR(255) | Shareable URL path |
| is_active | BOOLEAN | Accepting new candidates |

---

## 6. AI Pipeline

### 6.1 Voice Activity Detection (VAD)

**Provider:** Silero VAD (runs locally, no API needed)

- Detects when the user starts and stops speaking
- Prevents the agent from interrupting mid-sentence
- Runs on CPU, no GPU required
- ~30ms latency

### 6.2 Speech-to-Text (STT)

**Provider:** Deepgram (cloud API)

- Streaming transcription of user's speech
- Supports multiple languages
- Returns confidence scores per utterance
- Free tier: $200 credit (~433 hours of audio)

### 6.3 Large Language Model (LLM)

**Provider:** Google Gemini 2.0 Flash (via OpenAI-compatible endpoint)

- Receives system prompt (interviewer personality + questions) at session start
- Maintains conversation context throughout the interview
- Generates contextual follow-up questions
- Also used for post-interview evaluation scoring
- Accessed via: `https://generativelanguage.googleapis.com/v1beta/openai`
- Free tier: 15 RPM, 1500 RPD

**System Prompt Structure:**
```
You are an AI interviewer conducting a professional interview.
[Rules: stay in character, one question at a time, be conversational]
[Role context: difficulty level, position type]
[Questions list with follow-ups]
```

### 6.4 Text-to-Speech (TTS)

**Provider:** Microsoft Edge TTS (completely free, no API key)

- Custom LiveKit plugin (`plugins/tts/edge_tts_plugin.py`)
- Converts LLM response text → MP3 audio → PCM frames
- Voice: `en-US-GuyNeural` (configurable)
- ~500ms latency for short responses

### 6.5 Evaluation Pipeline

```
Interview ends
    │
    ▼
Fetch full transcript from backend API
    │
    ▼
Build evaluation prompt:
    ├── Full transcript (formatted as [Interviewer]/[Candidate] dialogue)
    ├── Scoring criteria with weights (e.g., technical: 30%, communication: 25%)
    └── Evaluation rubric (JSON output format specification)
    │
    ▼
Send to Gemini LLM (temperature: 0.3 for consistency)
    │
    ▼
Parse JSON response:
    ├── Overall score (0-100)
    ├── Category scores (technical, communication, confidence, problem-solving)
    ├── Summary (2-3 paragraphs)
    ├── Recommendation (strong_yes → strong_no)
    └── Per-question feedback array
    │
    ▼
POST to backend → stored in evaluations table
```

---

## 7. API Reference

### Public Endpoints (require JWT)

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/v1/auth/register` | Create new account |
| POST | `/api/v1/auth/login` | Login, returns JWT |
| POST | `/api/v1/auth/refresh` | Refresh access token |
| GET | `/api/v1/auth/me` | Get current user |
| GET | `/api/v1/templates` | List interview templates |
| GET | `/api/v1/templates/:id` | Get template details |
| POST | `/api/v1/sessions` | Create interview session |
| GET | `/api/v1/sessions` | List user's sessions |
| GET | `/api/v1/sessions/:id` | Get session + evaluation |
| POST | `/api/v1/sessions/:id/join` | Join room, get LiveKit token |
| POST | `/api/v1/sessions/:id/end` | End interview |
| GET | `/api/v1/sessions/:id/transcript` | Get transcript entries |
| GET | `/api/v1/sessions/:id/evaluation` | Get evaluation scores |
| GET | `/api/v1/sessions/:id/recording` | Get recording URL |

### Internal Endpoints (no auth, agent only)

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/v1/internal/transcripts` | Batch insert transcript entries |
| POST | `/api/v1/internal/evaluations` | Submit evaluation scores |

### LiveKit Webhook

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/v1/webhooks/livekit` | Room/participant events |

---

## 8. Real-Time Communication

### LiveKit Architecture

```
┌──────────┐          ┌──────────────┐          ┌──────────┐
│  Browser  │◄── WebRTC ──►│  LiveKit SFU  │◄── WebRTC ──►│ AI Agent │
│  (User)   │          │  (Server)     │          │ (Python) │
└──────────┘          └──────────────┘          └──────────┘
```

**LiveKit Server** acts as a Selective Forwarding Unit (SFU):
- Routes audio/video streams between participants
- Handles WebRTC negotiation, ICE candidates, DTLS
- Manages room lifecycle and participant state
- Dispatches AI agents to rooms on demand

**Ports:**
- `7880` - HTTP/WebSocket (signaling)
- `7881` - RTC over TCP
- `7882/udp` - RTC over UDP

**Agent Dispatch Flow:**
1. Backend creates room via `RoomServiceClient.createRoom()`
2. Backend dispatches agent via `AgentDispatchClient.createDispatch()`
3. LiveKit notifies registered agent worker
4. Agent's `entrypoint()` function is called with `JobContext`
5. Agent connects to room and starts voice pipeline

---

## 9. Security

### Authentication
- **JWT Access Tokens** - 15-minute expiry, stored in localStorage
- **Refresh Tokens** - 7-day expiry, stored in HTTP-only cookies
- **Password Hashing** - bcrypt with salt rounds

### Authorization
- Route-level `authGuard` middleware validates JWT on every request
- Users can only access their own sessions (candidateId check)
- Internal API endpoints are unauthenticated (network-level isolation in production)

### LiveKit Security
- Room access controlled via signed JWT tokens (API key + secret)
- Tokens grant specific permissions (publish, subscribe, room access)
- Tokens have short TTL (10 minutes)

### Data Protection
- Session IDs are UUIDs (not guessable sequential integers)
- Recording URLs are signed with expiry (MinIO presigned URLs)
- API keys stored in `.env` file (git-ignored)

---

## 10. Infrastructure

### Docker Services (Development)

| Service | Image | Purpose | Persistent Storage |
|---------|-------|---------|--------------------|
| PostgreSQL | postgres:16-alpine | Primary database | `postgres_data` volume |
| Redis | redis:7-alpine | Cache & job queue | `redis_data` volume |
| MinIO | minio/minio:latest | Recording/asset storage | `minio_data` volume |
| LiveKit | livekit/livekit-server:latest | WebRTC server | None (stateless) |
| MinIO Init | minio/mc:latest | Creates storage buckets | None (runs once) |

### Environment Configuration

All services share a single `.env` file at the project root:
- Database credentials (`DB_USER`, `DB_PASSWORD`, `DATABASE_URL`)
- LiveKit keys (`LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`)
- AI provider keys (`DEEPGRAM_API_KEY`, `GOOGLE_API_KEY`)
- Service URLs (`LIVEKIT_URL`, `API_BASE_URL`, `NEXT_PUBLIC_API_URL`)

### Production Considerations

- **Caddy** reverse proxy for HTTPS termination (configured in `infra/Caddyfile`)
- **LiveKit Egress** service for server-side recording (configured in `infra/egress.yaml`)
- All services have `restart: unless-stopped` policy
- Health checks on PostgreSQL and Redis for dependency ordering
- Database initialized via `infra/init-db.sql` on first boot

---

## Appendix: File Map

```
ai-interview-platform/
├── .env                          # Environment variables (all services)
├── docker-compose.yml            # Production Docker setup
├── docker-compose.dev.yml        # Dev overrides (infra only)
├── ARCHITECTURE.md               # This document
├── SETUP.md                      # Installation guide
├── README.md                     # Project overview
│
├── frontend/                     # Next.js 14 + React + Tailwind
│   └── src/
│       ├── app/                  # Pages (App Router)
│       ├── components/           # Reusable UI components
│       └── lib/                  # API client, auth helpers
│
├── backend/                      # Fastify + TypeScript API
│   └── src/
│       ├── server.ts             # Entry point
│       ├── db/                   # Database connection + schema
│       ├── middleware/            # Auth guard, tenant scoping
│       ├── routes/               # REST API endpoints
│       └── services/             # LiveKit, MinIO integrations
│
├── ai-agent/                     # Python AI interviewer
│   ├── agent.py                  # Voice pipeline entry point
│   ├── config.py                 # Settings (Pydantic)
│   ├── transcript.py             # Real-time transcript sync
│   ├── evaluation.py             # Post-interview scoring
│   ├── prompts/                  # System & evaluation prompts
│   └── plugins/                  # STT/LLM/TTS provider factory
│
└── infra/                        # Infrastructure configs
    ├── livekit.yaml              # LiveKit server config
    ├── egress.yaml               # Recording service config
    ├── Caddyfile                 # Reverse proxy config
    └── init-db.sql               # Database schema + seed data
```
