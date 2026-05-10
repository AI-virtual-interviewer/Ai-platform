# Compliance Audit Report — AI Interview Platform

**Date:** 2026-05-02
**Scope:** ISO 27001, SOC 2 Type II, GDPR
**Platform:** Next.js Frontend, Fastify Backend, Python LiveKit Agent, Docker Infrastructure

---

## Overall Compliance Scores

| Framework | Score | Status |
|-----------|-------|--------|
| **ISO 27001** | ~30/100 | Non-compliant |
| **SOC 2** | ~35/100 | Non-compliant |
| **GDPR** | ~35/100 | Non-compliant |

---

## CRITICAL FINDINGS (Immediate Action Required)

### 1. Secrets Exposed in Repository

- `.env` file contains live API keys (Deepgram, Google, Groq, JWT secret, DB passwords)
- Hardcoded fallback credentials in source code (`"devkey"`, `"secret"`, `"interview_secret"`)
- **Files:**
  - `.env` (lines 10, 15, 19, 25-26, 32-33, 46, 51, 56, 87)
  - `backend/src/services/livekit.service.ts:5-6`
  - `backend/src/routes/webhooks.ts:13-14`
  - `ai-agent/config.py:7-8`
  - `backend/src/db/index.ts:5`
- **Frameworks:** ISO 27001 A.9.4, SOC 2 CC6.1, GDPR Art. 32

### 2. No Encryption at Rest

- PostgreSQL stores PII (email, full name) and sensitive data (transcripts, evaluations) in plaintext
- MinIO recordings stored unencrypted
- No field-level encryption on any table
- **Files:**
  - `infra/init-db.sql`
  - `backend/src/db/schema.ts`
  - `backend/src/services/storage.service.ts`
- **Frameworks:** ISO 27001 A.10.1, SOC 2 CC6.1, GDPR Art. 32

### 3. No TLS/HTTPS in Configuration

- Caddy configured for HTTP only (port 80)
- All internal services communicate over plaintext
- Database connections unencrypted
- Cookie `secure` flag not set
- **Files:**
  - `infra/Caddyfile`
  - `docker-compose.yml`
  - `backend/src/routes/auth.ts:54-59`
- **Frameworks:** ISO 27001 A.13.1, SOC 2 CC6.7, GDPR Art. 32

### 4. Containers Run as Root

- All three Dockerfiles (backend, frontend, ai-agent) lack `USER` directive
- **Files:** `backend/Dockerfile`, `frontend/Dockerfile`, `ai-agent/Dockerfile`
- **Frameworks:** ISO 27001 A.12.6, SOC 2 CC6.1

### 5. All Infrastructure Ports Exposed to Host

- PostgreSQL (5432), Redis (6379), MinIO (9000/9001) directly accessible — bypasses reverse proxy
- No Docker network segmentation
- **File:** `docker-compose.yml:84-85, 104, 119-120`
- **Frameworks:** ISO 27001 A.13.1, SOC 2 CC6.6

---

## ISO 27001 Gap Analysis

| Control | Status | Gap |
|---------|--------|-----|
| **A.5 Information Security Policies** | Missing | No security policy documents |
| **A.6 Organization of Information Security** | Missing | No ISMS roles defined |
| **A.8 Asset Management** | Partial | No data classification scheme |
| **A.9 Access Control** | Partial | JWT + RBAC implemented, but no MFA, no account lockout, no login attempt logging |
| **A.10 Cryptography** | Failing | No encryption at rest, no TLS enforcement, passwords hashed (bcrypt 10 rounds) |
| **A.12 Operations Security** | Failing | No change management, no capacity monitoring, containers run as root |
| **A.13 Communications Security** | Failing | No network segmentation, no TLS, all ports exposed |
| **A.14 System Development** | Partial | Input validation via Zod, parameterized queries via Drizzle ORM |
| **A.16 Incident Management** | Missing | No incident response plan or process |
| **A.17 Business Continuity** | Missing | No backup strategy, no disaster recovery plan |
| **A.18 Compliance** | Missing | No legal/regulatory compliance documentation |

---

## SOC 2 Trust Service Criteria Analysis

### CC1 — Control Environment

| Finding | Status |
|---------|--------|
| No documented security policies | Missing |
| No employee security awareness program | Missing |
| No defined security roles/responsibilities | Missing |

### CC2 — Communication & Information

| Finding | Status |
|---------|--------|
| No privacy policy page | Missing |
| No terms of service page | Missing |
| No incident communication plan | Missing |

### CC3 — Risk Assessment

| Finding | Status |
|---------|--------|
| No formal risk assessment | Missing |
| No threat modeling | Missing |
| No vulnerability management | Missing |

### CC5 — Control Activities

| Finding | Status |
|---------|--------|
| JWT authentication (15min access, 7d refresh) | Implemented |
| RBAC (candidate, employer_admin, employer_viewer) | Implemented |
| Tenant isolation in queries | Implemented |
| Resource ownership checks on sessions | Implemented |
| Rate limiting (100 req/min global) | Partial |
| No MFA | Missing |
| No account lockout | Missing |
| No failed login tracking | Missing |

### CC6 — Logical & Physical Access

| Finding | Status |
|---------|--------|
| Password hashing (bcrypt, 10 rounds) | Implemented |
| Token revocation via Redis | Implemented |
| Internal API key for service-to-service auth | Implemented |
| Access token in localStorage (XSS vulnerable) | Vulnerability |
| No encryption at rest | Missing |
| No TLS enforcement | Missing |
| Default credentials in config | Vulnerability |

### CC7 — System Operations

| Finding | Status |
|---------|--------|
| Basic audit logging (sensitive endpoints) | Partial |
| Health check endpoint (`/health`) | Basic |
| Docker healthchecks for PostgreSQL and Redis | Partial |
| No centralized log aggregation | Missing |
| No monitoring/alerting (no Prometheus/Grafana) | Missing |
| No incident detection | Missing |

### CC8 — Change Management

| Finding | Status |
|---------|--------|
| No CI/CD pipeline found | Missing |
| No automated testing | Missing |
| Unpinned container images (`latest` tags) | Vulnerability |
| Loose Python dependency versions (`>=`) | Risk |

### CC9 — Risk Mitigation

| Finding | Status |
|---------|--------|
| No backup strategy | Missing |
| No disaster recovery plan | Missing |
| No data retention policy | Missing |

---

## GDPR Compliance Analysis

### Data Subject Rights

| Right | Status | Details |
|-------|--------|---------|
| **Art. 15 — Right of Access** | Missing | No DSAR endpoint, no data export API |
| **Art. 16 — Right to Rectification** | Missing | No profile edit capability |
| **Art. 17 — Right to Erasure** | Partial | Account deletion API exists (`DELETE /api/v1/auth/account`) but recordings NOT deleted from MinIO, no UI |
| **Art. 18 — Right to Restriction** | Missing | No data processing pause capability |
| **Art. 20 — Data Portability** | Missing | No bulk data export (JSON/CSV) |
| **Art. 21 — Right to Object** | Missing | No opt-out for AI processing |
| **Art. 22 — Automated Decision-Making** | Risk | AI evaluations with hiring recommendations — no human review safeguard |

### Data Protection Principles

| Principle | Status | Details |
|-----------|--------|---------|
| **Lawfulness (Art. 6)** | Partial | Consent collected at interview start, but no legal basis documented |
| **Purpose Limitation (Art. 5b)** | Partial | Data used for interviews, but no clause preventing AI model training |
| **Data Minimization (Art. 5c)** | Partial | Collects email, name, full transcripts — transcripts could be summarized |
| **Accuracy (Art. 5d)** | Missing | No profile edit capability |
| **Storage Limitation (Art. 5e)** | Missing | No data retention policy, no auto-purge |
| **Integrity & Confidentiality (Art. 5f)** | Failing | No encryption at rest, no TLS, secrets exposed |
| **Accountability (Art. 5.2)** | Missing | No DPIA, no processing records |

### Third-Party Data Processors (No DPAs Found)

| Processor | Data Sent | DPA Status |
|-----------|-----------|------------|
| **Deepgram** | Live audio streams | Missing |
| **Google Gemini** | Interview transcripts | Missing |
| **Groq** | Interview transcripts | Missing |
| **Edge TTS (Microsoft)** | AI response text | Missing |

### Consent Management

| Item | Status |
|------|--------|
| Interview consent modal (recording + AI processing) | Implemented |
| Registration disclosure | Implemented |
| Consent timestamp tracked in DB | Missing |
| Consent version tracking | Missing |
| Cookie consent banner | Missing |
| Privacy policy page | Missing |
| Terms of service page | Missing |
| Granular consent per processor | Missing |

---

## Authentication & Access Control Audit

### What IS Working Well

| Feature | Location |
|---------|----------|
| JWT auth with short-lived access tokens (15m) | `backend/src/routes/auth.ts` |
| Refresh token in httpOnly cookie with revocation | `backend/src/routes/auth.ts:54-59` |
| RBAC middleware (3 roles) | `backend/src/middleware/auth.ts:25-33` |
| Multi-tenant data isolation | `backend/src/routes/templates.ts:33-42` |
| Session ownership verification | `backend/src/routes/sessions.ts:71-87` |
| Input validation with Zod on all endpoints | `backend/src/routes/auth.ts:17-26` |
| SQL injection prevention via Drizzle ORM | All route files |
| Security headers via Helmet | `backend/src/server.ts:30-33` |
| Audit logging on sensitive endpoints | `backend/src/server.ts:53-68` |
| Global rate limiting | `backend/src/server.ts:35-39` |
| Cascading deletes (sessions -> transcripts -> evaluations) | `infra/init-db.sql` |
| Account deletion endpoint | `backend/src/routes/auth.ts:134-152` |
| Startup validation for required secrets | `backend/src/server.ts:16-24` |

### Missing Security Features

| Feature | Impact |
|---------|--------|
| Multi-Factor Authentication (MFA) | No 2FA, TOTP, or email verification |
| Account Lockout | No rate limiting on login attempts, no locking after failures |
| Email Verification | No email confirmation for registration |
| Password Reset Flow | No forgot password functionality |
| OAuth/Social Login | No Google, GitHub authentication |
| Session Management Dashboard | No ability to view/revoke active sessions |
| Login History/Activity Logging | No per-user login audit trail |
| Password Expiration | No forced password reset policies |
| Field-Level Encryption | No encryption for sensitive data columns |

### Vulnerabilities Found

| Vulnerability | File | Risk |
|--------------|------|------|
| Access token in localStorage | `frontend/src/lib/auth.ts:7` | XSS can steal tokens |
| Cookie `secure` flag not set | `backend/src/routes/auth.ts:54-59` | Token sent over HTTP |
| CSP disabled on backend | `backend/src/server.ts:31` | No content security policy |
| Internal API uses simple string comparison | `backend/src/middleware/auth.ts:35-40` | Timing attack possible |
| Python agent uses `print()` for logging | `ai-agent/evaluation.py:55` | PII in stdout |

---

## Logging & Monitoring Audit

### Audit Logging Coverage

| Endpoint Pattern | Logged | Fields |
|-----------------|--------|--------|
| `/api/v1/sessions/` | Yes | method, URL, userId, statusCode, IP, timestamp |
| `/api/v1/evaluations` | Yes | method, URL, userId, statusCode, IP, timestamp |
| `/api/v1/auth/` | Yes | method, URL, userId, statusCode, IP, timestamp |
| Failed login attempts | No | Not tracked |
| Internal API access failures | No | Not tracked |
| Data deletion events | No | Not tracked |

### Missing Monitoring Infrastructure

- No Prometheus metrics
- No Grafana dashboards
- No Application Performance Monitoring (APM)
- No centralized log aggregation (ELK, Datadog)
- No alerting on security events
- No log retention policy
- No tamper protection on logs

---

## Infrastructure Security Audit

### Docker Security Issues

| Issue | File | Severity |
|-------|------|----------|
| Containers run as root (no USER directive) | All Dockerfiles | Critical |
| No Docker network segmentation | `docker-compose.yml` | High |
| Database port exposed (5432) | `docker-compose.yml:84-85` | High |
| Redis port exposed (6379) | `docker-compose.yml:104` | High |
| MinIO ports exposed (9000/9001) | `docker-compose.yml:119-120` | High |
| MinIO assets bucket publicly readable | `docker-compose.yml:140` | Medium |
| LiveKit uses `latest` tag | `docker-compose.yml:47` | Medium |
| MinIO uses `latest` tag | `docker-compose.yml:117` | Medium |
| No `.dockerignore` files | All services | Low |
| No resource limits on containers | `docker-compose.yml` | Low |

### Dependency Management

| Component | Tool | Pinning | Risk |
|-----------|------|---------|------|
| Backend | npm (package.json) | Caret ranges (`^`) | Medium |
| Frontend | npm (package.json) | Caret ranges (`^`) | Medium |
| AI Agent | pip (requirements.txt) | Minimum ranges (`>=`) | High |
| Docker images | docker-compose.yml | Major version or `latest` | High |

---

## Priority Remediation Roadmap

### P0 — Critical (Do Before Any Deployment)

1. **Rotate all exposed secrets** — Deepgram, Google, Groq API keys are compromised
2. **Remove .env from repo history** (use `git filter-branch` or BFG Repo Cleaner)
3. **Enable HTTPS/TLS** — Configure Caddy with TLS, set cookie `secure: true`
4. **Remove hardcoded credential fallbacks** from source code
5. **Remove direct port exposure** for PostgreSQL, Redis, MinIO in docker-compose
6. **Add `USER` directive** to all Dockerfiles (run as non-root)

### P1 — High (Required for Compliance)

7. **Implement encryption at rest** — PostgreSQL TDE or field-level encryption for PII
8. **Create Privacy Policy and Terms of Service** pages
9. **Add Data Subject Access Request (DSAR) API** — `GET /api/v1/users/me/export`
10. **Fix recording deletion** — delete MinIO objects when sessions/accounts are deleted
11. **Add consent timestamp tracking** to users table
12. **Implement data retention policy** with auto-purge scheduler
13. **Obtain DPAs** from Deepgram, Google, and other processors
14. **Add Docker network segmentation** (frontend, backend, data networks)
15. **Pin container image versions** (replace all `latest` tags)

### P2 — Medium (Strengthens Compliance Posture)

16. **Implement MFA** (TOTP or email-based)
17. **Add failed login logging and account lockout**
18. **Move access token from localStorage to memory** (XSS protection)
19. **Add per-endpoint rate limiting** (stricter on auth routes)
20. **Deploy monitoring stack** (Prometheus + Grafana)
21. **Add centralized log aggregation** (ELK or similar)
22. **Enable CSP headers** on frontend
23. **Implement cookie consent banner**
24. **Add CI/CD with security scanning** (npm audit, Snyk, Trivy)

### P3 — Low (Best Practices)

25. Add comprehensive health checks (DB, Redis, MinIO connectivity)
26. Implement backup strategy with tested restore procedures
27. Create incident response plan
28. Conduct formal Data Protection Impact Assessment (DPIA)
29. Document all data flows in a Data Flow Diagram
30. Add human review safeguard for AI-generated evaluations (GDPR Art. 22)

---

## Files Audited

| File | Purpose |
|------|---------|
| `.env` | Environment secrets (CRITICAL — contains live API keys) |
| `.env.example` | Template for environment variables |
| `.gitignore` | Git ignore patterns (correctly lists .env) |
| `docker-compose.yml` | Infrastructure orchestration |
| `infra/init-db.sql` | Database schema and PII fields |
| `infra/Caddyfile` | Reverse proxy configuration |
| `infra/livekit.yaml` | LiveKit server config with hardcoded keys |
| `infra/egress.yaml` | Recording egress config |
| `backend/Dockerfile` | Backend container (runs as root) |
| `backend/package.json` | Backend dependencies |
| `backend/src/server.ts` | Security headers, rate limiting, audit logging |
| `backend/src/middleware/auth.ts` | JWT guards, RBAC, internal API auth |
| `backend/src/middleware/tenant.ts` | Tenant isolation guard |
| `backend/src/routes/auth.ts` | Registration, login, logout, account deletion |
| `backend/src/routes/sessions.ts` | Session CRUD, ownership checks, internal endpoints |
| `backend/src/routes/templates.ts` | Template RBAC |
| `backend/src/routes/jobs.ts` | Job posting RBAC |
| `backend/src/routes/evaluations.ts` | Evaluation access control |
| `backend/src/routes/webhooks.ts` | LiveKit webhook handling |
| `backend/src/services/livekit.service.ts` | LiveKit token generation |
| `backend/src/services/storage.service.ts` | MinIO/S3 storage client |
| `backend/src/db/schema.ts` | Drizzle ORM schema definitions |
| `backend/src/db/index.ts` | Database connection |
| `frontend/Dockerfile` | Frontend container (runs as root) |
| `frontend/src/lib/auth.ts` | Token storage (localStorage) |
| `frontend/src/lib/api.ts` | API client with auth headers |
| `frontend/src/app/interview/[id]/page.tsx` | Interview consent modal |
| `frontend/src/app/(auth)/register/page.tsx` | Registration consent disclosure |
| `frontend/src/app/dashboard/page.tsx` | Session deletion UI |
| `ai-agent/Dockerfile` | AI agent container (runs as root) |
| `ai-agent/agent.py` | LiveKit agent entry point |
| `ai-agent/config.py` | Agent configuration with defaults |
| `ai-agent/transcript.py` | Transcript sync to backend |
| `ai-agent/evaluation.py` | LLM evaluation with PII logging |
| `ai-agent/plugins/factory.py` | Third-party AI service integrations |
| `ai-agent/plugins/tts/edge_tts_plugin.py` | Text-to-speech plugin |
| `ai-agent/requirements.txt` | Python dependencies (unpinned) |
