# Running the Project from Docker Desktop GUI

## Step 1: Open Docker Desktop

Launch **Docker Desktop** from your Start menu. Wait for the engine to be running (green indicator at bottom-left).

---

## Step 2: Clone/Open the Project

Make sure your project folder exists at:

```
C:\Users\RamendraRavi\Desktop\ai-interview-platform
```

---

## Step 3: Open Terminal Inside Docker Desktop

1. Click the **search bar** at the top of Docker Desktop (or press `Ctrl+K`)
2. Type `>` to open the command palette
3. Select **"Open Terminal"**

OR simply use the **built-in terminal**:
- Click **"Terminal"** tab at the bottom of Docker Desktop (available in newer versions)

---

## Step 4: Navigate to the Project

In the Docker Desktop terminal, type:

```bash
cd /mnt/c/Users/RamendraRavi/Desktop/ai-interview-platform
```

Then run:

```bash
docker compose up --build -d
```

> First run takes **5-10 minutes** (downloading images + building). Subsequent runs are much faster due to caching.

---

## Step 5: View Running Containers in GUI

Once the build finishes:

1. Click **"Containers"** in the left sidebar
2. You'll see a stack called **ai-interview-platform**
3. Click the **▶ expand arrow** to see all 13 services

Each service row shows:
- **Status** → Green = running, Red = stopped
- **Port** → Clickable link to open in browser
- **Actions** → Play/Stop/Restart/Delete buttons

### Services Overview

| # | Service | What it does | Port |
|---|---------|-------------|------|
| 1 | **web** | Next.js frontend | `localhost:3000` |
| 2 | **api** | Fastify backend | `localhost:4000` |
| 3 | **ai-agent** | Python AI interviewer | (internal) |
| 4 | **livekit** | Real-time audio/video | `localhost:7880` |
| 5 | **postgres** | Database | `localhost:5432` |
| 6 | **redis** | Cache/sessions | `localhost:6379` |
| 7 | **minio** | File storage (S3) | `localhost:9000` |
| 8 | **caddy** | Reverse proxy | `localhost:80` |
| 9 | **egress** | Recording service | (internal) |
| 10 | **prometheus** | Metrics collection | `localhost:9090` |
| 11 | **grafana** | Monitoring dashboards | `localhost:3001` |
| 12 | **postgres-exporter** | DB metrics | (internal) |
| 13 | **redis-exporter** | Redis metrics | (internal) |

---

## Step 6: Using the GUI Controls

### To view logs of a service:
1. Click on any service name (e.g., `web-1`)
2. The **Logs** tab opens automatically
3. You can see real-time output

### To open the app in browser:
1. Find the **web-1** container
2. Click the port number **3000:3000** → it opens `http://localhost:3000`

### To stop a single service:
1. Hover over the service row
2. Click the **⏹ Stop** button on the right

### To stop all services:
1. Click the **⏹ Stop** button on the **ai-interview-platform** group row (top level)

### To restart:
1. Click the **🔄 Restart** button on any service or the whole group

### To delete everything:
1. Click the **🗑 Delete** button on the group row
2. Check **"Remove volumes"** if you want a fresh database

---

## Alternative: Docker Desktop Compose File Detection

Newer versions of Docker Desktop can auto-detect compose files:

1. Go to **Settings** (gear icon, top-right)
2. Click **"General"**
3. Enable **"Enable Docker Compose V2"** (if not already)
4. Go back to main screen
5. Click **"+"** or **"Add"** button
6. Browse to `C:\Users\RamendraRavi\Desktop\ai-interview-platform`
7. Docker Desktop detects the `docker-compose.yml` and offers to run it

---

## Summary (Simplest Path)

```
1. Open Docker Desktop
2. Wait for engine to start
3. Click "Terminal" at the bottom
4. Run:  cd /mnt/c/Users/RamendraRavi/Desktop/ai-interview-platform
5. Run:  docker compose up --build -d
6. Click "Containers" → see all services running
7. Click port "3000:3000" on web-1 → app opens in browser
```

---

## Useful Terminal Commands

| Command | Purpose |
|---------|---------|
| `docker compose ps` | Check service status |
| `docker compose logs -f web` | Follow frontend logs |
| `docker compose logs -f api` | Follow backend logs |
| `docker compose logs -f ai-agent` | Follow AI agent logs |
| `docker compose down` | Stop all services |
| `docker compose down -v` | Stop & delete all data (fresh start) |
| `docker compose restart api` | Restart a single service |
| `docker compose up --build -d` | Rebuild & restart everything |

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| "Engine not running" | Open Docker Desktop, wait for green indicator |
| `.env` file not found | Make sure `.env` exists in the project root folder |
| Port already in use | Stop whatever is using that port, or change it in `docker-compose.yml` |
| Build fails | Run `docker compose down` then `docker compose up --build -d` again |
| TLS handshake timeout | Check internet connection, retry, or change DNS to `8.8.8.8` in Docker settings |
| AI agent not responding | Check API keys in `.env` are valid — run `docker compose logs ai-agent` |
| Database errors | Run `docker compose down -v` for a fresh database reset |
