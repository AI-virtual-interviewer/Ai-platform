"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth, isEmployer } from "@/components/auth-provider";
import Button from "@/components/ui/button";
import Input from "@/components/ui/input";
import Label from "@/components/ui/label";
import clsx from "clsx";

type AccountType = "candidate" | "employer";

function RegisterForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { register } = useAuth();
  const inviteToken = searchParams.get("invite") || undefined;
  const [accountType, setAccountType] = useState<AccountType>("candidate");
  const [companyName, setCompanyName] = useState("");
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
      const user = await register(email, password, fullName, {
        accountType,
        companyName: accountType === "employer" ? companyName : undefined,
        inviteToken,
      });
      if (inviteToken) {
        router.push(`/invite/${inviteToken}`);
      } else {
        router.push(isEmployer(user.role) ? "/dashboard" : "/practice");
      }
    } catch (err: any) {
      setError(err.message || "Registration failed");
      setLoading(false);
    }
  }

  const toggleClass = (active: boolean) =>
    clsx(
      "flex-1 py-2.5 text-sm font-semibold rounded-md transition text-center",
      active ? "bg-primary text-white shadow-btn" : "text-ink-secondary hover:text-primary"
    );

  return (
    <div>
      <h2 className="font-heading text-xl font-semibold text-ink mb-1 text-center">
        Create your account
      </h2>
      <p className="text-sm text-ink-secondary text-center mb-8">
        {accountType === "employer"
          ? "Screen candidates with AI interviews"
          : "Start practicing in minutes"}
      </p>
      {error && (
        <div className="bg-danger-light text-danger text-sm p-3 rounded-lg mb-4">{error}</div>
      )}
      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Invited users' role and workspace come from the invitation server-side */}
        {!inviteToken && (
          <div className="flex gap-1 bg-surface-alt rounded-lg p-1">
            <button
              type="button"
              className={toggleClass(accountType === "candidate")}
              onClick={() => setAccountType("candidate")}
            >
              I&apos;m practicing
            </button>
            <button
              type="button"
              className={toggleClass(accountType === "employer")}
              onClick={() => setAccountType("employer")}
            >
              I&apos;m hiring
            </button>
          </div>
        )}
        {accountType === "employer" && !inviteToken && (
          <div>
            <Label className="mb-2">Company Name</Label>
            <Input
              type="text"
              value={companyName}
              onChange={(e) => setCompanyName(e.target.value)}
              required
              placeholder="Acme Inc."
            />
          </div>
        )}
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

export default function RegisterPage() {
  return (
    <Suspense>
      <RegisterForm />
    </Suspense>
  );
}
