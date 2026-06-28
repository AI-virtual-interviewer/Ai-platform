"use client";

import clsx from "clsx";
import { CheckCircle2, AlertTriangle, TrendingUp, MessageSquare, Zap } from "lucide-react";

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
  strong_yes: { bg: "bg-lavender-light", text: "text-lavender-dark", label: "Strong Yes" },
  yes: { bg: "bg-lavender-pale", text: "text-lavender", label: "Yes" },
  maybe: { bg: "bg-yellow-50", text: "text-yellow-700", label: "Maybe" },
  no: { bg: "bg-orange-50", text: "text-orange-700", label: "No" },
  strong_no: { bg: "bg-red-50", text: "text-[#ba1a1a]", label: "Strong No" },
};

function ScoreBar({ label, score }: { label: string; score: number }) {
  const color =
    score >= 70 ? "bg-lavender" : score >= 50 ? "bg-outline" : "bg-[#ba1a1a]";

  return (
    <div>
      <div className="flex justify-between text-sm mb-1">
        <span className="text-on-surface-variant">{label}</span>
        <span className="font-semibold font-editorial">{score}/100</span>
      </div>
      <div className="w-full bg-surface-container h-2 rounded-full">
        <div
          className={`h-2 ${color} transition-all duration-500 rounded-full`}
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
    score >= 70 ? "#645979" : score >= 50 ? "#7a757e" : "#ba1a1a";

  return (
    <div className="relative w-36 h-36">
      <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
        <circle cx="60" cy="60" r={radius} fill="none" stroke="#efeded" strokeWidth="8" />
        <circle
          cx="60"
          cy="60"
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeLinecap="square"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-1000"
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-bold font-editorial">{score}</span>
        <span className="label-uppercase text-[10px] text-outline">Overall</span>
      </div>
    </div>
  );
}

function ScoreContext({ score }: { score: number }) {
  if (score >= 85) return <span className="label-uppercase text-[11px] text-lavender">Excellent</span>;
  if (score >= 70) return <span className="label-uppercase text-[11px] text-lavender">Good — above average</span>;
  if (score >= 50) return <span className="label-uppercase text-[11px] text-outline">Average — room to improve</span>;
  if (score >= 30) return <span className="label-uppercase text-[11px] text-orange-700">Below average</span>;
  return <span className="label-uppercase text-[11px] text-[#ba1a1a]">Needs significant improvement</span>;
}

export default function EvaluationCard({ evaluation }: EvaluationCardProps) {
  const rec = recColors[evaluation.recommendation] || recColors.maybe;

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
      <div className="flex items-center gap-3 border-t-editorial pt-4">
        <span className="label-uppercase text-[12px] text-outline">Recommendation:</span>
        <span className={clsx("label-uppercase text-[12px] px-3 py-1 rounded-full", rec.bg, rec.text)}>
          {rec.label}
        </span>
      </div>

      {/* Strengths */}
      {strengths && strengths.length > 0 && (
        <div className="border-editorial bg-lavender-pale p-6 rounded-xl">
          <div className="flex items-center gap-2 mb-3">
            <CheckCircle2 className="w-4 h-4 text-lavender" />
            <h4 className="label-uppercase text-lavender-dark">Key Strengths</h4>
          </div>
          <ul className="space-y-1">
            {strengths.map((s, i) => (
              <li key={i} className="text-sm text-charcoal flex items-start gap-2">
                <span className="text-lavender mt-0.5">+</span> {s}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Improvement Tips */}
      {improvementTips && improvementTips.length > 0 && (
        <div className="border-editorial bg-yellow-50 p-6 rounded-xl">
          <div className="flex items-center gap-2 mb-3">
            <TrendingUp className="w-4 h-4 text-yellow-700" />
            <h4 className="label-uppercase text-yellow-700">How to Improve</h4>
          </div>
          <ul className="space-y-1">
            {improvementTips.map((tip, i) => (
              <li key={i} className="text-sm text-charcoal flex items-start gap-2">
                <Zap className="w-3.5 h-3.5 text-yellow-600 mt-0.5 flex-shrink-0" /> {tip}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Summary */}
      {evaluation.summary && (
        <div className="border-editorial bg-surface-container p-6 rounded-xl">
          <div className="flex items-center gap-2 mb-3">
            <MessageSquare className="w-4 h-4 text-charcoal" />
            <h4 className="label-uppercase text-charcoal">AI Summary</h4>
          </div>
          <p className="text-sm text-on-surface-variant leading-relaxed">{evaluation.summary}</p>
        </div>
      )}

      {/* Per-Question Feedback */}
      {perQuestion.length > 0 && (
        <div>
          <h4 className="label-uppercase text-charcoal mb-3">Question-by-Question Breakdown</h4>
          <div className="space-y-0">
            {perQuestion.map((pq, i) => (
              <div key={i} className={`border-editorial p-6 rounded-2xl ${i < perQuestion.length - 1 ? "border-b-0" : ""}`}>
                <div className="flex items-start justify-between gap-4 mb-2">
                  <p className="text-sm font-medium text-charcoal flex-1 font-editorial">
                    Q{i + 1}: {pq.question}
                  </p>
                  <span
                    className={clsx(
                      "label-uppercase text-[11px] px-2 py-0.5 flex-shrink-0 rounded-full",
                      pq.score >= 70
                        ? "bg-lavender-pale text-lavender-dark"
                        : pq.score >= 50
                          ? "bg-yellow-50 text-yellow-700"
                          : "bg-red-50 text-[#ba1a1a]"
                    )}
                  >
                    {pq.score}/100
                  </span>
                </div>
                <p className="text-xs text-on-surface-variant leading-relaxed">{pq.feedback}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
