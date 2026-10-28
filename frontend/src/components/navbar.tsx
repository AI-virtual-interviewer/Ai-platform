"use client";

import Link from "next/link";
import { useAuth, isEmployer } from "@/components/auth-provider";
import { Mic, LogOut, LayoutDashboard, BookOpen, Briefcase, FileText, Users } from "lucide-react";

const linkClass =
  "flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-primary transition";

export default function Navbar() {
  const { user, status, logout } = useAuth();
  const authed = status === "authenticated";
  const employer = isEmployer(user?.role);

  return (
    <nav className="border-b border-line bg-cream/90 backdrop-blur-sm sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16 items-center">
          <Link href="/" className="flex items-center gap-2">
            <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
              <Mic className="w-5 h-5 text-white" />
            </div>
            <span className="font-heading text-xl font-bold text-ink">
              Interview<span className="font-brand italic font-medium text-primary">AI</span>
            </span>
          </Link>

          <div className="flex items-center gap-6">
            {authed ? (
              <>
                {employer ? (
                  <>
                    <Link href="/dashboard" className={linkClass}>
                      <LayoutDashboard className="w-4 h-4" />
                      Dashboard
                    </Link>
                    <Link href="/dashboard/jobs" className={linkClass}>
                      <Briefcase className="w-4 h-4" />
                      Jobs
                    </Link>
                    <Link href="/dashboard/templates" className={linkClass}>
                      <FileText className="w-4 h-4" />
                      Templates
                    </Link>
                    <Link href="/dashboard/team" className={linkClass}>
                      <Users className="w-4 h-4" />
                      Team
                    </Link>
                  </>
                ) : (
                  <>
                    <Link href="/practice" className={linkClass}>
                      <BookOpen className="w-4 h-4" />
                      Practice
                    </Link>
                    <Link href="/dashboard" className={linkClass}>
                      <LayoutDashboard className="w-4 h-4" />
                      Dashboard
                    </Link>
                  </>
                )}
                <div className="flex items-center gap-3 pl-4 border-l border-line">
                  <span className="text-sm text-ink-muted">{user?.fullName || user?.email}</span>
                  <button
                    onClick={() => logout()}
                    className="text-ink-faint hover:text-danger transition"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </>
            ) : status === "unauthenticated" ? (
              <>
                <Link href="/login" className="text-sm font-medium text-ink-secondary hover:text-primary transition">
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="text-sm bg-primary text-white font-semibold px-4 py-2 rounded-lg shadow-btn hover:bg-primary-dark transition"
                >
                  Get Started
                </Link>
              </>
            ) : null /* loading: render neither to avoid a logged-out flash */}
          </div>
        </div>
      </div>
    </nav>
  );
}
