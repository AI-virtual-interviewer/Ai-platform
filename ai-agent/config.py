from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    # LiveKit
    LIVEKIT_URL: str = "ws://localhost:7880"
    LIVEKIT_API_KEY: str = "devkey"
    LIVEKIT_API_SECRET: str = "secret"

    # Backend API
    API_BASE_URL: str = "http://localhost:4000"
    INTERNAL_API_KEY: str = ""

    # AI Providers
    STT_PROVIDER: str = "deepgram"
    LLM_PROVIDER: str = "gemini"
    TTS_PROVIDER: str = "edge"

    # Override the LLM model without a code change or image rebuild. Empty means
    # "use the provider's default" in plugins/factory.py. Providers retire models
    # with no warning -- gemini-2.0-flash and llama-3.3-70b-versatile both went
    # 404 in production while hardcoded -- so this exists to make the recovery an
    # .env edit and a container restart.
    LLM_MODEL: str = ""

    # API Keys
    DEEPGRAM_API_KEY: str = ""
    GOOGLE_API_KEY: str = ""
    GROQ_API_KEY: str = ""
    ANTHROPIC_API_KEY: str = ""
    OPENAI_API_KEY: str = ""
    TOGETHER_API_KEY: str = ""
    OPENROUTER_API_KEY: str = ""
    OLLAMA_BASE_URL: str = "http://localhost:11434/v1"

    # Edge TTS
    EDGE_TTS_VOICE: str = "en-US-GuyNeural"

    class Config:
        env_file = "../.env"
        extra = "ignore"


settings = Settings()
