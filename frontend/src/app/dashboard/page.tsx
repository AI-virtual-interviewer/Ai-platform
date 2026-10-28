"use client";

import { useEffect, useState } from "react";
import { getSessions, deleteSession, getJobs, getJobCandidates } from "@/lib/api";
import { useAuth, isEmployer } from "@/components/auth-provider";
import { Users, BarChart3, Briefcase, Clock, Loader2, Trash2 } from "lucide-react";
import Link from "next/link";
import Card from "@/components/ui/card";
import Badge from "@/components/ui/badge";
import SectionLabel from "@/components/ui/section-label";
import Stat from "@/components/ui/stat";

export default function DashboardPage() {
  const { user, status } = useAuth();

  if (status === "loading") {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return isEmployer(user?.role) ? <EmployerDashboard /> : <CandidateDashboard />;
}

function EmployerDashboard() {
  const { user } = useAuth();
  const [jobs, setJobs] = useState<any[]>([]);
  const [pipeline, setPipeline] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const { jobs } = await getJobs();
        setJobs(jobs);
        const perJob = await Promise.all(
          jobs.slice(0, 10).map((job: any) =>
            getJobCandidates(job.id)
              .then((d) => d.candidates.map((c: any) => ({ ...c, jobTitle: job.title })))
              .catch(() => [])
          )
        );
        setPipeline(perJob.flat());
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  const completed = pipeline.filter((c) => c.session.status === "completed");
  const scores = completed
    .map((c) => c.evaluation?.overallScore)
    .filter((s): s is number => typeof s === "number");
  const avgScore = scores.length
    ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
    : null;
  const recent = [...completed]
    .sort((a, b) => new Date(b.session.endedAt || b.session.createdAt).getTime() - new Date(a.session.endedAt || a.session.createdAt).getTime())
    .slice(0, 8);

  return (
    <div className="max-w-6xl mx-auto px-4 py-12">
      <h1 className="font-heading text-4xl font-semibold tracking-tight text-primary mb-2">
        Hiring Overview
      </h1>
      <p className="text-ink-secondary mb-8">
        Welcome back, {user?.fullName || "there"}. Here is the current state of your workspace.
      </p>

      <div className="grid md:grid-cols-4 gap-4 mb-2">
        {[
          { label: "Active Jobs", value: jobs.filter((j) => j.isActive).length },
          { label: "Candidates", value: pipeline.length },
          { label: "Completed", value: completed.length },
          { label: "Avg Score", value: avgScore ?? "—" },
        ].map((stat, i) => (
          <Card key={i} className="p-5">
            <Stat label={stat.label} value={stat.value} />
          </Card>
        ))}
      </div>
      {/* Candidate stats are aggregated per-job; cap the fan-out of requests */}
      <p className="text-xs text-ink-faint mb-10">
        {jobs.length > 10 ? "Candidate stats are based on your 10 most recent jobs." : " "}
      </p>

      <Card padded={false}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-line">
          <SectionLabel>Recent screenings</SectionLabel>
          <Link
            href="/dashboard/jobs"
            className="text-xs font-bold uppercase tracking-label text-primary hover:underline"
          >
            All jobs
          </Link>
        </div>
        {recent.length === 0 ? (
          <div className="text-center py-12 text-ink-faint">
            <p className="text-sm">No completed interviews yet.</p>
            <Link href="/dashboard/jobs" className="text-primary font-semibold hover:underline text-sm mt-2 inline-block">
              Create a job and invite candidates
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-line-soft">
            {recent.map(({ session, candidate, evaluation, jobTitle }) => (
              <div key={session.id} className="flex items-center justify-between px-6 py-4 hover:bg-cream/60">
                <div>
                  <p className="font-medium text-sm text-ink">{candidate.fullName}</p>
                  <p className="text-xs text-ink-faint">{jobTitle}</p>
                </div>
                <div className="flex items-center gap-4">
                  {evaluation?.overallScore != null && (
                    <span className="font-heading text-lg font-semibold text-primary">
                      {evaluation.overallScore}
                    </span>
                  )}
                  {session.decision && <Badge tone="neutral">{session.decision}</Badge>}
                  <Link
                    href={`/dashboard/review/${session.id}`}
                    className="text-xs font-bold uppercase tracking-label text-primary hover:underline"
                  >
                    Review
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function CandidateDashboard() {
  const { user } = useAuth();
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getSessions()
      .then((d) => setSessions(d.sessions))
      .finally(() => setLoading(false));
  }, []);

  const completed = sessions.filter((s) => s.status === "completed");
  const inProgress = sessions.filter((s) => s.status === "in_progress");

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-12">
      <h1 className="font-heading text-4xl font-semibold tracking-tight text-primary mb-2">
        Dashboard
      </h1>
      <p className="text-ink-secondary mb-8">Welcome back, {user?.fullName || "User"}</p>

      {/* Stats */}
      <div className="grid md:grid-cols-4 gap-4 mb-10">
        {[
          { icon: <Users className="w-5 h-5 text-primary" />, label: "Total Interviews", value: sessions.length },
          { icon: <BarChart3 className="w-5 h-5 text-primary" />, label: "Completed", value: completed.length },
          { icon: <Clock className="w-5 h-5 text-primary" />, label: "In Progress", value: inProgress.length },
          { icon: <Briefcase className="w-5 h-5 text-primary" />, label: "This Month", value: sessions.filter((s) => new Date(s.createdAt) > new Date(Date.now() - 30 * 86400000)).length },
        ].map((stat, i) => (
          <Card key={i} className="p-5">
            <div className="w-10 h-10 bg-surface-alt rounded-lg flex items-center justify-center mb-3">
              {stat.icon}
            </div>
            <Stat label={stat.label} value={stat.value} />
          </Card>
        ))}
      </div>

      {/* Recent sessions */}
      <Card padded={false}>
        <div className="flex items-center justify-between px-6 py-4 border-b border-line">
          <SectionLabel>Recent Interviews</SectionLabel>
          <Link
            href="/practice"
            className="text-xs font-bold uppercase tracking-label text-primary hover:underline"
          >
            Start New
          </Link>
        </div>
        {sessions.length === 0 ? (
          <div className="text-center py-12 text-ink-faint">
            <p>No interviews yet.</p>
            <Link href="/practice" className="text-primary font-semibold hover:underline text-sm mt-2 inline-block">
              Start your first interview
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-line-soft">
            {sessions.slice(0, 10).map((session) => (
              <div key={session.id} className="flex items-center justify-between px-6 py-4 hover:bg-cream/60">
                <div>
                  <p className="font-medium text-sm text-ink">{session.livekitRoomName}</p>
                  <p className="text-xs text-ink-faint">
                    {new Date(session.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <Badge
                    tone={
                      session.status === "completed"
                        ? "success"
                        : session.status === "in_progress"
                          ? "brand"
                          : "neutral"
                    }
                  >
                    {session.status.replace("_", " ")}
                  </Badge>
                  {session.status === "completed" && (
                    <Link
                      href={`/results/${session.id}`}
                      className="text-xs font-semibold text-primary hover:underline"
                    >
                      View Results
                    </Link>
                  )}
                  {session.status !== "in_progress" && (
                    <button
                      onClick={async () => {
                        if (!confirm("Delete this interview? This cannot be undone.")) return;
                        try {
                          await deleteSession(session.id);
                          setSessions((prev) => prev.filter((s) => s.id !== session.id));
                        } catch {
                          alert("Failed to delete");
                        }
                      }}
                      className="text-ink-faint hover:text-danger transition"
                      title="Delete interview"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
