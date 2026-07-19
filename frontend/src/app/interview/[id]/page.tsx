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
      // Keep both interim and final segments in the live map.
      // Final segments stay visible until polling picks them up from the DB.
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

  // Timer
  useEffect(() => {
    if (!token || ended) return;
    const interval = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(interval);
  }, [token, ended]);

  // Poll transcript — when new entries arrive from server, clear matching finalized live segments
  useEffect(() => {
    if (!token || ended) return;
    const interval = setInterval(async () => {
      try {
        const data = await getTranscript(id);
        if (data.transcript) {
          // When server transcript grows, remove finalized live segments
          // since they're now persisted in the DB
          if (data.transcript.length > prevTranscriptLenRef.current) {
            prevTranscriptLenRef.current = data.transcript.length;
            const map = liveSegmentsRef.current;
            // Remove all finalized segments — server has them now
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
    // Clear live segments so they don't persist after ending
    liveSegmentsRef.current.clear();
    setLiveSegments(new Map());
    try {
      await endSession(id);
    } catch {}
    router.push(`/results/${id}`);
  }, [id, router]);

  // Estimate current question number from transcript (AI messages containing "?")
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
      <div className="flex items-center justify-center min-h-[80vh]">
        <div className="text-center">
          <Loader2 className="w-10 h-10 animate-spin text-primary mx-auto mb-4" />
          <p className="text-ink-secondary">Connecting to interview room...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-[80vh]">
        <div className="text-center">
          <p className="text-danger mb-4">{error}</p>
          <button onClick={() => router.push("/practice")} className="text-primary hover:underline">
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
    <div className="h-[calc(100vh-64px)] bg-night flex">
      {/* Main video area */}
      <div className="flex-1 flex flex-col">
        {/* Top bar */}
        <div className="flex items-center justify-between px-6 py-3 bg-night-panel border-b border-night-edge">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 bg-primary rounded-full flex items-center justify-center">
              <Bot className="w-4 h-4 text-white" />
            </div>
            <div>
              <p className="text-white text-sm font-medium">AI Interviewer</p>
              <p className="text-emerald-400 text-xs">Connected</p>
            </div>
          </div>
          <div className="flex items-center gap-4">
            {questionCount > 0 && (
              <div className="flex items-center gap-1.5 text-rose">
                <ListChecks className="w-4 h-4" />
                <span className="text-sm font-medium">Q{currentQuestion}</span>
              </div>
            )}
            <div className="flex items-center gap-2 text-white/50">
              <Clock className="w-4 h-4" />
              <span className="text-sm font-mono">{formatElapsed(elapsed)}</span>
            </div>
          </div>
        </div>

        {/* Voice mismatch warning */}
        {voiceMismatch && (
          <div className="mx-4 mt-2 flex items-center gap-3 bg-red-500/15 border border-red-500/30 rounded-xl px-4 py-3 animate-pulse">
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
      <div className="w-96 bg-white border-l border-line flex flex-col">
        <div className="px-4 py-3 border-b border-line">
          <h3 className="text-xs font-bold uppercase tracking-label text-ink-muted">Live Transcript</h3>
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

// --- Pre-Interview Briefing with Mic/Camera Check ---

function PreInterviewBriefing({ onConsent, onCancel }: { onConsent: () => void; onCancel: () => void }) {
  const [micOk, setMicOk] = useState<boolean | null>(null);
  const [camOk, setCamOk] = useState<boolean | null>(null);
  const [audioLevel, setAudioLevel] = useState(0);
  const [videoStream, setVideoStream] = useState<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [checking, setChecking] = useState(true);

  // Stop all tracks whenever videoStream changes or component unmounts
  useEffect(() => {
    if (videoRef.current && videoStream) {
      videoRef.current.srcObject = videoStream;
    }
    return () => {
      videoStream?.getTracks().forEach((t) => t.stop());
    };
  }, [videoStream]);

  useEffect(() => {
    let audioCtx: AudioContext | null = null;
    let raf = 0;

    async function checkDevices() {
      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        setVideoStream(stream);
        setCamOk(true);
      } catch {
        setCamOk(false);
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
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
          if (micOk === null) {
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
      cancelAnimationFrame(raf);
      audioCtx?.close();
    };
  }, []);

  const deviceReady = micOk !== false && camOk !== false;

  return (
    <div className="flex items-center justify-center min-h-[80vh]">
      <div className="max-w-lg w-full bg-white rounded-card border border-line-brand shadow-card p-8 space-y-6">
        <div className="text-center">
          <div className="w-12 h-12 bg-primary-light rounded-full flex items-center justify-center mx-auto mb-3">
            <Bot className="w-6 h-6 text-primary" />
          </div>
          <h2 className="font-heading text-xl font-semibold text-ink">Interview Preparation</h2>
          <p className="text-sm text-ink-secondary mt-1">Let's make sure everything is set up</p>
        </div>

        {/* Camera preview */}
        <div className="relative bg-night-panel rounded-xl overflow-hidden aspect-video">
          {videoStream ? (
            <video ref={videoRef} autoPlay muted playsInline className="w-full h-full object-cover mirror" style={{ transform: "scaleX(-1)" }} />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-white/40">
              <Camera className="w-10 h-10" />
            </div>
          )}
          {/* Audio level bar */}
          <div className="absolute bottom-3 left-3 right-3 h-1.5 bg-white/20 rounded-full overflow-hidden">
            <div
              className="h-full bg-success rounded-full transition-all duration-75"
              style={{ width: `${Math.min(audioLevel * 500, 100)}%` }}
            />
          </div>
        </div>

        {/* Device status */}
        <div className="flex gap-4">
          <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-lg bg-cream">
            <Mic className="w-4 h-4 text-ink-muted" />
            <span className="text-sm text-ink">Microphone</span>
            <span className="ml-auto">
              {micOk === null ? (
                <Loader2 className="w-4 h-4 animate-spin text-ink-faint" />
              ) : micOk ? (
                <CheckCircle2 className="w-4 h-4 text-success" />
              ) : (
                <AlertCircle className="w-4 h-4 text-danger" />
              )}
            </span>
          </div>
          <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-lg bg-cream">
            <Camera className="w-4 h-4 text-ink-muted" />
            <span className="text-sm text-ink">Camera</span>
            <span className="ml-auto">
              {camOk === null ? (
                <Loader2 className="w-4 h-4 animate-spin text-ink-faint" />
              ) : camOk ? (
                <CheckCircle2 className="w-4 h-4 text-success" />
              ) : (
                <AlertCircle className="w-4 h-4 text-warning" />
              )}
            </span>
          </div>
        </div>

        {/* Tips */}
        <div className="bg-cream rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <Lightbulb className="w-4 h-4 text-primary" />
            <span className="text-xs font-bold uppercase tracking-label text-primary">Interview Tips</span>
          </div>
          <ul className="text-xs text-ink-secondary space-y-1">
            <li>Speak naturally — take your time to think before answering</li>
            <li>It's OK to ask the interviewer to repeat or clarify a question</li>
            <li>Use specific examples from your experience (STAR method)</li>
            <li>You can end the interview at any time using the red button</li>
          </ul>
        </div>

        {/* Consent fine print */}
        <p className="text-[11px] text-ink-faint text-center leading-relaxed">
          By proceeding, you consent to audio/video capture, AI-powered transcription and evaluation.
          Your data can be deleted anytime from your dashboard.
        </p>

        {/* Actions */}
        <div className="flex gap-3">
          <button
            onClick={onCancel}
            className="flex-1 px-4 py-2.5 border border-line rounded-lg text-ink hover:bg-cream transition text-sm"
          >
            Cancel
          </button>
          <button
            onClick={onConsent}
            disabled={checking && !deviceReady}
            className="flex-1 px-4 py-2.5 bg-primary text-white rounded-lg shadow-btn hover:bg-primary-dark transition text-sm font-semibold disabled:opacity-50"
          >
            Start Interview
          </button>
        </div>
      </div>
    </div>
  );
}
