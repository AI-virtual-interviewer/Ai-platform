"use client";

import { useEffect, useRef, useMemo } from "react";
import { Bot, User } from "lucide-react";
import type { LiveSegment } from "./interview-room";

interface TranscriptEntry {
  id: string;
  speaker: "candidate" | "ai";
  content: string;
  timestampMs: number;
}

interface TranscriptViewerProps {
  entries: TranscriptEntry[];
  liveSegments?: Map<string, LiveSegment>;
  aiSpeaking?: boolean;
  candidateSpeaking?: boolean;
}

interface MergedEntry {
  id: string;
  speaker: "candidate" | "ai";
  content: string;
  timestampMs: number;
}

function formatTime(ms: number) {
  const s = Math.floor(ms / 1000);
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

/** Merge consecutive entries from the same speaker into one bubble */
function mergeEntries(entries: TranscriptEntry[]): MergedEntry[] {
  if (entries.length === 0) return [];
  const merged: MergedEntry[] = [];
  let current: MergedEntry = { ...entries[0] };

  for (let i = 1; i < entries.length; i++) {
    const entry = entries[i];
    // Merge if same speaker and within 15s of previous
    if (
      entry.speaker === current.speaker &&
      entry.timestampMs - current.timestampMs < 15000
    ) {
      current.content += " " + entry.content;
    } else {
      merged.push(current);
      current = { ...entry };
    }
  }
  merged.push(current);
  return merged;
}

function MessageBubble({ entry }: { entry: MergedEntry }) {
  const isAi = entry.speaker === "ai";
  return (
    <div className={`flex gap-2.5 ${isAi ? "flex-row" : "flex-row-reverse"}`}>
      <div
        className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mt-1 ${
          isAi ? "bg-purple-100" : "bg-blue-100"
        }`}
      >
        {isAi ? (
          <Bot className="w-3.5 h-3.5 text-purple-600" />
        ) : (
          <User className="w-3.5 h-3.5 text-blue-600" />
        )}
      </div>
      <div className="max-w-[82%] space-y-0.5">
        <div className="flex items-center gap-2 mb-0.5">
          <span className={`text-[11px] font-medium ${isAi ? "text-purple-600" : "text-blue-600"}`}>
            {isAi ? "Alex" : "You"}
          </span>
          <span className="text-[10px] text-gray-400">
            {formatTime(entry.timestampMs)}
          </span>
        </div>
        <div
          className={`rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
            isAi
              ? "bg-gray-100 text-gray-800 rounded-tl-sm"
              : "bg-blue-50 text-gray-800 rounded-tr-sm"
          }`}
        >
          {entry.content}
        </div>
      </div>
    </div>
  );
}

function LiveBubble({ segment }: { segment: LiveSegment }) {
  const isAi = segment.speaker === "ai";
  return (
    <div className={`flex gap-2.5 ${isAi ? "flex-row" : "flex-row-reverse"}`}>
      <div
        className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mt-1 ${
          isAi ? "bg-purple-100" : "bg-blue-100"
        }`}
      >
        {isAi ? (
          <Bot className="w-3.5 h-3.5 text-purple-600" />
        ) : (
          <User className="w-3.5 h-3.5 text-blue-600" />
        )}
      </div>
      <div className="max-w-[82%] space-y-0.5">
        <div className="flex items-center gap-2 mb-0.5">
          <span className={`text-[11px] font-medium ${isAi ? "text-purple-600" : "text-blue-600"}`}>
            {isAi ? "Alex" : "You"}
          </span>
          <span className="text-[10px] text-green-500 font-medium">live</span>
        </div>
        <div
          className={`rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
            isAi
              ? "bg-gray-100 text-gray-800 rounded-tl-sm"
              : "bg-blue-50 text-gray-800 rounded-tr-sm"
          }`}
        >
          {segment.text}
          {!segment.isFinal && (
            <span className="inline-block w-[2px] h-3.5 ml-0.5 bg-gray-400 animate-pulse align-text-bottom" />
          )}
        </div>
      </div>
    </div>
  );
}

function TypingIndicator({ speaker }: { speaker: "ai" | "candidate" }) {
  const isAi = speaker === "ai";
  return (
    <div className={`flex gap-2.5 ${isAi ? "flex-row" : "flex-row-reverse"}`}>
      <div
        className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mt-1 ${
          isAi ? "bg-purple-100" : "bg-blue-100"
        }`}
      >
        {isAi ? (
          <Bot className="w-3.5 h-3.5 text-purple-600" />
        ) : (
          <User className="w-3.5 h-3.5 text-blue-600" />
        )}
      </div>
      <div
        className={`rounded-2xl px-4 py-2.5 ${
          isAi ? "bg-gray-100 rounded-tl-sm" : "bg-blue-50 rounded-tr-sm"
        }`}
      >
        <div className="flex items-center gap-1">
          <span className="w-1.5 h-1.5 rounded-full bg-gray-400 animate-bounce [animation-delay:0ms]" />
          <span className="w-1.5 h-1.5 rounded-full bg-gray-400 animate-bounce [animation-delay:150ms]" />
          <span className="w-1.5 h-1.5 rounded-full bg-gray-400 animate-bounce [animation-delay:300ms]" />
        </div>
      </div>
    </div>
  );
}

export default function TranscriptViewer({
  entries,
  liveSegments,
  aiSpeaking,
  candidateSpeaking,
}: TranscriptViewerProps) {
  const endRef = useRef<HTMLDivElement>(null);

  const merged = useMemo(() => mergeEntries(entries), [entries]);

  // Separate live segments by speaker, filtering out any whose text
  // already appears in the polled transcript (dedup safety net)
  const aiLive: LiveSegment[] = [];
  const candidateLive: LiveSegment[] = [];
  if (liveSegments) {
    // Build a set of existing transcript content for fast lookup
    const existingContent = new Set(entries.map((e) => e.content?.trim()));
    liveSegments.forEach((seg) => {
      // Skip finalized segments whose content is already in the transcript
      if (seg.isFinal && existingContent.has(seg.text?.trim())) return;
      if (seg.speaker === "ai") aiLive.push(seg);
      else candidateLive.push(seg);
    });
  }

  const hasLiveContent = aiLive.length > 0 || candidateLive.length > 0;
  const showAiDots = aiSpeaking && aiLive.length === 0;
  const showCandidateDots = candidateSpeaking && candidateLive.length === 0;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [entries, liveSegments, aiSpeaking, candidateSpeaking]);

  if (merged.length === 0 && !hasLiveContent && !aiSpeaking && !candidateSpeaking) {
    return (
      <div className="text-center text-gray-400 py-8 text-sm">
        Transcript will appear here as the interview progresses...
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {merged.map((entry) => (
        <MessageBubble key={entry.id} entry={entry} />
      ))}

      {/* Live streaming transcription */}
      {aiLive.map((seg) => (
        <LiveBubble key={`live-ai-${seg.id}`} segment={seg} />
      ))}
      {candidateLive.map((seg) => (
        <LiveBubble key={`live-cand-${seg.id}`} segment={seg} />
      ))}

      {/* Typing dots when speaking but no transcription yet */}
      {showAiDots && <TypingIndicator speaker="ai" />}
      {showCandidateDots && <TypingIndicator speaker="candidate" />}

      <div ref={endRef} />
    </div>
  );
}
