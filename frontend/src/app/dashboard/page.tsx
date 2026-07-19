"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSessions, deleteSession } from "@/lib/api";
import { isAuthenticated, getUser } from "@/lib/auth";
import { Users, BarChart3, Briefcase, Clock, Loader2, Trash2 } from "lucide-react";
import Link from "next/link";
import Card from "@/components/ui/card";
import Badge from "@/components/ui/badge";
import SectionLabel from "@/components/ui/section-label";

export default function DashboardPage() {
  const router = useRouter();
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const user = getUser();

  useEffect(() => {
    if (!isAuthenticated()) {
      router.push("/login");
      return;
    }
    getSessions()
      .then((d) => setSessions(d.sessions))
      .finally(() => setLoading(false));
  }, [router]);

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
            <p className="font-heading text-2xl font-semibold text-primary">{stat.value}</p>
            <p className="text-[11px] font-bold uppercase tracking-label text-ink-muted mt-1">
              {stat.label}
            </p>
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
