"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getUser, isAuthenticated, logout } from "@/lib/auth";
import { LogOut, LayoutDashboard, BookOpen } from "lucide-react";

export default function Navbar() {
  const [authed, setAuthed] = useState(false);
  const [user, setUser] = useState<any>(null);

  useEffect(() => {
    setAuthed(isAuthenticated());
    setUser(getUser());
  }, []);

  return (
    <nav className="border-b-editorial bg-cream sticky top-0 z-50">
      <div className="max-w-editorial mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-16 items-center">
          <Link href="/" className="flex items-center gap-2">
            <span className="font-editorial text-xl font-bold text-charcoal italic">InterviewAI</span>
          </Link>

          <div className="flex items-center gap-0">
            {authed ? (
              <>
                <Link
                  href="/practice"
                  className="flex items-center gap-1.5 label-uppercase px-4 py-2 text-charcoal hover:text-lavender transition border-r-editorial"
                >
                  <BookOpen className="w-4 h-4" />
                  Practice
                </Link>
                <Link
                  href="/dashboard"
                  className="flex items-center gap-1.5 label-uppercase px-4 py-2 text-charcoal hover:text-lavender transition border-r-editorial"
                >
                  <LayoutDashboard className="w-4 h-4" />
                  Dashboard
                </Link>
                <div className="flex items-center gap-3 pl-4">
                  <span className="text-sm text-on-surface-variant">{user?.fullName || user?.email}</span>
                  <button
                    onClick={logout}
                    className="text-outline hover:text-[#ba1a1a] transition"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="label-uppercase px-4 py-2 text-charcoal hover:text-lavender transition border-r-editorial"
                >
                  Sign In
                </Link>
                <Link
                  href="/register"
                  className="label-uppercase px-4 py-2 bg-lavender-light text-charcoal border-editorial ml-4 hover:-translate-y-0.5 hover:shadow-[3px_3px_0px_0px_#1a1a1a] transition-all duration-200 rounded-full"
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
