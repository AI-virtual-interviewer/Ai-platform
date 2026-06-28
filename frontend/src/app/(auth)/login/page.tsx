"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { login } from "@/lib/api";
import { setToken, setUser } from "@/lib/auth";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await login(email, password);
      setToken(data.accessToken);
      setUser(data.user);
      router.push(data.user.role === "candidate" ? "/practice" : "/dashboard");
    } catch (err: any) {
      setError(err.message || "Login failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h2 className="font-editorial text-xl font-semibold mb-6">Sign in to your account</h2>
      {error && (
        <div className="bg-red-50 text-[#ba1a1a] text-sm p-3 border-editorial border-[#ba1a1a] mb-4 rounded-xl">{error}</div>
      )}
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label className="label-uppercase block mb-2 text-on-surface-variant">Email</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="w-full px-4 py-3 border-b-[1.5px] border-charcoal bg-transparent focus:bg-lavender-pale outline-none transition text-charcoal"
            placeholder="you@example.com"
          />
        </div>
        <div>
          <label className="label-uppercase block mb-2 text-on-surface-variant">Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="w-full px-4 py-3 border-b-[1.5px] border-charcoal bg-transparent focus:bg-lavender-pale outline-none transition text-charcoal"
            placeholder="Enter your password"
          />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full btn-primary py-3 disabled:opacity-50"
        >
          {loading ? "Signing in..." : "Sign In"}
        </button>
      </form>
      <p className="text-sm text-on-surface-variant text-center mt-6">
        Don&apos;t have an account?{" "}
        <Link href="/register" className="text-lavender font-semibold hover:underline">
          Sign up
        </Link>
      </p>
    </div>
  );
}
