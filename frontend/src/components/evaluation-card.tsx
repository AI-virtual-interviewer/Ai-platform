"use client";

import clsx from "clsx";
import { CheckCircle2, TrendingUp, MessageSquare, Zap } from "lucide-react";

interface PerQuestionFeedback {
  question: string;
  score: number;
  feedback: string;
}

interface EvaluationCardProps {
  evaluation: {
    overallScore: number;
    technicalScore: number;
    communicationScore: number;
    confidenceScore: number;
    problemSolvingScore: number;
    summary: string;
    recommendation: string;
    scoresDetail?: PerQuestionFeedback[] | Record<string, unknown>;
  };
}

const recColors: Record<string, { bg: string; text: string; label: string }> = {
  strong_yes: { bg: "bg-success-light", text: "text-success", label: "Strong Yes" },
  yes: { bg: "bg-success-light", text: "text-success", label: "Yes" },
  maybe: { bg: "bg-warning-light", text: "text-warning", label: "Maybe" },
  no: { bg: "bg-danger-light", text: "text-danger", label: "No" },
  strong_no: { bg: "bg-danger-light", text: "text-danger", label: "Strong No" },
};

function ScoreBar({ label, score }: { label: string; score: number }) {
  const color =
    score >= 70 ? "bg-success" : score >= 50 ? "bg-warning" : "bg-danger";

  return (
    <div>
      <div className="flex justify-between text-sm mb-1">
        <span className="text-ink-secondary">{label}</span>
        <span className="font-heading font-semibold text-ink">{score}/100</span>
      </div>
      <div className="w-full bg-surface-sunken rounded-full h-2.5">
        <div
          className={`h-2.5 rounded-full ${color} transition-all duration-500`}
          style={{ width: `${score}%` }}
        />
      </div>
    </div>
  );
}

function CircularScore({ score }: { score: number }) {
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (score / 100) * circumference;
  const color =
    score >= 70 ? "#4a7c59" : score >= 50 ? "#b45309" : "#ba1a1a";

  return (
    <div className="relative w-36 h-36">
      <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
        <circle cx="60" cy="60" r={radius} fill="none" stroke="#e0ddd5" strokeWidth="8" />
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-1000"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-heading text-3xl font-bold text-ink">{score}</span>
        <span className="text-[10px] font-bold uppercase tracking-label text-ink-muted">Overall</span>
      </div>
    </div>
  );
}

function ScoreContext({ score }: { score: number }) {
  if (score >= 85) return <span className="text-xs text-success font-medium">Excellent</span>;
  if (score >= 70) return <span className="text-xs text-success font-medium">Good — above average</span>;
  if (score >= 50) return <span className="text-xs text-warning font-medium">Average — room to improve</span>;
  if (score >= 30) return <span className="text-xs text-warning font-medium">Below average</span>;
  return <span className="text-xs text-danger font-medium">Needs significant improvement</span>;
}

export default function EvaluationCard({ evaluation }: EvaluationCardProps) {
  const rec = recColors[evaluation.recommendation] || recColors.maybe;

  // Extract per-question feedback, strengths, and tips from scoresDetail
  const detail = evaluation.scoresDetail;
  const perQuestion: PerQuestionFeedback[] = Array.isArray(detail)
    ? (detail as PerQuestionFeedback[])
    : Array.isArray((detail as any)?.perQuestionFeedback)
      ? (detail as any).perQuestionFeedback
      : [];
  const strengths = !Array.isArray(detail) ? (detail as any)?.strengths as string[] | undefined : undefined;
  const improvementTips = !Array.isArray(detail) ? (detail as any)?.improvementTips as string[] | undefined : undefined;

  return (
    <div className="space-y-6">
      {/* Top row */}
      <div className="flex items-center gap-8">
        <div className="text-center">
          <CircularScore score={evaluation.overallScore} />
          <div className="mt-2">
            <ScoreContext score={evaluation.overallScore} />
          </div>
        </div>
        <div className="flex-1 space-y-3">
          <ScoreBar label="Technical" score={evaluation.technicalScore} />
          <ScoreBar label="Communication" score={evaluation.communicationScore} />
          <ScoreBar label="Confidence" score={evaluation.confidenceScore} />
          <ScoreBar label="Problem Solving" score={evaluation.problemSolvingScore} />
        </div>
      </div>

      {/* Recommendation */}
      <div className="flex items-center gap-3">
        <span className="text-[11px] font-bold uppercase tracking-label text-ink-muted">Recommendation</span>
        <span className={clsx("px-3 py-1 rounded text-xs font-bold uppercase tracking-label", rec.bg, rec.text)}>
          {rec.label}
        </span>
      </div>

      {/* Strengths */}
      {strengths && strengths.length > 0 && (
        <div className="bg-success-light rounded-card p-4">
          <div className="flex items-center gap-2 mb-2">
            <CheckCircle2 className="w-4 h-4 text-success" />
            <h4 className="text-xs font-bold uppercase tracking-label text-success">Key Strengths</h4>
          </div>
          <ul className="space-y-1">
            {strengths.map((s, i) => (
              <li key={i} className="text-sm text-ink flex items-start gap-2">
                <span className="text-success mt-0.5">+</span> {s}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Improvement Tips */}
      {improvementTips && improvementTips.length > 0 && (
        <div className="bg-warning-light rounded-card p-4">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp className="w-4 h-4 text-warning" />
            <h4 className="text-xs font-bold uppercase tracking-label text-warning">How to Improve</h4>
          </div>
          <ul className="space-y-1">
            {improvementTips.map((tip, i) => (
              <li key={i} className="text-sm text-ink flex items-start gap-2">
                <Zap className="w-3.5 h-3.5 text-warning mt-0.5 flex-shrink-0" /> {tip}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Summary */}
      {evaluation.summary && (
        <div className="bg-cream rounded-card p-4">
          <div className="flex items-center gap-2 mb-2">
            <MessageSquare className="w-4 h-4 text-primary" />
            <h4 className="text-xs font-bold uppercase tracking-label text-primary">AI Summary</h4>
          </div>
          <p className="text-sm text-ink-secondary leading-relaxed">{evaluation.summary}</p>
        </div>
      )}

      {/* Per-Question Feedback */}
      {perQuestion.length > 0 && (
        <div>
          <h4 className="text-xs font-bold uppercase tracking-label text-ink-muted mb-3">
            Question-by-Question Breakdown
          </h4>
          <div className="space-y-3">
            {perQuestion.map((pq, i) => (
              <div key={i} className="border border-line rounded-card p-4 bg-white">
                <div className="flex items-start justify-between gap-4 mb-2">
                  <p className="text-sm font-medium text-ink flex-1">
                    Q{i + 1}: {pq.question}
                  </p>
                  <span
                    className={clsx(
                      "text-xs font-bold px-2 py-0.5 rounded flex-shrink-0",
                      pq.score >= 70
                        ? "bg-success-light text-success"
                        : pq.score >= 50
                          ? "bg-warning-light text-warning"
                          : "bg-danger-light text-danger"
                    )}
                  >
                    {pq.score}/100
                  </span>
                </div>
                <p className="text-xs text-ink-muted leading-relaxed">{pq.feedback}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
