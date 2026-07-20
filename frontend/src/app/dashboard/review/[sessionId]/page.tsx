"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { getSession, getTranscript, getRecording, setDecision } from "@/lib/api";
import { useAuth } from "@/components/auth-provider";
import EvaluationCard from "@/components/evaluation-card";
import { Loader2, ArrowLeft, Bot, User, Video } from "lucide-react";
import Card from "@/components/ui/card";
import Badge from "@/components/ui/badge";
import Button from "@/components/ui/button";
import SectionLabel from "@/components/ui/section-label";

type Decision = "advance" | "hold" | "reject";

const decisionTone: Record<Decision, "success" | "warning" | "danger"> = {
  advance: "success",
  hold: "warning",
  reject: "danger",
};

export default function ReviewPage() {
  const { sessionId } = useParams<{ sessionId: string }>();
  const { user } = useAuth();
  const isAdmin = user?.role === "employer_admin";
  const [data, setData] = useState<any>(null);
  const [transcript, setTranscript] = useState<any[]>([]);
  const [recordingUrl, setRecordingUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notes, setNotes] = useState("");
  const [saving, setSaving] = useState<Decision | null>(null);

  useEffect(() => {
    Promise.all([
      getSession(sessionId),
      getTranscript(sessionId),
      getRecording(sessionId).catch(() => null),
    ])
      .then(([sessionData, transcriptData, recording]) => {
        setData(sessionData);
        setTranscript(transcriptData.transcript);
        setNotes(sessionData.session?.decisionNotes || "");
        if (recording?.url) setRecordingUrl(recording.url);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [sessionId]);

  async function handleDecision(decision: Decision) {
    setError("");
    setSaving(decision);
    try {
      const result = await setDecision(sessionId, decision, notes || undefined);
      setData((prev: any) => ({ ...prev, session: result.session }));
    } catch (err: any) {
      setError(err.message || "Failed to save decision");
    } finally {
      setSaving(null);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const { session, evaluation, template } = data || {};

  if (!session) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 text-center text-ink-muted">
        {error || "Session not found."}
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-12">
      {session.jobId && (
        <Link
          href={`/dashboard/jobs/${session.jobId}`}
          className="flex items-center gap-1 text-sm text-ink-muted hover:text-primary mb-6"
        >
          <ArrowLeft className="w-4 h-4" /> Back to pipeline
        </Link>
      )}

      <div className="flex flex-wrap items-start justify-between gap-4 mb-8">
        <div>
          <h1 className="font-heading text-4xl font-semibold tracking-tight text-primary mb-1">
            Candidate Review
          </h1>
          <p className="text-ink-secondary">{template?.title || "Interview"}</p>
        </div>
        {session.decision && (
          <Badge tone={decisionTone[session.decision as Decision] || "neutral"}>
            {session.decision}
          </Badge>
        )}
      </div>

      {error && (
        <div className="bg-danger-light text-danger text-sm p-3 rounded-lg mb-4">{error}</div>
      )}

      {/* Decision bar */}
      {isAdmin && (
        <Card className="mb-8">
          <SectionLabel className="mb-3">Your decision</SectionLabel>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Notes (optional) — visible to your team only"
            rows={2}
            className="w-full bg-white border-0 border-b border-ink-faint rounded-t px-3 py-3 text-sm text-ink placeholder:text-ink-faint focus:border-primary focus:outline-none resize-y mb-4"
          />
          <div className="flex gap-3">
            <Button onClick={() => handleDecision("advance")} disabled={saving !== null} className="flex-1">
              {saving === "advance" ? <Loader2 className="w-4 h-4 animate-spin" /> : null} Advance
            </Button>
            <Button variant="secondary" onClick={() => handleDecision("hold")} disabled={saving !== null} className="flex-1">
              {saving === "hold" ? <Loader2 className="w-4 h-4 animate-spin" /> : null} Hold
            </Button>
            <Button variant="danger" onClick={() => handleDecision("reject")} disabled={saving !== null} className="flex-1">
              {saving === "reject" ? <Loader2 className="w-4 h-4 animate-spin" /> : null} Reject
            </Button>
          </div>
        </Card>
      )}

      {/* Evaluation */}
      <Card className="p-8 mb-8">
        <SectionLabel className="mb-6">AI Evaluation</SectionLabel>
        {evaluation ? (
          <EvaluationCard evaluation={evaluation} />
        ) : (
          <p className="text-sm text-ink-muted">Evaluation is not ready yet.</p>
        )}
      </Card>

      {/* Recording */}
      {recordingUrl && (
        <Card className="mb-8">
          <SectionLabel className="mb-3">Recording</SectionLabel>
          <a
            href={recordingUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
          >
            <Video className="w-4 h-4" /> Watch the interview recording
          </a>
        </Card>
      )}

      {/* Transcript */}
      <Card className="p-8">
        <SectionLabel className="mb-6">Transcript</SectionLabel>
        {transcript.length === 0 ? (
          <p className="text-ink-faint text-sm text-center py-4">No transcript available.</p>
        ) : (
          <div className="space-y-3">
            {transcript.map((entry: any) => {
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
                      {isAi ? "AI Interviewer" : "Candidate"}
                    </span>
                    <div
                      className={`mt-0.5 rounded-2xl px-3.5 py-2 text-sm leading-relaxed ${
                        isAi ? "bg-cream text-ink rounded-tl-sm" : "bg-primary-light text-ink rounded-tr-sm"
                      }`}
                    >
                      {entry.content}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
