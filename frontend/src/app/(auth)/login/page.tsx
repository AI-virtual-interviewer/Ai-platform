"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import Button from "@/components/ui/button";
import Input from "@/components/ui/input";
import Label from "@/components/ui/label";

/** Only allow same-app paths as post-login destinations (no open redirects). */
function safeCallbackUrl(raw: string | null): string | null {
  if (raw && raw.startsWith("/") && !raw.startsWith("//")) return raw;
  return null;
}

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const user = await login(email, password);
      const callbackUrl = safeCallbackUrl(searchParams.get("callbackUrl"));
      router.push(callbackUrl ?? (user.role === "candidate" ? "/practice" : "/dashboard"));
    } catch (err: any) {
      setError(err.message || "Login failed");
      setLoading(false);
    }
  }

  return (
    <div>
      <h2 className="font-heading text-xl font-semibold text-ink mb-1 text-center">
        Welcome back
      </h2>
      <p className="text-sm text-ink-secondary text-center mb-8">
        Sign in to your account
      </p>
      {error && (
        <div className="bg-danger-light text-danger text-sm p-3 rounded-lg mb-4">{error}</div>
      )}
      <form onSubmit={handleSubmit} className="space-y-6">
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
            placeholder="Enter your password"
          />
        </div>
        <Button type="submit" disabled={loading} className="w-full py-3.5">
          {loading ? "Signing in..." : "Sign In"}
        </Button>
      </form>
      <p className="text-sm text-ink-secondary text-center mt-8 pt-6 border-t border-line-soft">
        Don&apos;t have an account?{" "}
        <Link href="/register" className="text-primary font-bold hover:underline">
          Sign up
        </Link>
      </p>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
