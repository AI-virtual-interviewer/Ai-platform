# AI Interview Platform - Local Setup Guide

Complete step-by-step guide to run this project locally on Windows, macOS, or Linux.

---

## Table of Contents

1. [System Requirements](#1-system-requirements)
2. [Install Prerequisites](#2-install-prerequisites)
3. [Get Free API Keys](#3-get-free-api-keys)
4. [Clone & Configure](#4-clone--configure)
5. [Start Infrastructure (Docker)](#5-start-infrastructure-docker)
6. [Start Backend API](#6-start-backend-api)
7. [Start Frontend](#7-start-frontend)
8. [Start AI Agent](#8-start-ai-agent)
9. [Using the App](#9-using-the-app)
10. [Stopping the App](#10-stopping-the-app)
11. [Troubleshooting](#11-troubleshooting)
12. [Project Structure Reference](#12-project-structure-reference)

---

## 1. System Requirements

| Requirement | Minimum | Recommended |
|-------------|---------|-------------|
| RAM | 8 GB | 16 GB |
| Disk Space | 5 GB free | 10 GB free |
| CPU | 4 cores | 8 cores |
| OS | Windows 10+, macOS 12+, Ubuntu 20.04+ | Latest stable |
| Browser | Chrome, Firefox, Edge (latest) | Chrome |
| Network | Stable internet (for AI API calls) | Broadband |
| Webcam/Mic | Required for interviews | Built-in or USB |

---

## 2. Install Prerequisites

You need 4 tools installed. Follow the instructions for your OS.

### 2.1 Node.js (v18 or higher)

**Check if installed:**
```bash
node --version
npm --version
```

**Install if needed:**

| OS | Method |
|----|--------|
| Windows | Download installer from https://nodejs.org (LTS version) |
| macOS | `brew install node` or download from https://nodejs.org |
| Linux (Ubuntu) | `curl -fsSL https://deb.nodesource.com/setup_20.x \| sudo -E bash - && sudo apt install -y nodejs` |

### 2.2 Python (v3.10 or higher)

**Check if installed:**
```bash
python --version
# or on some systems:
python3 --version
```

**Install if needed:**

| OS | Method |
|----|--------|
| Windows | Download from https://www.python.org/downloads/ (check "Add to PATH" during install) |
| macOS | `brew install python` or download from https://www.python.org/downloads/ |
| Linux (Ubuntu) | `sudo apt install python3 python3-pip python3-venv` |

### 2.3 Docker Desktop

**Check if installed:**
```bash
docker --version
docker compose version
```

**Install if needed:**

| OS | Method |
|----|--------|
| Windows | Download from https://www.docker.com/products/docker-desktop/ (requires WSL2 on Windows) |
| macOS | Download from https://www.docker.com/products/docker-desktop/ |
| Linux (Ubuntu) | See below |

**Linux Docker install:**
```bash
# Install Docker Engine
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER
# Log out and back in, then:
docker --version

# Install Docker Compose plugin
sudo apt install docker-compose-plugin
docker compose version
```

**Windows WSL2 note:** Docker Desktop on Windows requires WSL2. If prompted during install, follow the instructions to enable it. You may need to restart your computer.

**After installing Docker Desktop:**
1. Open Docker Desktop
2. Wait until it says "Docker Desktop is running" (green icon in system tray)
3. Verify: `docker run hello-world`

### 2.4 Git (optional, for cloning)

**Check if installed:**
```bash
git --version
```

**Install if needed:**

| OS | Method |
|----|--------|
| Windows | Download from https://git-scm.com/download/win |
| macOS | `xcode-select --install` or `brew install git` |
| Linux | `sudo apt install git` |

---

## 3. Get Free API Keys

You need 2 API keys. Both are free and do NOT require a credit card.

### 3.1 Deepgram API Key (Speech-to-Text)

1. Go to https://console.deepgram.com/signup
2. Sign up with email or Google (no credit card needed)
3. You get **$200 free credit** (~433 hours of audio)
4. Go to **API Keys** in the left sidebar
5. Click **Create a New API Key**
6. Name it anything (e.g., "interview-platform")
7. Copy the key - you'll need it in Step 4

### 3.2 Google Gemini API Key (LLM)

1. Go to https://aistudio.google.com/apikey
2. Sign in with your Google account
3. Click **Create API Key**
4. Select any Google Cloud project (or create one - it's free)
5. Copy the key - you'll need it in Step 4

### 3.3 Edge TTS (Text-to-Speech)

No setup needed. Edge TTS is completely free and requires no API key.

### 3.4 Groq API Key (Optional backup LLM)

1. Go to https://console.groq.com/keys
2. Sign up with email or Google
3. Click **Create API Key**
4. Copy the key

---

## 4. Clone & Configure

### 4.1 Get the project

If you have the project folder already, skip to 4.2.

```bash
# If cloning from a repository:
git clone <repository-url> ai-interview-platform
cd ai-interview-platform
```

Or if you have the folder, open a terminal in the project root:

```bash
# Windows (PowerShell or Git Bash)
cd C:\Users\YourName\Desktop\ai-interview-platform

# macOS / Linux
cd ~/Desktop/ai-interview-platform
```

### 4.2 Create the environment file

```bash
# Copy the example env file
cp .env.example .env
```

**On Windows (if cp doesn't work):**
```powershell
copy .env.example .env
```

### 4.3 Add your API keys

Open `.env` in any text editor (VS Code, Notepad, nano, etc.) and replace these lines:

```env
DEEPGRAM_API_KEY=your-deepgram-api-key-here
GOOGLE_API_KEY=your-google-api-key-here
```

Replace `your-deepgram-api-key-here` and `your-google-api-key-here` with the actual keys you got in Step 3.

**Leave everything else as-is.** The defaults work for local development.

---

## 5. Start Infrastructure (Docker)

Make sure Docker Desktop is running (check for the whale icon in your system tray/menu bar).

Open a terminal in the project root and run:

```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml up -d
```

**What this starts:**

| Service | Port | Purpose |
|---------|------|---------|
| PostgreSQL | 5432 | Database |
| Redis | 6379 | Cache & job queue |
| MinIO | 9000 (API), 9001 (Console) | Recording storage |
| LiveKit | 7880, 7881, 7882 | Real-time video/audio server |

**First run will take 2-5 minutes** to download Docker images.

**Verify everything is running:**
```bash
docker compose ps
```

You should see 5 containers with status "Up" (postgres, redis, minio, livekit, minio-init).

**Verify individual services:**
```bash
# Database
docker compose exec postgres pg_isready
# Should output: accepting connections

# Redis
docker compose exec redis redis-cli ping
# Should output: PONG

# MinIO Console (open in browser)
# http://localhost:9001
# Login: minioadmin / minioadmin123
```

---

## 6. Start Backend API

Open a **new terminal** (keep Docker running in the background).

```bash
cd backend
npm install
```

**First install takes 1-2 minutes.** Then start the server:

```bash
npm run dev
```

**Expected output:**
```
Backend API running on http://localhost:4000
```

**Verify:** Open http://localhost:4000/health in your browser. You should see:
```json
{"status":"ok","timestamp":"..."}
```

**Leave this terminal running.**

---

## 7. Start Frontend

Open another **new terminal**.

```bash
cd frontend
npm install
```

**First install takes 1-2 minutes.** Then start the dev server:

```bash
npm run dev
```

**Expected output:**
```
  ▲ Next.js 14.x.x
  - Local: http://localhost:3000
```

**Verify:** Open http://localhost:3000 in your browser. You should see the landing page.

**Leave this terminal running.**

---

## 8. Start AI Agent

Open another **new terminal**.

### 8.1 Create Python virtual environment

**Windows:**
```bash
cd ai-agent
python -m venv venv
venv\Scripts\activate
```

**macOS / Linux:**
```bash
cd ai-agent
python3 -m venv venv
source venv/bin/activate
```

You should see `(venv)` at the beginning of your terminal prompt.

### 8.2 Install Python dependencies

```bash
pip install -r requirements.txt
```

**First install takes 2-5 minutes** (downloads AI model files).

### 8.3 Start the agent

```bash
python agent.py dev
```

**Expected output:**
```
INFO - Worker connected to LiveKit server
```

The agent is now listening for new interview rooms. When a candidate starts an interview, the agent automatically joins.

**Leave this terminal running.**

---

## 9. Using the App

### 9.1 Open the app

Go to **http://localhost:3000** in your browser (Chrome recommended).

### 9.2 Create an account

1. Click **Get Started** or navigate to http://localhost:3000/register
2. Enter your name, email, and password (minimum 6 characters)
3. Click **Create Account**

### 9.3 Start an interview

1. You'll be redirected to the **Practice** page
2. Browse available interview templates:
   - Frontend Developer Screen (medium, 20 min)
   - Backend Developer Screen (medium, 20 min)
   - Behavioral Interview (easy, 15 min)
   - Product Manager Screen (medium, 25 min)
   - Full Stack Developer Screen (hard, 30 min)
3. Click **Start Interview** on any template

### 9.4 During the interview

1. **Allow camera and microphone** when your browser asks
2. The AI interviewer will greet you and start asking questions
3. Speak naturally - the AI listens and responds in real-time
4. The transcript appears in the right sidebar
5. A timer shows elapsed time in the top bar
6. Click the **red phone button** to end the interview early

### 9.5 View results

After ending the interview, you'll be redirected to the results page:
- **Overall score** (circular chart)
- **Category scores** (technical, communication, confidence, problem-solving)
- **AI recommendation** (Strong Yes / Yes / Maybe / No / Strong No)
- **AI summary** (written feedback)
- **Full transcript** (with timestamps)

### 9.6 Dashboard

Visit http://localhost:3000/dashboard to see:
- Interview history
- Stats (total interviews, completed, in progress)
- Links to past results

---

## 10. Stopping the App

### Stop in this order:

1. **AI Agent** - Press `Ctrl+C` in the agent terminal
2. **Frontend** - Press `Ctrl+C` in the frontend terminal
3. **Backend** - Press `Ctrl+C` in the backend terminal
4. **Docker services:**
```bash
# From the project root
docker compose -f docker-compose.yml -f docker-compose.dev.yml down
```

### To stop Docker AND delete all data (database, recordings):
```bash
docker compose -f docker-compose.yml -f docker-compose.dev.yml down -v
```

---

## 11. Troubleshooting

### Docker won't start

| Problem | Solution |
|---------|----------|
| "Docker daemon not running" | Open Docker Desktop app first, wait for it to fully start |
| WSL2 error (Windows) | Run `wsl --install` in PowerShell as Admin, restart PC |
| Port already in use | Stop other services using those ports, or change ports in `.env` |
| "Permission denied" (Linux) | Run `sudo usermod -aG docker $USER` then log out and back in |

### Backend errors

| Problem | Solution |
|---------|----------|
| "Cannot connect to database" | Make sure Docker is running: `docker compose ps` |
| "Module not found" | Run `npm install` again in the `backend/` folder |
| Port 4000 in use | Change `PORT=4001` in `.env` and update `NEXT_PUBLIC_API_URL` |

### Frontend errors

| Problem | Solution |
|---------|----------|
| "Module not found" | Run `npm install` again in the `frontend/` folder |
| Blank page | Check browser console (F12) for errors. Ensure backend is running. |
| CORS error | Make sure backend is running on port 4000 |

### AI Agent errors

| Problem | Solution |
|---------|----------|
| "No module named livekit" | Make sure venv is activated: `venv\Scripts\activate` (Windows) or `source venv/bin/activate` |
| "DEEPGRAM_API_KEY not set" | Check your `.env` file has the key filled in |
| "Connection refused" | Make sure LiveKit Docker container is running: `docker compose ps` |
| Agent doesn't join interview | Check agent terminal for errors. Restart with `python agent.py dev` |
| pip install fails | Try: `pip install --upgrade pip` then retry. On Linux you may need `sudo apt install python3-dev build-essential` |

### Camera/Microphone issues

| Problem | Solution |
|---------|----------|
| Browser doesn't ask for permissions | Use HTTPS or localhost only. Check browser settings > Privacy > Camera/Mic |
| "NotAllowedError" | Click the camera icon in the browser address bar and allow access |
| No audio from AI | Check your system volume. Ensure the AI agent is running. |

### General tips

- **Check all 4 terminals** are running (Docker, backend, frontend, agent)
- **Check Docker containers:** `docker compose ps` - all should show "Up"
- **View Docker logs:** `docker compose logs livekit` (or postgres, redis, minio)
- **Restart everything:** Stop all, then start in order: Docker -> Backend -> Frontend -> Agent
- **Reset database:** `docker compose down -v` then `docker compose up -d` (deletes all data)

---

## 12. Project Structure Reference

```
ai-interview-platform/
│
├── .env.example              # Template for environment variables
├── .env                      # Your local config (git-ignored)
├── docker-compose.yml        # All services for production
├── docker-compose.dev.yml    # Dev overrides (infra only)
├── README.md                 # Project overview
├── SETUP.md                  # This file
│
├── backend/                  # Node.js + Fastify API
│   ├── package.json
│   ├── tsconfig.json
│   ├── drizzle.config.ts     # Database migration config
│   ├── Dockerfile
│   └── src/
│       ├── server.ts         # App entrypoint (port 4000)
│       ├── db/
│       │   ├── index.ts      # Database connection
│       │   └── schema.ts     # All table definitions (Drizzle ORM)
│       ├── middleware/
│       │   ├── auth.ts       # JWT verification guard
│       │   └── tenant.ts     # Multi-tenant scoping
│       ├── routes/
│       │   ├── auth.ts       # Register, login, refresh, me
│       │   ├── sessions.ts   # Interview CRUD + LiveKit tokens
│       │   ├── templates.ts  # Interview template management
│       │   ├── evaluations.ts# Score viewing & comparison
│       │   ├── jobs.ts       # Job postings (B2B)
│       │   └── webhooks.ts   # LiveKit event receiver
│       └── services/
│           ├── livekit.service.ts  # Room & token management
│           └── storage.service.ts  # MinIO signed URLs
│
├── frontend/                 # Next.js 14 + Tailwind CSS
│   ├── package.json
│   ├── tsconfig.json
│   ├── next.config.js
│   ├── tailwind.config.ts
│   ├── Dockerfile
│   └── src/
│       ├── app/
│       │   ├── layout.tsx          # Root layout with navbar
│       │   ├── page.tsx            # Landing page
│       │   ├── globals.css         # Tailwind + custom styles
│       │   ├── (auth)/
│       │   │   ├── layout.tsx      # Centered card layout
│       │   │   ├── login/page.tsx  # Login form
│       │   │   └── register/page.tsx # Registration form
│       │   ├── practice/page.tsx   # Template selection
│       │   ├── interview/[id]/page.tsx # Live interview room
│       │   ├── results/[id]/page.tsx   # Scores & transcript
│       │   └── dashboard/
│       │       ├── page.tsx        # Main dashboard
│       │       ├── templates/page.tsx # Template management
│       │       └── jobs/page.tsx   # Job postings
│       ├── components/
│       │   ├── navbar.tsx          # Top navigation
│       │   ├── interview-room.tsx  # LiveKit video wrapper
│       │   ├── evaluation-card.tsx # Score display
│       │   └── transcript-viewer.tsx # Chat-style transcript
│       └── lib/
│           ├── api.ts              # HTTP client + all API calls
│           └── auth.ts             # Token & user helpers
│
├── ai-agent/                 # Python + LiveKit Agents
│   ├── requirements.txt
│   ├── agent.py              # Main entrypoint (VoicePipelineAgent)
│   ├── config.py             # Environment settings (Pydantic)
│   ├── evaluation.py         # Post-interview LLM scoring
│   ├── transcript.py         # Real-time transcript sync
│   ├── Dockerfile
│   ├── prompts/
│   │   ├── system_prompt.py  # AI interviewer personality
│   │   └── evaluation_prompt.py # Scoring rubric template
│   └── plugins/
│       ├── factory.py        # Provider factory (reads env vars)
│       ├── stt/              # Speech-to-text adapters
│       ├── llm/              # Language model adapters
│       └── tts/
│           └── edge_tts_plugin.py  # Free Edge TTS adapter
│
└── infra/                    # Infrastructure configs
    ├── Caddyfile             # Reverse proxy config
    ├── livekit.yaml          # LiveKit server config
    ├── egress.yaml           # LiveKit recording config
    └── init-db.sql           # Database schema + seed templates
```

---

## Quick Reference: Terminal Layout

You need **4 terminals** running simultaneously:

```
Terminal 1 (Docker):    docker compose -f docker-compose.yml -f docker-compose.dev.yml up
Terminal 2 (Backend):   cd backend && npm run dev
Terminal 3 (Frontend):  cd frontend && npm run dev
Terminal 4 (AI Agent):  cd ai-agent && venv\Scripts\activate && python agent.py dev
```

**All 4 must be running for the full app to work.**

| Service | URL | What it does |
|---------|-----|-------------|
| Frontend | http://localhost:3000 | The app you see in your browser |
| Backend API | http://localhost:4000 | REST API (health check: /health) |
| LiveKit | ws://localhost:7880 | WebRTC video/audio server |
| MinIO Console | http://localhost:9001 | Storage admin (minioadmin/minioadmin123) |
| PostgreSQL | localhost:5432 | Database (interview/interview_secret) |
| Redis | localhost:6379 | Cache |

---

## Updating the Project

If you pull new changes:

```bash
# Rebuild Docker images (if Dockerfiles changed)
docker compose build

# Reinstall dependencies
cd backend && npm install
cd ../frontend && npm install
cd ../ai-agent && pip install -r requirements.txt
```

---

## Need Help?

- Check the [Troubleshooting](#11-troubleshooting) section above
- View Docker logs: `docker compose logs -f <service-name>`
- View backend logs: Check Terminal 2 output
- View agent logs: Check Terminal 4 output
- Browser console: Press F12 in Chrome for frontend errors
