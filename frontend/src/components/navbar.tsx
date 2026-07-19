"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { getUser, isAuthenticated, logout } from "@/lib/auth";
import { Mic, LogOut, LayoutDashboard, BookOpen } from "lucide-react";

export default function Navbar() {
  const pathname = usePathname();
  const [authed, setAuthed] = useState(false);
  const [user, setUser] = useState<any>(null);

  // Re-check on every route change: the navbar never remounts during
  // client-side navigation, so a mount-only check goes stale after login.
  useEffect(() => {
    setAuthed(isAuthenticated());
    setUser(getUser());
  }, [pathname]);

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
                <Link
                  href="/practice"
                  className="flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-primary transition"
                >
                  <BookOpen className="w-4 h-4" />
                  Practice
                </Link>
                <Link
                  href="/dashboard"
                  className="flex items-center gap-1.5 text-sm font-medium text-ink-secondary hover:text-primary transition"
                >
                  <LayoutDashboard className="w-4 h-4" />
                  Dashboard
                </Link>
                <div className="flex items-center gap-3 pl-4 border-l border-line">
                  <span className="text-sm text-ink-muted">{user?.fullName || user?.email}</span>
                  <button
                    onClick={logout}
                    className="text-ink-faint hover:text-danger transition"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </>
            ) : (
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
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
