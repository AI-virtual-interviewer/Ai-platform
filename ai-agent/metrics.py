"""Prometheus metrics for the AI interview agent."""

import time
from contextlib import asynccontextmanager
from prometheus_client import (
    Counter,
    Histogram,
    Gauge,
    start_http_server,
)

# ─── Metrics ─────────────────────────────────────────

voice_pipeline_latency = Histogram(
    "voice_pipeline_latency_seconds",
    "End-to-end voice pipeline latency (VAD -> STT -> LLM -> TTS)",
    buckets=[0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0, 7.5, 10.0],
)

stt_latency = Histogram(
    "ai_stt_latency_seconds",
    "Speech-to-text processing latency",
    buckets=[0.1, 0.25, 0.5, 1.0, 2.0, 3.0, 5.0],
)

llm_latency = Histogram(
    "ai_llm_latency_seconds",
    "LLM response latency",
    buckets=[0.25, 0.5, 1.0, 2.0, 3.0, 5.0, 10.0],
)

tts_latency = Histogram(
    "ai_tts_latency_seconds",
    "Text-to-speech processing latency",
    buckets=[0.1, 0.25, 0.5, 1.0, 2.0, 3.0],
)

evaluation_duration = Histogram(
    "evaluation_duration_seconds",
    "Post-interview evaluation generation time",
    buckets=[1.0, 2.0, 5.0, 10.0, 20.0, 30.0, 60.0],
)

transcript_flush_errors = Counter(
    "transcript_flush_errors_total",
    "Total transcript flush errors",
)

transcript_entries_buffered = Gauge(
    "transcript_entries_buffered",
    "Number of transcript entries currently buffered",
)

active_sessions = Gauge(
    "agent_active_sessions",
    "Number of active agent interview sessions",
)

interviews_completed = Counter(
    "agent_interviews_completed_total",
    "Total interviews completed by the agent",
)


# ─── Helpers ─────────────────────────────────────────

@asynccontextmanager
async def track_duration(histogram):
    """Context manager to track async operation duration."""
    start = time.perf_counter()
    try:
        yield
    finally:
        duration = time.perf_counter() - start
        histogram.observe(duration)


def start_metrics_server(port: int = 9100):
    """Start the Prometheus metrics HTTP server."""
    start_http_server(port)
    print(f"Prometheus metrics server running on port {port}")
