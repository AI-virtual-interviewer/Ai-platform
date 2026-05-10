"""AI Interview Agent - LiveKit Voice Pipeline entrypoint."""

import json
import asyncio
from dotenv import load_dotenv

load_dotenv("../.env")

from livekit.agents import AutoSubscribe, JobContext, WorkerOptions, cli, llm
from livekit.agents.voice import Agent, AgentSession
from livekit.plugins import silero, deepgram, openai as lk_openai
try:
    from livekit.plugins import anthropic as lk_anthropic
except ImportError:
    pass

from config import settings
from plugins.factory import get_stt_plugin, get_llm_plugin, get_tts_plugin
from plugins.language_config import get_language_config
from prompts.system_prompt import build_system_prompt
from transcript import TranscriptSync
from evaluation import run_evaluation
from metrics import (
    start_metrics_server,
    active_sessions,
    interviews_completed,
    track_duration,
    evaluation_duration,
)


async def entrypoint(ctx: JobContext):
    active_sessions.inc()
    await ctx.connect(auto_subscribe=AutoSubscribe.AUDIO_ONLY)

    # Wait for a participant to join
    participant = await ctx.wait_for_participant()
    print(f"Participant joined: {participant.identity}")

    # Parse room metadata for interview template
    metadata_str = ctx.room.metadata or "{}"
    try:
        template_data = json.loads(metadata_str)
    except json.JSONDecodeError:
        template_data = {}

    session_id = ctx.room.name.replace("interview_", "")

    # Read language preference from metadata
    language = template_data.get("language", "en")
    lang_config = get_language_config(language)
    print(f"Interview language: {lang_config.display_name} ({language})")

    # Build system prompt from template
    system_prompt = template_data.get("systemPrompt", "")
    if not system_prompt:
        system_prompt = build_system_prompt(template_data, language=language)

    # Initialize transcript sync
    transcript_sync = TranscriptSync(session_id)
    transcript_sync.start()

    # Create the voice agent
    agent = Agent(
        instructions=system_prompt,
        vad=silero.VAD.load(),
        stt=get_stt_plugin(language=language),
        llm=get_llm_plugin(system_prompt),
        tts=get_tts_plugin(language=language),
    )

    # Create session and track transcript events
    session = AgentSession()

    @session.on("user_input_transcribed")
    def on_user_speech(ev):
        if ev.is_final:
            print(f"[TRANSCRIPT] user speech captured (length={len(ev.transcript)})")
            transcript_sync.add_entry("candidate", ev.transcript)

    @session.on("conversation_item_added")
    def on_conversation_item(ev):
        from livekit.agents.llm import ChatMessage
        if isinstance(ev.item, ChatMessage):
            if ev.item.role == "assistant" and ev.item.text_content:
                print(f"[TRANSCRIPT] ai response captured (length={len(ev.item.text_content)})")
                transcript_sync.add_entry("ai", ev.item.text_content)

    # Start the session
    await session.start(agent, room=ctx.room)

    # Greet the candidate in the selected language
    await session.say(lang_config.greeting, allow_interruptions=True)

    # Wait for the session to end (room closes or disconnect)
    try:
        await asyncio.sleep(
            template_data.get("durationMinutes", 30) * 60
        )
        await session.say(
            "We've reached the end of our allocated time. "
            "Thank you so much for your time today. "
            "You'll receive your evaluation results shortly. Good luck!"
        )
    except asyncio.CancelledError:
        pass
    finally:
        # Run post-interview evaluation
        print(f"Running evaluation for session {session_id}...")
        await transcript_sync.flush()

        # Use transcript entries collected locally by transcript_sync
        transcript_entries = transcript_sync.get_all_flushed()

        scoring_criteria = template_data.get("scoringCriteria", {})

        if transcript_entries:
            async with track_duration(evaluation_duration):
                await run_evaluation(session_id, transcript_entries, scoring_criteria)
        else:
            print("No transcript entries found, skipping evaluation")

        active_sessions.dec()
        interviews_completed.inc()
        await transcript_sync.stop()


if __name__ == "__main__":
    start_metrics_server(port=9100)
    cli.run_app(
        WorkerOptions(
            entrypoint_fnc=entrypoint,
            api_key=settings.LIVEKIT_API_KEY,
            api_secret=settings.LIVEKIT_API_SECRET,
            ws_url=settings.LIVEKIT_URL,
        )
    )
