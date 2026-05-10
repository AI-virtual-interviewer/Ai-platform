"""Real-time transcript sync to backend API."""

import asyncio
import time
from typing import Optional

import httpx
from config import settings
from metrics import transcript_flush_errors, transcript_entries_buffered


class TranscriptSync:
    def __init__(self, session_id: str):
        self._session_id = session_id
        self._buffer: list[dict] = []
        self._all_entries: list[dict] = []
        self._start_time: float = time.time()
        self._client = httpx.AsyncClient(
            base_url=settings.API_BASE_URL,
            timeout=10,
            headers={"X-Internal-Api-Key": settings.INTERNAL_API_KEY},
        )
        self._flush_task: Optional[asyncio.Task] = None

    def start(self):
        """Start periodic flush loop."""
        self._start_time = time.time()
        self._flush_task = asyncio.create_task(self._flush_loop())

    def add_entry(self, speaker: str, content: str, confidence: float | None = None):
        """Add a transcript entry to the buffer."""
        timestamp_ms = int((time.time() - self._start_time) * 1000)
        entry = {
            "speaker": speaker,
            "content": content,
            "timestampMs": timestamp_ms,
        }
        if confidence is not None:
            entry["confidence"] = confidence
        self._buffer.append(entry)
        self._all_entries.append(entry)
        transcript_entries_buffered.set(len(self._buffer))

    async def _flush_loop(self):
        """Flush buffer to API every second."""
        while True:
            await asyncio.sleep(1)
            await self.flush()

    async def flush(self):
        """Send buffered entries to API."""
        if not self._buffer:
            return

        entries = self._buffer.copy()
        self._buffer.clear()

        try:
            print(f"[SYNC] Flushing {len(entries)} entries for session {self._session_id}")
            resp = await self._client.post(
                "/api/v1/internal/transcripts",
                json={"sessionId": self._session_id, "entries": entries},
            )
            print(f"[SYNC] Response: {resp.status_code}")
        except Exception as e:
            print(f"[SYNC] Transcript sync error: {e}")
            transcript_flush_errors.inc()
            # Put entries back
            self._buffer = entries + self._buffer

    async def stop(self):
        """Final flush and cleanup."""
        if self._flush_task:
            self._flush_task.cancel()
        await self.flush()
        await self._client.aclose()

    def get_all_entries(self) -> list[dict]:
        """Return all entries for evaluation."""
        return self._buffer.copy()

    def get_all_flushed(self) -> list[dict]:
        """Return all entries that were collected during the session."""
        return self._all_entries.copy()
