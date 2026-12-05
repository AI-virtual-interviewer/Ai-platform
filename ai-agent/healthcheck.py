#!/usr/bin/env python3
"""Preflight check for the AI providers the agent depends on.

Every agent outage so far has been silent: containers up, /health green, the
transcript filling with the candidate's words, and the interview broken anyway.
Nothing in the stack actually calls the configured providers until a candidate
is already in the room.

  - a 7-character DEEPGRAM_API_KEY  -> STT 401, the agent could not hear
  - gemini-2.0-flash retired        -> LLM 404, the agent never replied
  - llama-3.3-70b-versatile retired -> the evaluator raised, results page hung

This exercises both, for real, against the endpoints the agent will use:

    python healthcheck.py

Exit 0 if every check passes, 1 otherwise. Keys are never printed.
"""

import sys

import httpx

from config import settings
from plugins.factory import resolve_llm

TIMEOUT = 20.0
PROMPT = "Reply with exactly: OK"


def _result(name: str, ok: bool, detail: str) -> bool:
    print(f"  [{'PASS' if ok else 'FAIL'}] {name}: {detail}")
    return ok


def check_stt() -> bool:
    """The agent cannot hear the candidate without this."""
    provider = settings.STT_PROVIDER.lower()
    if provider != "deepgram":
        return _result("STT", False, f"unknown provider {provider!r}")

    key = settings.DEEPGRAM_API_KEY
    if not key:
        return _result("STT deepgram", False, "DEEPGRAM_API_KEY is empty")
    if len(key) < 20:
        # The real failure mode: a placeholder that looks set but is not.
        return _result(
            "STT deepgram", False,
            f"key is only {len(key)} chars - a real Deepgram key is 40",
        )

    try:
        r = httpx.get(
            "https://api.deepgram.com/v1/projects",
            headers={"Authorization": f"Token {key}"},
            timeout=TIMEOUT,
        )
    except Exception as e:
        return _result("STT deepgram", False, f"request failed: {e}")

    if r.status_code != 200:
        return _result("STT deepgram", False, f"HTTP {r.status_code} - key rejected")
    return _result("STT deepgram", True, "key accepted")


def check_llm() -> bool:
    """Catches both a bad key and a model the provider has retired."""
    provider, model, base_url, api_key = resolve_llm()

    if not model:
        return _result("LLM", False, f"no model for provider {provider!r}")

    label = f"LLM {provider}/{model}"

    if provider == "ollama":
        return _result(label, True, "local provider, skipped")
    if provider == "anthropic":
        url = "https://api.anthropic.com/v1/messages"
        headers = {"x-api-key": api_key, "anthropic-version": "2023-06-01"}
        payload = {
            "model": model,
            "max_tokens": 16,
            "messages": [{"role": "user", "content": PROMPT}],
        }
    else:
        url = f"{(base_url or 'https://api.openai.com/v1').rstrip('/')}/chat/completions"
        headers = {"Authorization": f"Bearer {api_key}"}
        # Generous max_tokens: reasoning models spend tokens thinking first and
        # return empty content on a tight budget, which is not a real failure.
        payload = {
            "model": model,
            "max_tokens": 128,
            "messages": [{"role": "user", "content": PROMPT}],
        }

    if not api_key:
        return _result(label, False, "API key is empty")

    try:
        r = httpx.post(url, headers=headers, json=payload, timeout=TIMEOUT)
    except Exception as e:
        return _result(label, False, f"request failed: {e}")

    if r.status_code == 404:
        return _result(label, False, "HTTP 404 - model retired or misspelled")
    if r.status_code in (401, 403):
        return _result(label, False, f"HTTP {r.status_code} - key rejected")
    if r.status_code == 503:
        return _result(label, False, "HTTP 503 - provider overloaded, try again")
    if r.status_code != 200:
        body = r.text[:160].replace("\n", " ")
        return _result(label, False, f"HTTP {r.status_code} - {body}")

    return _result(label, True, "completed a request")


def main() -> int:
    print("Provider preflight")
    ok = all([check_stt(), check_llm()])
    print("OK" if ok else "FAILED - the agent cannot run an interview")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
