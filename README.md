# AI Interview Screening Platform

Real-time AI-powered interview platform for candidate practice (B2C) and employer screening (B2B).

## Tech Stack

- **Backend**: Node.js + Fastify + TypeScript + Drizzle ORM
- **Frontend**: Next.js 14 (App Router) + Tailwind CSS + LiveKit Components
- **AI Agent**: Python + LiveKit Agents (VoicePipelineAgent)
- **AI Providers**: Deepgram (STT) + Google Gemini (LLM) + Edge TTS (free)
- **Infrastructure**: PostgreSQL + Redis + MinIO + LiveKit (all via Docker)

## Full Setup Guide

For **detailed step-by-step instructions** including installation on any OS, troubleshooting, and screenshots, see **[SETUP.md](./SETUP.md)**.

## Prerequisites

1. **Docker Desktop** - [Download here](https://www.docker.com/products/docker-desktop/)
2. **Node.js 18+** - [Download here](https://nodejs.org)
3. **Python 3.10+** - [Download here](https://www.python.org/downloads/)
4. **API Keys** (free, no credit card):
   - **Deepgram**: Sign up at https://console.deepgram.com/signup ($200 free credit)
   - **Google Gemini**: Get key at https://aistudio.google.com/apikey (1500 req/day free)
   - **Edge TTS**: No key needed (completely free)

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

```bash
# Start PostgreSQL, Redis, MinIO, and LiveKit
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d
```

This starts:
- PostgreSQL on port 5432
- Redis on port 6379
- MinIO on port 9000 (console at 9001)
- LiveKit on port 7880

### Step 3: Start the Backend API

```bash
cd backend
npm install
npm run dev
```

Backend runs at http://localhost:4000

### Step 4: Start the Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend runs at http://localhost:3000

### Step 5: Start the AI Agent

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

### Step 6: Open the app

Go to http://localhost:3000

1. Register an account
2. Choose an interview template
3. Click "Start Interview"
4. Allow camera/microphone access
5. The AI interviewer will greet you and start asking questions
6. When done, view your scores and transcript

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
