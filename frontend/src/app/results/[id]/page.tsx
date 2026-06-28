"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { getSession, getTranscript } from "@/lib/api";
import { isAuthenticated } from "@/lib/auth";
import EvaluationCard from "@/components/evaluation-card";
import { Loader2, ArrowLeft, RotateCcw, Bot, User } from "lucide-react";
import Link from "next/link";

export default function ResultsPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<any>(null);
  const [transcript, setTranscript] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!isAuthenticated()) {
      router.push("/login");
      return;
    }

    Promise.all([getSession(id), getTranscript(id)])
      .then(([sessionData, transcriptData]) => {
        setData(sessionData);
        setTranscript(transcriptData.transcript);
      })
      .finally(() => setLoading(false));
  }, [id, router]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-lavender" />
      </div>
    );
  }

  const { session, evaluation, template } = data || {};

  return (
    <div className="max-w-4xl mx-auto px-4 py-16">
      <Link href="/practice" className="flex items-center gap-1 label-uppercase text-outline hover:text-lavender mb-6 text-[12px]">
        <ArrowLeft className="w-4 h-4" /> Back to Practice
      </Link>

      <div className="flex items-start justify-between mb-8 border-b-editorial pb-6">
        <div>
          <h1 className="font-editorial text-3xl font-bold mb-2">Interview Results</h1>
          <p className="text-on-surface-variant">{template?.title || "Interview"}</p>
        </div>
        <Link href="/practice" className="btn-primary flex items-center gap-2 text-sm">
          <RotateCcw className="w-4 h-4" /> Practice Again
        </Link>
      </div>

      {/* Evaluation */}
      {evaluation ? (
        <div className="border-editorial bg-white p-8 mb-8 rounded-2xl">
          <h2 className="font-editorial text-xl font-semibold mb-6">Your Score</h2>
          <EvaluationCard evaluation={evaluation} />
        </div>
      ) : (
        <div className="bg-yellow-50 border-editorial border-yellow-700 p-8 mb-8 text-center rounded-xl">
          <p className="text-yellow-700">Evaluation is being processed. Refresh in a few moments.</p>
        </div>
      )}

      {/* Transcript */}
      <div className="border-editorial bg-white p-8 rounded-2xl">
        <h2 className="font-editorial text-xl font-semibold mb-6">Transcript</h2>
        <GroupedTranscript entries={transcript} />
      </div>

      {/* Session info */}
      <div className="mt-6 text-sm text-outline text-center">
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
    return <p className="text-outline text-sm text-center py-4">No transcript available.</p>;
  }

  const merged = mergeConsecutive(entries);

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
            <div className="h-[1.5px] flex-1 bg-charcoal" />
            <span className="label-uppercase text-[11px] text-outline px-2 whitespace-nowrap">
              {group.label}
            </span>
            <div className="h-[1.5px] flex-1 bg-charcoal" />
          </div>
          <div className="space-y-3">
            {group.entries.map((entry: any) => {
              const isAi = entry.speaker === "ai";
              return (
                <div key={entry.id} className={`flex gap-2.5 ${isAi ? "flex-row" : "flex-row-reverse"}`}>
                  <div
                    className={`w-7 h-7 border-editorial flex items-center justify-center flex-shrink-0 mt-1 rounded-full ${
                      isAi ? "bg-lavender-light" : "bg-surface-container"
                    }`}
                  >
                    {isAi ? (
                      <Bot className="w-3.5 h-3.5 text-lavender" />
                    ) : (
                      <User className="w-3.5 h-3.5 text-charcoal" />
                    )}
                  </div>
                  <div className="max-w-[82%]">
                    <span className={`label-uppercase text-[10px] ${isAi ? "text-lavender" : "text-charcoal"}`}>
                      {isAi ? "Alex" : "Candidate"}
                    </span>
                    <div
                      className={`mt-0.5 px-3.5 py-2 text-sm leading-relaxed border-editorial rounded-2xl ${
                        isAi ? "bg-lavender-pale text-charcoal" : "bg-surface-container text-charcoal"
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
