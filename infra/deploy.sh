#!/usr/bin/env bash
#
# Deploy the current checkout on the demo EC2 box.
#
# Invoked by .github/workflows/deploy.yml over AWS SSM, as the `ubuntu` user:
#   IMAGE_TAG=<git-sha> bash infra/deploy.sh
#
# Safe to run by hand as well; IMAGE_TAG then defaults to `latest`.
#
# Order matters: pull -> migrate -> up. Migrations run against the OLD running
# API, from the NEW image. That is only safe for additive changes (new tables,
# new nullable columns). A destructive change -- dropping or renaming a column
# the running code still reads -- will break the live API for the few seconds
# between migrate and up. For those, stop the API first.

set -euo pipefail

REPO_DIR="${REPO_DIR:-$HOME/ai-interview-platform}"
export IMAGE_TAG="${IMAGE_TAG:-latest}"

cd "$REPO_DIR"

COMPOSE=(docker compose
  -f docker-compose.yml
  -f docker-compose.demo.yml
  -f docker-compose.ghcr.yml)

echo "==> Deploying IMAGE_TAG=${IMAGE_TAG}"

echo "==> Pulling images"
"${COMPOSE[@]}" pull api ai-agent

echo "==> Checking email settings"
# The API exits at boot if these are incomplete. Catching it here, before
# anything changes, keeps the current API running.
# Images built before this check existed do not have the file; skip it for them
# so rolling back to one still works.
"${COMPOSE[@]}" run --rm api sh -c \
  'if [ -f dist/services/email/check.js ]; then node dist/services/email/check.js; else echo "not in this image, skipped"; fi'

echo "==> Applying database migrations"
# One-shot container on the compose network, using the api image's env
# (DATABASE_URL) but overriding its command. A non-zero exit aborts the whole
# script via `set -e`, leaving the running stack untouched.
"${COMPOSE[@]}" run --rm api node dist/db/migrate.js

echo "==> Checking AI providers"
# Run BEFORE `up -d`, against the newly pulled image, so a broken provider stops
# the rollout and leaves the previous stack serving.
#
# This exists because every agent outage so far has been silent: containers up,
# /health green, the transcript filling with the candidate's words, and the
# interview broken anyway. A stub DEEPGRAM_API_KEY, a retired gemini-2.0-flash
# and a retired llama-3.3-70b-versatile each shipped unnoticed and were found by
# a human staring at the UI. Nothing else in this script calls the providers.
if ! "${COMPOSE[@]}" run --rm ai-agent python healthcheck.py; then
  if [ "${SKIP_PROVIDER_CHECK:-0}" = "1" ]; then
    echo "!! Provider check failed; continuing because SKIP_PROVIDER_CHECK=1" >&2
  else
    echo "!! Provider check failed -- not rolling out." >&2
    echo "!! The previous stack is still running and untouched." >&2
    echo "!! Fix the key or model in .env, or re-run with SKIP_PROVIDER_CHECK=1" >&2
    echo "!! if a provider is merely having an outage." >&2
    exit 1
  fi
fi

echo "==> Starting services"
"${COMPOSE[@]}" up -d

echo "==> Waiting for the API to report healthy"
healthy=0
for _ in $(seq 1 30); do
  # Checked inside the container, so this tests the API process itself rather
  # than Caddy, DNS or TLS.
  if "${COMPOSE[@]}" exec -T api node -e \
      "fetch('http://localhost:4000/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" \
      >/dev/null 2>&1; then
    healthy=1
    break
  fi
  sleep 2
done

if [ "$healthy" -ne 1 ]; then
  echo "!! API did not become healthy within 60s" >&2
  "${COMPOSE[@]}" logs --tail 60 api >&2
  exit 1
fi
echo "==> API healthy"

echo "==> Pruning dangling images"
docker image prune -f >/dev/null

"${COMPOSE[@]}" ps
echo "==> Deploy complete (${IMAGE_TAG})"
