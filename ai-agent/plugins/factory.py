from config import settings
from plugins.language_config import get_language_config


def get_stt_plugin(language: str = "en"):
    """Return the configured STT plugin for LiveKit Agents."""
    provider = settings.STT_PROVIDER.lower()
    lang_config = get_language_config(language)

    if provider == "deepgram":
        from livekit.plugins import deepgram
        return deepgram.STT(
            api_key=settings.DEEPGRAM_API_KEY,
            language=lang_config.stt_language,
        )
    else:
        raise ValueError(f"Unknown STT provider: {provider}")


# Default model per provider. settings.LLM_MODEL overrides any of them, so a
# retired model is recovered with an .env edit instead of a rebuild.
#
# Keep these pointed at models that currently exist. Verify with:
#   curl -H "Authorization: Bearer $KEY" https://api.groq.com/openai/v1/models
#   curl -H "Authorization: Bearer $KEY" \
#        https://generativelanguage.googleapis.com/v1beta/openai/models
#
# "gemini-flash-latest" is an alias Google repoints at the current Flash model,
# so it does not rot the way the pinned "gemini-2.0-flash" did.
DEFAULT_MODELS = {
    "gemini": "gemini-flash-latest",
    "groq": "openai/gpt-oss-120b",
    "anthropic": "claude-sonnet-4-6",
    "openai": "gpt-4o-mini",
    "together": "meta-llama/Llama-3.1-70B-Instruct-Turbo",
    "openrouter": "meta-llama/llama-3.1-70b-instruct",
    "ollama": "llama3.1:8b",
}

# OpenAI-compatible endpoint per provider, and the settings attribute holding
# its key. None means the SDK's own default endpoint.
#
# healthcheck.py reads this so the preflight check talks to exactly the endpoint
# the agent will use. Keeping it here rather than copying it there is deliberate:
# duplicated provider config is what let gemini-2.0-flash and
# llama-3.3-70b-versatile rot in two places at once.
PROVIDER_BASE_URLS = {
    "gemini": "https://generativelanguage.googleapis.com/v1beta/openai",
    "groq": "https://api.groq.com/openai/v1",
    "openai": None,
    "anthropic": None,
    "together": "https://api.together.xyz/v1",
    "openrouter": "https://openrouter.ai/api/v1",
    "ollama": None,  # settings.OLLAMA_BASE_URL, which is per-install
}

PROVIDER_KEY_ATTRS = {
    "gemini": "GOOGLE_API_KEY",
    "groq": "GROQ_API_KEY",
    "openai": "OPENAI_API_KEY",
    "anthropic": "ANTHROPIC_API_KEY",
    "together": "TOGETHER_API_KEY",
    "openrouter": "OPENROUTER_API_KEY",
    "ollama": None,  # local, unauthenticated
}


def resolve_llm():
    """(provider, model, base_url, api_key) for the configured LLM.

    Single source of truth shared by the agent and the preflight check.
    """
    provider = settings.LLM_PROVIDER.lower()
    model = settings.LLM_MODEL or DEFAULT_MODELS.get(provider)
    base_url = PROVIDER_BASE_URLS.get(provider)
    if provider == "ollama":
        base_url = settings.OLLAMA_BASE_URL
    key_attr = PROVIDER_KEY_ATTRS.get(provider)
    api_key = getattr(settings, key_attr, "") if key_attr else ""
    return provider, model, base_url, api_key


def get_llm_plugin(system_prompt: str = ""):
    """Return the configured LLM plugin for LiveKit Agents."""
    provider = settings.LLM_PROVIDER.lower()
    model = settings.LLM_MODEL or DEFAULT_MODELS.get(provider)

    if provider == "gemini":
        # Use OpenAI-compatible interface with Gemini
        from livekit.plugins import openai as lk_openai
        return lk_openai.LLM(
            model=model,
            api_key=settings.GOOGLE_API_KEY,
            base_url="https://generativelanguage.googleapis.com/v1beta/openai",
        )
    elif provider == "groq":
        from livekit.plugins import openai as lk_openai
        return lk_openai.LLM(
            model=model,
            api_key=settings.GROQ_API_KEY,
            base_url="https://api.groq.com/openai/v1",
        )
    elif provider == "anthropic":
        from livekit.plugins import anthropic
        return anthropic.LLM(
            model=model,
            api_key=settings.ANTHROPIC_API_KEY,
        )
    elif provider == "openai":
        from livekit.plugins import openai as lk_openai
        return lk_openai.LLM(
            model=model,
            api_key=settings.OPENAI_API_KEY,
        )
    elif provider == "together":
        from livekit.plugins import openai as lk_openai
        return lk_openai.LLM(
            model=model,
            api_key=settings.TOGETHER_API_KEY,
            base_url="https://api.together.xyz/v1",
        )
    elif provider == "openrouter":
        from livekit.plugins import openai as lk_openai
        return lk_openai.LLM(
            model=model,
            api_key=settings.OPENROUTER_API_KEY,
            base_url="https://openrouter.ai/api/v1",
        )
    elif provider == "ollama":
        from livekit.plugins import openai as lk_openai
        return lk_openai.LLM(
            model=model,
            api_key="ollama",
            base_url=settings.OLLAMA_BASE_URL,
        )
    else:
        raise ValueError(f"Unknown LLM provider: {provider}")


def get_tts_plugin(language: str = "en"):
    """Return the configured TTS plugin for LiveKit Agents."""
    provider = settings.TTS_PROVIDER.lower()
    lang_config = get_language_config(language)

    if provider == "edge":
        from plugins.tts.edge_tts_plugin import EdgeTTSPlugin
        return EdgeTTSPlugin(voice=lang_config.tts_voice_male)
    elif provider == "openai":
        from livekit.plugins import openai as lk_openai
        return lk_openai.TTS(
            model="tts-1",
            voice="onyx",
            api_key=settings.OPENAI_API_KEY,
        )
    else:
        raise ValueError(f"Unknown TTS provider: {provider}")
