"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { getSession, getTranscript } from "@/lib/api";
import EvaluationCard from "@/components/evaluation-card";
import TranscriptViewer from "@/components/transcript-viewer";
import { Loader2, ArrowLeft, RotateCcw, Bot, User } from "lucide-react";
import Link from "next/link";
import Card from "@/components/ui/card";
import SectionLabel from "@/components/ui/section-label";
import Button from "@/components/ui/button";

const POLL_INTERVAL = 3000;
const MAX_POLL_DURATION = 120000;

export default function ResultsPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<any>(null);
  const [transcript, setTranscript] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [evaluationLoading, setEvaluationLoading] = useState(false);
  const [timedOut, setTimedOut] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const pollingRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startTimeRef = useRef<number>(0);

  const stopPolling = useCallback(() => {
    if (pollingRef.current) {
      clearInterval(pollingRef.current);
      pollingRef.current = null;
    }
    setEvaluationLoading(false);
  }, []);

  // Extracted so "Check again" can restart it without a full page reload.
  const startPolling = useCallback(() => {
    stopPolling();
    setTimedOut(false);
    setElapsed(0);
    setEvaluationLoading(true);
    startTimeRef.current = Date.now();

    pollingRef.current = setInterval(async () => {
      const waited = Date.now() - startTimeRef.current;
      setElapsed(Math.floor(waited / 1000));

      if (waited > MAX_POLL_DURATION) {
        stopPolling();
        setTimedOut(true);
        return;
      }
      try {
        const updated = await getSession(id);
        if (updated.evaluation) {
          setData(updated);
          stopPolling();
        }
      } catch {}
    }, POLL_INTERVAL);
  }, [id, stopPolling]);

  useEffect(() => {
    Promise.all([getSession(id), getTranscript(id)])
      .then(([sessionData, transcriptData]) => {
        setData(sessionData);
        setTranscript(transcriptData.transcript);
        if (!sessionData.evaluation) startPolling();
      })
      .finally(() => setLoading(false));

    return () => stopPolling();
  }, [id, startPolling, stopPolling]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const { session, evaluation, template } = data || {};

  return (
    <div className="max-w-4xl mx-auto px-4 py-12">
      <Link href="/practice" className="flex items-center gap-1 text-sm text-ink-muted hover:text-primary mb-6">
        <ArrowLeft className="w-4 h-4" /> Back to Practice
      </Link>

      <div className="flex items-start justify-between mb-8">
        <div>
          <h1 className="font-heading text-4xl font-semibold tracking-tight text-primary mb-2">
            Interview Results
          </h1>
          <p className="text-ink-secondary">{template?.title || "Interview"}</p>
        </div>
        <Link
          href="/practice"
          className="flex items-center gap-2 bg-primary text-white font-semibold px-4 py-2 rounded-lg shadow-btn hover:bg-primary-dark transition text-sm"
        >
          <RotateCcw className="w-4 h-4" /> Practice Again
        </Link>
      </div>

      {/* Evaluation */}
      {evaluation ? (
        <Card className="p-8 mb-8">
          <SectionLabel className="mb-6">Your Score</SectionLabel>
          <EvaluationCard evaluation={evaluation} />
        </Card>
      ) : evaluationLoading ? (
        <Card className="p-8 mb-8">
          <div className="flex flex-col items-center justify-center py-8 gap-4">
            <Loader2 className="w-10 h-10 animate-spin text-primary" />
            <div className="text-center">
              <p className="text-lg font-medium text-ink">Analyzing your interview...</p>
              {/* Past the expected window, stop repeating a promise the page is
                  visibly not keeping and show the real elapsed time instead. */}
              <p className="text-sm text-ink-muted mt-1">
                {elapsed < 25
                  ? "Our AI is evaluating your performance. This usually takes 10–20 seconds."
                  : `Still working — ${elapsed}s elapsed. This is longer than usual.`}
              </p>
            </div>
          </div>
        </Card>
      ) : (
        <div className="bg-warning-light border border-warning/30 rounded-card p-8 mb-8 text-center">
          <p className="text-warning font-medium">
            {timedOut ? "We couldn't load your evaluation." : "No evaluation is available for this interview."}
          </p>
          <p className="text-sm text-ink-muted mt-2 max-w-md mx-auto">
            Your transcript is saved below and nothing has been lost. Scoring runs
            after the interview and occasionally fails or lags behind.
          </p>
          <Button onClick={startPolling} className="mt-5">
            Check again
          </Button>
        </div>
      )}

      {/* Transcript */}
      <Card className="p-8">
        <SectionLabel className="mb-6">Transcript</SectionLabel>
        <GroupedTranscript entries={transcript} />
      </Card>

      {/* Session info */}
      <div className="mt-6 text-xs text-ink-faint text-center">
        Session: {session?.id} | Status: {session?.status} |{" "}
        {session?.startedAt && new Date(session.startedAt).toLocaleString()}
      </div>
    </div>
  );
}

function mergeConsecutive(entries: any[]) {
  if (!entries.length) return [];
  const merged: any[] = [];
  let cur = { ...entries[0] };
  for (let i = 1; i < entries.length; i++) {
    const e = entries[i];
    if (e.speaker === cur.speaker && (e.timestampMs - cur.timestampMs) < 15000) {
      cur.content += " " + e.content;
    } else {
      merged.push(cur);
      cur = { ...e };
    }
  }
  merged.push(cur);
  return merged;
}

function GroupedTranscript({ entries }: { entries: any[] }) {
  if (!entries || entries.length === 0) {
    return <p className="text-ink-faint text-sm text-center py-4">No transcript available.</p>;
  }

  const merged = mergeConsecutive(entries);

  // Group merged entries into conversation blocks around AI questions
  const groups: { label: string; entries: any[] }[] = [];
  let currentGroup: { label: string; entries: any[] } = { label: "Opening", entries: [] };
  let questionNum = 0;

  for (const entry of merged) {
    const isAiQuestion = entry.speaker === "ai" && entry.content?.includes("?");
    if (isAiQuestion && currentGroup.entries.length > 0) {
      groups.push(currentGroup);
      questionNum++;
      currentGroup = { label: `Question ${questionNum}`, entries: [entry] };
    } else {
      currentGroup.entries.push(entry);
    }
  }
  if (currentGroup.entries.length > 0) groups.push(currentGroup);

  return (
    <div className="space-y-6">
      {groups.map((group, gi) => (
        <div key={gi}>
          <div className="flex items-center gap-2 mb-3">
            <div className="h-px flex-1 bg-line" />
            <span className="text-[11px] text-ink-muted font-bold uppercase tracking-label px-2 whitespace-nowrap">
              {group.label}
            </span>
            <div className="h-px flex-1 bg-line" />
          </div>
          <div className="space-y-3">
            {group.entries.map((entry: any) => {
              const isAi = entry.speaker === "ai";
              return (
                <div key={entry.id} className={`flex gap-2.5 ${isAi ? "flex-row" : "flex-row-reverse"}`}>
                  <div
                    className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 mt-1 ${
                      isAi ? "bg-primary-light" : "bg-surface-alt"
                    }`}
                  >
                    {isAi ? (
                      <Bot className="w-3.5 h-3.5 text-primary" />
                    ) : (
                      <User className="w-3.5 h-3.5 text-ink-secondary" />
                    )}
                  </div>
                  <div className="max-w-[82%]">
                    <span className={`text-[11px] font-semibold ${isAi ? "text-primary" : "text-ink-secondary"}`}>
                      {isAi ? "Alex" : "Candidate"}
                    </span>
                    <div
                      className={`mt-0.5 rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                        isAi
                          ? "bg-cream text-ink rounded-tl-sm"
                          : "bg-primary-light text-ink rounded-tr-sm"
                      }`}
                    >
                      {entry.content}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
