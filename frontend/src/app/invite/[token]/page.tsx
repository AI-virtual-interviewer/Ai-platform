"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useAuth } from "@/components/auth-provider";
import { getInvitePublic, acceptInvite, ApiError } from "@/lib/api";
import { Loader2, Clock, Mail, Briefcase } from "lucide-react";
import Card from "@/components/ui/card";
import Badge from "@/components/ui/badge";
import Button from "@/components/ui/button";

interface InviteInfo {
  kind: string;
  email: string;
  status: string;
  job: { title: string } | null;
  template: { title: string; durationMinutes: number } | null;
}

export default function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const { user, status } = useAuth();
  const [invite, setInvite] = useState<InviteInfo | null>(null);
  const [loadError, setLoadError] = useState("");
  const [actionError, setActionError] = useState("");
  const [starting, setStarting] = useState(false);

  useEffect(() => {
    getInvitePublic(token)
      .then(setInvite)
      .catch((err) => setLoadError(err.message));
  }, [token]);

  async function handleStart() {
    setActionError("");
    setStarting(true);
    try {
      const data = await acceptInvite(token);
      router.push(`/interview/${data.session.id}`);
    } catch (err: any) {
      // Same candidate revisiting an already-used link: send them to their interview
      if (err instanceof ApiError && err.status === 409 && err.body?.sessionId) {
        router.push(`/results/${err.body.sessionId}`);
        return;
      }
      setActionError(err.message || "Could not start the interview");
      setStarting(false);
    }
  }

  if (loadError) {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4">
        <Card className="max-w-md w-full text-center p-10">
          <h1 className="font-heading text-xl font-semibold text-ink mb-2">Invitation not found</h1>
          <p className="text-sm text-ink-secondary">{loadError}</p>
        </Card>
      </div>
    );
  }

  if (!invite) {
    return (
      <div className="flex items-center justify-center min-h-[70vh]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (invite.kind === "teammate") {
    return (
      <div className="min-h-[70vh] flex items-center justify-center px-4">
        <Card className="max-w-md w-full text-center p-10">
          <p className="text-[11px] font-bold uppercase tracking-label text-ink-muted mb-2">
            Team invitation
          </p>
          <h1 className="font-heading text-xl font-semibold text-ink mb-3">
            You&apos;ve been invited to a hiring team
          </h1>
          <p className="text-sm text-ink-secondary mb-6">
            Create an account with <span className="font-semibold text-primary">{invite.email}</span> to join.
          </p>
          {invite.status === "pending" ? (
            <Link
              href={`/register?invite=${token}`}
              className="inline-flex bg-primary text-white font-semibold px-6 py-3 rounded-lg shadow-btn hover:bg-primary-dark transition text-sm"
            >
              Create account &amp; join
            </Link>
          ) : (
            <Badge tone={invite.status === "accepted" ? "success" : "danger"}>{invite.status}</Badge>
          )}
        </Card>
      </div>
    );
  }

  const expired = invite.status === "expired";
  const used = invite.status === "accepted";

  return (
    <div className="min-h-[70vh] flex items-center justify-center px-4">
      <Card className="max-w-lg w-full p-10">
        <p className="text-[11px] font-bold uppercase tracking-label text-ink-muted mb-2 text-center">
          Interview invitation
        </p>
        <h1 className="font-heading text-2xl font-semibold text-primary mb-6 text-center">
          {invite.job?.title || "Interview"}
        </h1>

        <div className="space-y-3 mb-8">
          <div className="flex items-center gap-3 text-sm text-ink-secondary">
            <Briefcase className="w-4 h-4 text-primary" />
            {invite.template?.title || "AI Interview"}
          </div>
          <div className="flex items-center gap-3 text-sm text-ink-secondary">
            <Clock className="w-4 h-4 text-primary" />
            About {invite.template?.durationMinutes ?? 30} minutes, on video with an AI interviewer
          </div>
          <div className="flex items-center gap-3 text-sm text-ink-secondary">
            <Mail className="w-4 h-4 text-primary" />
            Invitation for <span className="font-semibold">{invite.email}</span>
          </div>
        </div>

        {actionError && (
          <div className="bg-danger-light text-danger text-sm p-3 rounded-lg mb-4">{actionError}</div>
        )}

        {expired ? (
          <div className="text-center">
            <Badge tone="danger">Expired</Badge>
            <p className="text-sm text-ink-secondary mt-3">
              This invitation has expired. Ask the recruiter to send a new one.
            </p>
          </div>
        ) : used ? (
          <div className="text-center">
            <Badge tone="neutral">Already used</Badge>
            <p className="text-sm text-ink-secondary mt-3">
              This invitation has already been used.{" "}
              <Link href="/dashboard" className="text-primary font-semibold hover:underline">
                View your interviews
              </Link>
            </p>
          </div>
        ) : status === "authenticated" ? (
          <>
            <Button onClick={handleStart} disabled={starting} className="w-full py-3.5">
              {starting ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {starting ? "Setting up your interview..." : "Start your interview"}
            </Button>
            <p className="text-xs text-ink-faint text-center mt-3">
              Signed in as {user?.email}. The invitation must match this email.
            </p>
          </>
        ) : (
          <div className="space-y-3">
            <Link
              href={`/register?invite=${token}`}
              className="block w-full bg-primary text-white font-semibold py-3.5 rounded-lg shadow-btn hover:bg-primary-dark transition text-sm text-center"
            >
              Create an account to start
            </Link>
            <p className="text-sm text-ink-secondary text-center">
              Already have an account?{" "}
              <Link
                href={`/login?callbackUrl=${encodeURIComponent(`/invite/${token}`)}`}
                className="text-primary font-bold hover:underline"
              >
                Sign in
              </Link>
            </p>
          </div>
        )}
      </Card>
    </div>
  );
}
