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
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-12">
      <h1 className="text-3xl font-bold mb-2">Dashboard</h1>
      <p className="text-gray-500 mb-8">Welcome back, {user?.fullName || "User"}</p>

      {/* Stats */}
      <div className="grid md:grid-cols-4 gap-4 mb-10">
        {[
          { icon: <Users className="w-5 h-5 text-blue-600" />, label: "Total Interviews", value: sessions.length, bg: "bg-blue-50" },
          { icon: <BarChart3 className="w-5 h-5 text-green-600" />, label: "Completed", value: completed.length, bg: "bg-green-50" },
          { icon: <Clock className="w-5 h-5 text-yellow-600" />, label: "In Progress", value: inProgress.length, bg: "bg-yellow-50" },
          { icon: <Briefcase className="w-5 h-5 text-purple-600" />, label: "This Month", value: sessions.filter((s) => new Date(s.createdAt) > new Date(Date.now() - 30 * 86400000)).length, bg: "bg-purple-50" },
        ].map((stat, i) => (
          <div key={i} className="bg-white border border-gray-200 rounded-xl p-5">
            <div className={`w-10 h-10 ${stat.bg} rounded-lg flex items-center justify-center mb-3`}>
              {stat.icon}
            </div>
            <p className="text-2xl font-bold">{stat.value}</p>
            <p className="text-sm text-gray-500">{stat.label}</p>
          </div>
        ))}
      </div>

      {/* Recent sessions */}
      <div className="bg-white border border-gray-200 rounded-xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <h2 className="font-semibold">Recent Interviews</h2>
          <Link href="/practice" className="text-sm text-primary hover:underline">
            Start New
          </Link>
        </div>
        {sessions.length === 0 ? (
          <div className="text-center py-12 text-gray-400">
            <p>No interviews yet.</p>
            <Link href="/practice" className="text-primary hover:underline text-sm mt-2 inline-block">
              Start your first interview
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-gray-100">
            {sessions.slice(0, 10).map((session) => (
              <div key={session.id} className="flex items-center justify-between px-6 py-4 hover:bg-gray-50">
                <div>
                  <p className="font-medium text-sm">{session.livekitRoomName}</p>
                  <p className="text-xs text-gray-400">
                    {new Date(session.createdAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <span
                    className={`text-xs font-medium px-2.5 py-1 rounded-full ${
                      session.status === "completed"
                        ? "bg-green-100 text-green-700"
                        : session.status === "in_progress"
                          ? "bg-blue-100 text-blue-700"
                          : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {session.status}
                  </span>
                  {session.status === "completed" && (
                    <Link
                      href={`/results/${session.id}`}
                      className="text-xs text-primary hover:underline"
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
                      className="text-gray-400 hover:text-red-500 transition"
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
