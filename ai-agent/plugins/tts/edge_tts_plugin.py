"""Edge TTS plugin for LiveKit Agents - completely free, no API key needed."""

import re
import edge_tts
from livekit.agents import tts, APIConnectOptions, utils


def add_natural_pauses(text: str) -> str:
    """Insert SSML-friendly pauses to make speech sound more natural."""
    # Add slight pauses after transitional phrases
    transitions = [
        "alright", "okay", "so", "now", "well", "great",
        "right", "got it", "makes sense", "interesting",
    ]
    for word in transitions:
        # Add comma after standalone transitional words at sentence start
        pattern = rf"(?i)^({word})\s"
        text = re.sub(pattern, rf"\1, ", text)
        pattern = rf"(?i)\.\s+({word})\s"
        text = re.sub(pattern, rf". \1, ", text)

    # Ensure pauses before question marks (slightly slower delivery)
    text = re.sub(r"(\w)\?", r"\1 ?", text)

    return text


class EdgeTTSPlugin(tts.TTS):
    """Text-to-speech using Microsoft Edge's free TTS service."""

    def __init__(self, voice: str = "en-US-GuyNeural"):
        super().__init__(
            capabilities=tts.TTSCapabilities(streaming=False),
            sample_rate=24000,
            num_channels=1,
        )
        self._voice = voice

    def synthesize(self, text: str, *, conn_options: APIConnectOptions = APIConnectOptions()) -> "EdgeTTSChunkedStream":
        return EdgeTTSChunkedStream(tts=self, input_text=text, voice=self._voice, conn_options=conn_options)


class EdgeTTSChunkedStream(tts.ChunkedStream):
    """ChunkedStream implementation for Edge TTS."""

    def __init__(self, *, tts: EdgeTTSPlugin, input_text: str, voice: str, conn_options: APIConnectOptions):
        super().__init__(tts=tts, input_text=input_text, conn_options=conn_options)
        self._voice = voice

    async def _run(self, output_emitter: tts.AudioEmitter) -> None:
        # Apply natural pauses before synthesis
        text = add_natural_pauses(self.input_text)

        communicate = edge_tts.Communicate(text, self._voice)

        # Collect all MP3 audio bytes
        audio_bytes = bytearray()
        async for chunk in communicate.stream():
            if chunk["type"] == "audio":
                audio_bytes.extend(chunk["data"])

        if not audio_bytes:
            return

        # Initialize emitter with MP3 mime type - the SDK will decode it
        output_emitter.initialize(
            request_id=utils.shortuuid(),
            sample_rate=24000,
            num_channels=1,
            mime_type="audio/mp3",
        )

        # Push the MP3 data and flush
        output_emitter.push(bytes(audio_bytes))
        output_emitter.flush()
