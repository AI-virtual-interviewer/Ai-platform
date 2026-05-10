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
  strong_yes: { bg: "bg-green-100", text: "text-green-700", label: "Strong Yes" },
  yes: { bg: "bg-emerald-100", text: "text-emerald-700", label: "Yes" },
  maybe: { bg: "bg-yellow-100", text: "text-yellow-700", label: "Maybe" },
  no: { bg: "bg-orange-100", text: "text-orange-700", label: "No" },
  strong_no: { bg: "bg-red-100", text: "text-red-700", label: "Strong No" },
};

function ScoreBar({ label, score }: { label: string; score: number }) {
  const color =
    score >= 70 ? "bg-green-500" : score >= 50 ? "bg-yellow-500" : "bg-red-500";

  return (
    <div>
      <div className="flex justify-between text-sm mb-1">
        <span className="text-gray-600">{label}</span>
        <span className="font-semibold">{score}/100</span>
      </div>
      <div className="w-full bg-gray-200 rounded-full h-2.5">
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
    score >= 70 ? "#059669" : score >= 50 ? "#d97706" : "#dc2626";

  return (
    <div className="relative w-36 h-36">
      <svg className="w-full h-full -rotate-90" viewBox="0 0 120 120">
        <circle cx="60" cy="60" r={radius} fill="none" stroke="#e5e7eb" strokeWidth="8" />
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
        <span className="text-3xl font-bold">{score}</span>
        <span className="text-xs text-gray-500">Overall</span>
      </div>
    </div>
  );
}

function ScoreContext({ score }: { score: number }) {
  if (score >= 85) return <span className="text-xs text-green-600 font-medium">Excellent</span>;
  if (score >= 70) return <span className="text-xs text-emerald-600 font-medium">Good — above average</span>;
  if (score >= 50) return <span className="text-xs text-yellow-600 font-medium">Average — room to improve</span>;
  if (score >= 30) return <span className="text-xs text-orange-600 font-medium">Below average</span>;
  return <span className="text-xs text-red-600 font-medium">Needs significant improvement</span>;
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
        <span className="text-sm text-gray-500">Recommendation:</span>
        <span className={clsx("px-3 py-1 rounded-full text-sm font-semibold", rec.bg, rec.text)}>
          {rec.label}
        </span>
      </div>

      {/* Strengths */}
      {strengths && strengths.length > 0 && (
        <div className="bg-green-50 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <CheckCircle2 className="w-4 h-4 text-green-600" />
            <h4 className="text-sm font-semibold text-green-900">Key Strengths</h4>
          </div>
          <ul className="space-y-1">
            {strengths.map((s, i) => (
              <li key={i} className="text-sm text-green-800 flex items-start gap-2">
                <span className="text-green-500 mt-0.5">+</span> {s}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Improvement Tips */}
      {improvementTips && improvementTips.length > 0 && (
        <div className="bg-amber-50 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <TrendingUp className="w-4 h-4 text-amber-600" />
            <h4 className="text-sm font-semibold text-amber-900">How to Improve</h4>
          </div>
          <ul className="space-y-1">
            {improvementTips.map((tip, i) => (
              <li key={i} className="text-sm text-amber-800 flex items-start gap-2">
                <Zap className="w-3.5 h-3.5 text-amber-500 mt-0.5 flex-shrink-0" /> {tip}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Summary */}
      {evaluation.summary && (
        <div className="bg-gray-50 rounded-xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <MessageSquare className="w-4 h-4 text-gray-600" />
            <h4 className="text-sm font-semibold">AI Summary</h4>
          </div>
          <p className="text-sm text-gray-600 leading-relaxed">{evaluation.summary}</p>
        </div>
      )}

      {/* Per-Question Feedback */}
      {perQuestion.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold mb-3">Question-by-Question Breakdown</h4>
          <div className="space-y-3">
            {perQuestion.map((pq, i) => (
              <div key={i} className="border border-gray-200 rounded-xl p-4">
                <div className="flex items-start justify-between gap-4 mb-2">
                  <p className="text-sm font-medium text-gray-900 flex-1">
                    Q{i + 1}: {pq.question}
                  </p>
                  <span
                    className={clsx(
                      "text-xs font-bold px-2 py-0.5 rounded-full flex-shrink-0",
                      pq.score >= 70
                        ? "bg-green-100 text-green-700"
                        : pq.score >= 50
                          ? "bg-yellow-100 text-yellow-700"
                          : "bg-red-100 text-red-700"
                    )}
                  >
                    {pq.score}/100
                  </span>
                </div>
                <p className="text-xs text-gray-500 leading-relaxed">{pq.feedback}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
