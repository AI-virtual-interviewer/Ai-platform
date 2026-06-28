"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { register } from "@/lib/api";
import { setToken, setUser } from "@/lib/auth";

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await register(email, password, fullName);
      setToken(data.accessToken);
      setUser(data.user);
      router.push("/practice");
    } catch (err: any) {
      setError(err.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <h2 className="font-editorial text-xl font-semibold mb-6">Create your account</h2>
      {error && (
        <div className="bg-red-50 text-[#ba1a1a] text-sm p-3 border-editorial border-[#ba1a1a] mb-4 rounded-xl">{error}</div>
      )}
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label className="label-uppercase block mb-2 text-on-surface-variant">Full Name</label>
          <input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
            className="w-full px-4 py-3 border-b-[1.5px] border-charcoal bg-transparent focus:bg-lavender-pale outline-none transition text-charcoal"
            placeholder="John Doe"
          />
        </div>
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
            minLength={8}
            className="w-full px-4 py-3 border-b-[1.5px] border-charcoal bg-transparent focus:bg-lavender-pale outline-none transition text-charcoal"
            placeholder="Minimum 8 characters"
          />
        </div>
        <div className="border-editorial bg-lavender-pale p-4 text-xs text-on-surface-variant space-y-1 rounded-xl">
          <p className="label-uppercase text-charcoal mb-2">By creating an account, you agree to:</p>
          <ul className="list-disc ml-4 space-y-0.5">
            <li>Your voice will be recorded and transcribed during interviews using third-party AI services (Deepgram for speech-to-text)</li>
            <li>Interview transcripts will be processed by AI models (Google Gemini / Groq) for evaluation</li>
            <li>Your interview data (transcripts, scores, recordings) will be stored securely and can be deleted upon request</li>
            <li>You can delete your account and all associated data at any time from your profile</li>
          </ul>
        </div>
        <button
          type="submit"
          disabled={loading}
          className="w-full btn-primary py-3 disabled:opacity-50"
        >
          {loading ? "Creating account..." : "Create Account"}
        </button>
      </form>
      <p className="text-sm text-on-surface-variant text-center mt-6">
        Already have an account?{" "}
        <Link href="/login" className="text-lavender font-semibold hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
