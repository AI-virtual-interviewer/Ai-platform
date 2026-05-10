"""Language configuration for multilingual interview support."""

from dataclasses import dataclass


@dataclass
class LanguageConfig:
    code: str
    display_name: str
    stt_language: str
    tts_voice_male: str
    tts_voice_female: str
    llm_instruction: str
    greeting: str


SUPPORTED_LANGUAGES: dict[str, LanguageConfig] = {
    "en": LanguageConfig(
        code="en",
        display_name="English",
        stt_language="en",
        tts_voice_male="en-US-GuyNeural",
        tts_voice_female="en-US-JennyNeural",
        llm_instruction="",
        greeting=(
            "Hi there! I'm Alex, and I'll be your interviewer today. "
            "Thanks for taking the time. How are you doing?"
        ),
    ),
    "hi": LanguageConfig(
        code="hi",
        display_name="Hindi",
        stt_language="hi",
        tts_voice_male="hi-IN-MadhurNeural",
        tts_voice_female="hi-IN-SwaraNeural",
        llm_instruction="You MUST respond entirely in Hindi (Devanagari script). The interview questions are in English but you must translate and ask them in Hindi. All your responses must be in Hindi.",
        greeting="नमस्ते! आपके इंटरव्यू में आपका स्वागत है। मैं आज आपका AI इंटरव्यूअर हूँ। क्या आप शुरू करने के लिए तैयार हैं?",
    ),
    "ta": LanguageConfig(
        code="ta",
        display_name="Tamil",
        stt_language="ta",
        tts_voice_male="ta-IN-ValluvarNeural",
        tts_voice_female="ta-IN-PallaviNeural",
        llm_instruction="You MUST respond entirely in Tamil (Tamil script). The interview questions are in English but you must translate and ask them in Tamil. All your responses must be in Tamil.",
        greeting="வணக்கம்! உங்கள் நேர்காணலுக்கு வரவேற்கிறேன். நான் இன்று உங்கள் AI நேர்காணல் அலுவலர். நீங்கள் தயாரா?",
    ),
    "te": LanguageConfig(
        code="te",
        display_name="Telugu",
        stt_language="te",
        tts_voice_male="te-IN-MohanNeural",
        tts_voice_female="te-IN-ShrutiNeural",
        llm_instruction="You MUST respond entirely in Telugu (Telugu script). The interview questions are in English but you must translate and ask them in Telugu. All your responses must be in Telugu.",
        greeting="నమస్కారం! మీ ఇంటర్వ్యూకి స్వాగతం. నేను ఈరోజు మీ AI ఇంటర్వ్యూయర్. మీరు ప్రారంభించడానికి సిద్ధంగా ఉన్నారా?",
    ),
    "kn": LanguageConfig(
        code="kn",
        display_name="Kannada",
        stt_language="kn",
        tts_voice_male="kn-IN-GaganNeural",
        tts_voice_female="kn-IN-SapnaNeural",
        llm_instruction="You MUST respond entirely in Kannada (Kannada script). The interview questions are in English but you must translate and ask them in Kannada. All your responses must be in Kannada.",
        greeting="ನಮಸ್ಕಾರ! ನಿಮ್ಮ ಸಂದರ್ಶನಕ್ಕೆ ಸ್ವಾಗತ. ನಾನು ಇಂದು ನಿಮ್ಮ AI ಸಂದರ್ಶಕ. ನೀವು ಪ್ರಾರಂಭಿಸಲು ಸಿದ್ಧರಿದ್ದೀರಾ?",
    ),
    "bn": LanguageConfig(
        code="bn",
        display_name="Bengali",
        stt_language="bn",
        tts_voice_male="bn-IN-BashkarNeural",
        tts_voice_female="bn-IN-TanishaaNeural",
        llm_instruction="You MUST respond entirely in Bengali (Bengali script). The interview questions are in English but you must translate and ask them in Bengali. All your responses must be in Bengali.",
        greeting="নমস্কার! আপনার ইন্টারভিউতে স্বাগতম। আমি আজ আপনার AI ইন্টারভিউয়ার। আপনি কি শুরু করতে প্রস্তুত?",
    ),
    "mr": LanguageConfig(
        code="mr",
        display_name="Marathi",
        stt_language="mr",
        tts_voice_male="mr-IN-ManoharNeural",
        tts_voice_female="mr-IN-AarohiNeural",
        llm_instruction="You MUST respond entirely in Marathi (Devanagari script). The interview questions are in English but you must translate and ask them in Marathi. All your responses must be in Marathi.",
        greeting="नमस्कार! तुमच्या मुलाखतीत आपले स्वागत आहे. मी आज तुमचा AI मुलाखतकार आहे. तुम्ही सुरू करायला तयार आहात का?",
    ),
    "es": LanguageConfig(
        code="es",
        display_name="Spanish",
        stt_language="es",
        tts_voice_male="es-ES-AlvaroNeural",
        tts_voice_female="es-ES-ElviraNeural",
        llm_instruction="You MUST respond entirely in Spanish. The interview questions are in English but you must translate and ask them in Spanish. All your responses must be in Spanish.",
        greeting="¡Hola! Bienvenido a su entrevista. Soy su entrevistador de IA hoy. ¿Está listo para comenzar?",
    ),
    "fr": LanguageConfig(
        code="fr",
        display_name="French",
        stt_language="fr",
        tts_voice_male="fr-FR-HenriNeural",
        tts_voice_female="fr-FR-DeniseNeural",
        llm_instruction="You MUST respond entirely in French. The interview questions are in English but you must translate and ask them in French. All your responses must be in French.",
        greeting="Bonjour ! Bienvenue à votre entretien. Je suis votre intervieweur IA aujourd'hui. Êtes-vous prêt à commencer ?",
    ),
    "de": LanguageConfig(
        code="de",
        display_name="German",
        stt_language="de",
        tts_voice_male="de-DE-ConradNeural",
        tts_voice_female="de-DE-KatjaNeural",
        llm_instruction="You MUST respond entirely in German. The interview questions are in English but you must translate and ask them in German. All your responses must be in German.",
        greeting="Hallo! Willkommen zu Ihrem Interview. Ich bin heute Ihr KI-Interviewer. Sind Sie bereit zu beginnen?",
    ),
    "ja": LanguageConfig(
        code="ja",
        display_name="Japanese",
        stt_language="ja",
        tts_voice_male="ja-JP-KeitaNeural",
        tts_voice_female="ja-JP-NanamiNeural",
        llm_instruction="You MUST respond entirely in Japanese. The interview questions are in English but you must translate and ask them in Japanese. All your responses must be in Japanese.",
        greeting="こんにちは！面接へようこそ。本日はAI面接官を務めさせていただきます。始めてもよろしいですか？",
    ),
    "zh": LanguageConfig(
        code="zh",
        display_name="Mandarin Chinese",
        stt_language="zh",
        tts_voice_male="zh-CN-YunxiNeural",
        tts_voice_female="zh-CN-XiaoxiaoNeural",
        llm_instruction="You MUST respond entirely in Mandarin Chinese (Simplified Chinese). The interview questions are in English but you must translate and ask them in Chinese. All your responses must be in Chinese.",
        greeting="你好！欢迎参加面试。我是今天的AI面试官。你准备好开始了吗？",
    ),
    "ar": LanguageConfig(
        code="ar",
        display_name="Arabic",
        stt_language="ar",
        tts_voice_male="ar-SA-HamedNeural",
        tts_voice_female="ar-SA-ZariyahNeural",
        llm_instruction="You MUST respond entirely in Arabic. The interview questions are in English but you must translate and ask them in Arabic. All your responses must be in Arabic.",
        greeting="مرحباً! أهلاً بك في المقابلة. أنا المحاور الذكي اليوم. هل أنت مستعد للبدء؟",
    ),
}


def get_language_config(code: str) -> LanguageConfig:
    """Get language config by code, defaults to English."""
    return SUPPORTED_LANGUAGES.get(code, SUPPORTED_LANGUAGES["en"])
