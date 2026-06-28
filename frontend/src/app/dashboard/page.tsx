"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { getSessions, deleteSession } from "@/lib/api";
import { isAuthenticated, getUser } from "@/lib/auth";
import { Users, BarChart3, Briefcase, Clock, Loader2, Trash2 } from "lucide-react";
import Link from "next/link";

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
        <Loader2 className="w-8 h-8 animate-spin text-lavender" />
      </div>
    );
  }

  return (
    <div className="max-w-editorial mx-auto px-4 sm:px-16 py-16">
      <p className="label-uppercase text-lavender mb-2">Overview</p>
      <h1 className="font-editorial text-3xl font-bold mb-2">Dashboard</h1>
      <p className="text-on-surface-variant mb-8">Welcome back, {user?.fullName || "User"}</p>

      {/* Stats */}
      <div className="grid md:grid-cols-4 gap-0 mb-10">
        {[
          { icon: <Users className="w-5 h-5" />, label: "Total Interviews", value: sessions.length },
          { icon: <BarChart3 className="w-5 h-5" />, label: "Completed", value: completed.length },
          { icon: <Clock className="w-5 h-5" />, label: "In Progress", value: inProgress.length },
          { icon: <Briefcase className="w-5 h-5" />, label: "This Month", value: sessions.filter((s) => new Date(s.createdAt) > new Date(Date.now() - 30 * 86400000)).length },
        ].map((stat, i) => (
          <div key={i} className={`border-editorial p-6 bg-cream rounded-2xl ${i < 3 ? "border-r-0" : ""}`}>
            <div className="w-10 h-10 border-editorial bg-lavender-light text-lavender flex items-center justify-center mb-3 rounded-xl">
              {stat.icon}
            </div>
            <p className="font-editorial text-2xl font-bold">{stat.value}</p>
            <p className="label-uppercase text-outline text-[11px] mt-1">{stat.label}</p>
          </div>
        ))}
      </div>

      {/* Recent sessions */}
      <div className="border-editorial bg-white rounded-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b-editorial">
          <h2 className="font-editorial font-semibold">Recent Interviews</h2>
          <Link href="/practice" className="label-uppercase text-lavender hover:underline text-[12px]">
            Start New
          </Link>
        </div>
        {sessions.length === 0 ? (
          <div className="text-center py-12 text-outline">
            <p>No interviews yet.</p>
            <Link href="/practice" className="text-lavender hover:underline text-sm mt-2 inline-block">
              Start your first interview
            </Link>
          </div>
        ) : (
          <div>
            {sessions.slice(0, 10).map((session, i) => (
              <div
                key={session.id}
                className={`flex items-center justify-between px-6 py-4 hover:bg-lavender-pale transition ${
                  i < Math.min(sessions.length, 10) - 1 ? "border-b border-outline-variant" : ""
                }`}
              >
                <div>
                  <p className="font-medium text-sm text-charcoal">{session.livekitRoomName}</p>
                  <p className="text-xs text-outline">
                    {new Date(session.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <span
                    className={`label-uppercase text-[11px] px-2.5 py-1 rounded-full ${
                      session.status === "completed"
                        ? "bg-lavender-pale text-lavender-dark"
                        : session.status === "in_progress"
                          ? "bg-yellow-50 text-yellow-700"
                          : "bg-surface-container text-outline"
                    }`}
                  >
                    {session.status}
                  </span>
                  {session.status === "completed" && (
                    <Link
                      href={`/results/${session.id}`}
                      className="label-uppercase text-[11px] text-lavender hover:underline"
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
                      className="text-outline hover:text-[#ba1a1a] transition"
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
      </div>
    </div>
  );
}
