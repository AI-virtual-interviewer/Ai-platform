"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { joinSession, endSession, getTranscript } from "@/lib/api";
import { isAuthenticated } from "@/lib/auth";
import InterviewRoom, { SpeakingState, LiveSegment } from "@/components/interview-room";
import TranscriptViewer from "@/components/transcript-viewer";
import { Loader2, Clock, Bot, Mic, Camera, CheckCircle2, AlertCircle, Lightbulb, ListChecks, ShieldAlert } from "lucide-react";

const LIVEKIT_URL = process.env.NEXT_PUBLIC_LIVEKIT_URL || "ws://localhost:7880";

export default function InterviewPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [token, setToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [transcript, setTranscript] = useState<any[]>([]);
  const [elapsed, setElapsed] = useState(0);
  const [ended, setEnded] = useState(false);
  const [consented, setConsented] = useState(false);
  const [speaking, setSpeaking] = useState<SpeakingState>({ aiSpeaking: false, candidateSpeaking: false });
  const liveSegmentsRef = useRef(new Map<string, LiveSegment>());
  const [liveSegments, setLiveSegments] = useState(new Map<string, LiveSegment>());
  const prevTranscriptLenRef = useRef(0);
  const [voiceMismatch, setVoiceMismatch] = useState(false);

  const handleSpeakingChange = useCallback((state: SpeakingState) => {
    setSpeaking(state);
  }, []);

  const handleVoiceMismatch = useCallback((mismatch: boolean) => {
    setVoiceMismatch(mismatch);
  }, []);

  const handleLiveTranscription = useCallback((segments: LiveSegment[]) => {
    const map = liveSegmentsRef.current;
    for (const seg of segments) {
      map.set(seg.id, seg);
    }
    setLiveSegments(new Map(map));
  }, []);

  useEffect(() => {
    if (!isAuthenticated()) {
      router.push("/login");
      return;
    }
    setLoading(false);
  }, [router]);

  const handleConsent = () => {
    setConsented(true);
    setLoading(true);
    joinSession(id)
      .then((data) => setToken(data.livekitToken))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (!token || ended) return;
    const interval = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(interval);
  }, [token, ended]);

  useEffect(() => {
    if (!token || ended) return;
    const interval = setInterval(async () => {
      try {
        const data = await getTranscript(id);
        if (data.transcript) {
          if (data.transcript.length > prevTranscriptLenRef.current) {
            prevTranscriptLenRef.current = data.transcript.length;
            const map = liveSegmentsRef.current;
            for (const [segId, seg] of map) {
              if (seg.isFinal) map.delete(segId);
            }
            setLiveSegments(new Map(map));
          }
          setTranscript(data.transcript);
        }
      } catch {}
    }, 2000);
    return () => clearInterval(interval);
  }, [id, token, ended]);

  const handleEnd = useCallback(async () => {
    setEnded(true);
    liveSegmentsRef.current.clear();
    setLiveSegments(new Map());
    try {
      await endSession(id);
    } catch {}
    router.push(`/results/${id}`);
  }, [id, router]);

  const questionCount = transcript.filter(
    (t) => t.speaker === "ai" && t.content?.includes("?")
  ).length;
  const currentQuestion = Math.max(1, questionCount);

  const formatElapsed = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}`;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[80vh] bg-cream">
        <div className="text-center">
          <Loader2 className="w-10 h-10 animate-spin text-lavender mx-auto mb-4" />
          <p className="text-on-surface-variant">Connecting to interview room...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-[80vh] bg-cream">
        <div className="text-center">
          <p className="text-[#ba1a1a] mb-4">{error}</p>
          <button onClick={() => router.push("/practice")} className="text-lavender hover:underline label-uppercase">
            Back to Practice
          </button>
        </div>
      </div>
    );
  }

  if (!consented) {
    return <PreInterviewBriefing onConsent={handleConsent} onCancel={() => router.push("/practice")} />;
  }

  return (
    <div className="h-[calc(100vh-64px)] bg-gray-950 flex">
      {/* Main video area */}
      <div className="flex-1 flex flex-col">
        {/* Top bar */}
        <div className="flex items-center justify-between px-6 py-3 bg-gray-900 border-b border-gray-800">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-lavender flex items-center justify-center rounded-full">
              <Bot className="w-4 h-4 text-white" />
            </div>
            <div>
              <p className="text-white text-sm font-medium">AI Interviewer</p>
              <p className="text-green-400 text-xs">Connected</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            {questionCount > 0 && (
              <div className="flex items-center gap-1.5 text-lavender-light">
                <ListChecks className="w-4 h-4" />
                <span className="text-sm font-medium">Q{currentQuestion}</span>
              </div>
            )}
            <div className="flex items-center gap-2 text-gray-400">
              <Clock className="w-4 h-4" />
              <span className="text-sm font-mono">{formatElapsed(elapsed)}</span>
            </div>
          </div>
        </div>

        {/* Voice mismatch warning */}
        {voiceMismatch && (
          <div className="mx-4 mt-2 flex items-center gap-3 bg-red-500/15 border-[1.5px] border-red-500/30 px-4 py-3 animate-pulse rounded-xl">
            <ShieldAlert className="w-5 h-5 text-red-400 flex-shrink-0" />
            <div>
              <p className="text-red-300 text-sm font-semibold">Voice Mismatch Detected</p>
              <p className="text-red-400/80 text-xs">The current speaker's voice differs from the candidate who started this interview.</p>
            </div>
          </div>
        )}

        {/* Video */}
        {token && (
          <InterviewRoom
            token={token}
            serverUrl={LIVEKIT_URL}
            onDisconnect={handleEnd}
            onSpeakingChange={handleSpeakingChange}
            onLiveTranscription={handleLiveTranscription}
            onVoiceMismatch={handleVoiceMismatch}
            aiSpeaking={speaking.aiSpeaking}
          />
        )}
      </div>

      {/* Transcript sidebar */}
      <div className="w-96 bg-cream border-l-[1.5px] border-charcoal flex flex-col">
        <div className="px-4 py-3 border-b-[1.5px] border-charcoal">
          <h3 className="label-uppercase text-charcoal">Live Transcript</h3>
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          <TranscriptViewer
            entries={transcript}
            liveSegments={liveSegments}
            aiSpeaking={speaking.aiSpeaking}
            candidateSpeaking={speaking.candidateSpeaking}
          />
        </div>
      </div>
    </div>
  );
}

// --- Pre-Interview Briefing ---

function PreInterviewBriefing({ onConsent, onCancel }: { onConsent: () => void; onCancel: () => void }) {
  const [micOk, setMicOk] = useState<boolean | null>(null);
  const [camOk, setCamOk] = useState<boolean | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [videoStream, setVideoStream] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [checking, setChecking] = useState(true);

  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (videoRef.current && videoStream) {
      videoRef.current.srcObject = videoStream;
    }
    return () => {
      videoStream?.getTracks().forEach((t) => t.stop());
    };
  }, [videoStream]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, []);

  useEffect(() => {
    let audioCtx: AudioContext | null = null;
    let raf = 0;
    let cancelled = false;

    async function checkDevices() {
      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        setVideoStream(stream);
        setCamOk(true);
      } catch {
        setCamOk(false);
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
          streamRef.current = stream;
          setVideoStream(stream);
        } catch {
          setMicOk(false);
          setChecking(false);
          return;
        }
      }

      try {
        audioCtx = new AudioContext();
        const source = audioCtx.createMediaStreamSource(stream!);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        let maxLevel = 0;
        let frames = 0;
        function tick() {
          if (cancelled) return;
          analyser.getByteFrequencyData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i++) sum += data[i];
          const level = sum / data.length / 255;
          setAudioLevel(level);
          if (level > 0.01) maxLevel = Math.max(maxLevel, level);
          frames++;
          if (frames > 120) {
            setMicOk(maxLevel > 0.005);
            setChecking(false);
          } else {
            raf = requestAnimationFrame(tick);
          }
        }
        tick();

        setTimeout(() => {
          if (!cancelled && micOk === null) {
            setMicOk(true);
            setChecking(false);
          }
        }, 3000);
      } catch {
        setMicOk(false);
        setChecking(false);
      }
    }

    checkDevices();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      audioCtx?.close();
    };
  }, []);

  const deviceReady = micOk !== false && camOk !== false;

  return (
    <div className="flex items-center justify-center min-h-[80vh] bg-cream">
      <div className="max-w-lg w-full border-editorial bg-white p-8 space-y-6 rounded-2xl">
        <div className="text-center">
          <div className="w-12 h-12 border-editorial bg-lavender-light flex items-center justify-center mx-auto mb-3 rounded-xl">
            <Bot className="w-6 h-6 text-lavender" />
          </div>
          <h2 className="font-editorial text-xl font-bold text-charcoal">Interview Preparation</h2>
          <p className="text-sm text-on-surface-variant mt-1">Let&apos;s make sure everything is set up</p>
        </div>

        {/* Camera preview */}
        <div className="relative bg-gray-900 overflow-hidden aspect-video border-editorial rounded-2xl">
          {videoStream ? (
            <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover" style={{ transform: "scaleX(-1)" }} />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-500">
              <Camera className="w-10 h-10" />
            </div>
          )}
          {/* Audio level bar */}
          <div className="absolute bottom-3 left-3 right-3 h-1.5 bg-gray-700 overflow-hidden rounded-full">
            <div
              className="h-full bg-lavender-light transition-all duration-75 rounded-full"
              style={{ width: `${Math.min(audioLevel * 500, 100)}%` }}
            />
          </div>
        </div>

        {/* Device status */}
        <div className="flex gap-4">
          <div className="flex-1 flex items-center gap-2 px-3 py-2 border-editorial bg-cream rounded-xl">
            <Mic className="w-4 h-4 text-outline" />
            <span className="text-sm text-charcoal">Microphone</span>
            <span className="ml-auto">
              {micOk === null ? (
                <Loader2 className="w-4 h-4 animate-spin text-outline" />
              ) : micOk ? (
                <CheckCircle2 className="w-4 h-4 text-lavender" />
              ) : (
                <AlertCircle className="w-4 h-4 text-[#ba1a1a]" />
              )}
            </span>
          </div>
          <div className="flex-1 flex items-center gap-2 px-3 py-2 border-editorial bg-cream rounded-xl">
            <Camera className="w-4 h-4 text-outline" />
            <span className="text-sm text-charcoal">Camera</span>
            <span className="ml-auto">
              {camOk === null ? (
                <Loader2 className="w-4 h-4 animate-spin text-outline" />
              ) : camOk ? (
                <CheckCircle2 className="w-4 h-4 text-lavender" />
              ) : (
                <AlertCircle className="w-4 h-4 text-yellow-600" />
              )}
            </span>
          </div>
        </div>

        {/* Tips */}
        <div className="border-editorial bg-lavender-pale p-4 rounded-xl">
          <div className="flex items-center gap-2 mb-2">
            <Lightbulb className="w-4 h-4 text-lavender" />
            <span className="label-uppercase text-lavender-dark">Interview Tips</span>
          </div>
          <ul className="text-xs text-charcoal space-y-1">
            <li>Speak naturally — take your time to think before answering</li>
            <li>It&apos;s OK to ask the interviewer to repeat or clarify a question</li>
            <li>Use specific examples from your experience (STAR method)</li>
            <li>You can end the interview at any time using the red button</li>
          </ul>
        </div>

        {/* Consent */}
        <p className="text-[11px] text-outline text-center leading-relaxed">
          By proceeding, you consent to audio/video capture, AI-powered transcription and evaluation.
          Your data can be deleted anytime from your dashboard.
        </p>

        {/* Actions */}
        <div className="flex gap-3">
          <button
            onClick={onCancel}
            className="flex-1 btn-secondary py-2.5 text-sm"
          >
            Cancel
          </button>
          <button
            onClick={onConsent}
            disabled={checking && !deviceReady}
            className="flex-1 btn-primary py-2.5 text-sm disabled:opacity-50"
          >
            Start Interview
          </button>
        </div>
      </div>
    </div>
  );
}
