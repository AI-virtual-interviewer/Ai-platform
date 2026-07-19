"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { register } from "@/lib/api";
import { setToken, setUser } from "@/lib/auth";
import Button from "@/components/ui/button";
import Input from "@/components/ui/input";
import Label from "@/components/ui/label";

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
      <h2 className="font-heading text-xl font-semibold text-ink mb-1 text-center">
        Create your account
      </h2>
      <p className="text-sm text-ink-secondary text-center mb-8">
        Start practicing in minutes
      </p>
      {error && (
        <div className="bg-danger-light text-danger text-sm p-3 rounded-lg mb-4">{error}</div>
      )}
      <form onSubmit={handleSubmit} className="space-y-6">
        <div>
          <Label className="mb-2">Full Name</Label>
          <Input
            type="text"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
            placeholder="John Doe"
          />
        </div>
        <div>
          <Label className="mb-2">Email</Label>
          <Input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder="you@example.com"
          />
        </div>
        <div>
          <Label className="mb-2">Password</Label>
          <Input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
            placeholder="Minimum 8 characters"
          />
        </div>
        <div className="bg-surface-alt border border-line rounded-lg p-3 text-xs text-ink-secondary space-y-1">
          <p className="font-bold uppercase tracking-label text-primary">
            By creating an account, you agree to:
          </p>
          <ul className="list-disc ml-4 space-y-0.5">
            <li>Your voice will be recorded and transcribed during interviews using third-party AI services (Deepgram for speech-to-text)</li>
            <li>Interview transcripts will be processed by AI models (Google Gemini / Groq) for evaluation</li>
            <li>Your interview data (transcripts, scores, recordings) will be stored securely and can be deleted upon request</li>
            <li>You can delete your account and all associated data at any time from your profile</li>
          </ul>
        </div>
        <Button type="submit" disabled={loading} className="w-full py-3.5">
          {loading ? "Creating account..." : "Create Account"}
        </Button>
      </form>
      <p className="text-sm text-ink-secondary text-center mt-8 pt-6 border-t border-line-soft">
        Already have an account?{" "}
        <Link href="/login" className="text-primary font-bold hover:underline">
          Sign in
        </Link>
      </p>
    </div>
  );
}
