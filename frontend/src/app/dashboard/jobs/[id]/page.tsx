"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  getJob,
  getJobCandidates,
  getJobInvitations,
  createJobInvitations,
  resendJobInvitation,
  updateJob,
} from "@/lib/api";
import { useAuth } from "@/components/auth-provider";
import { Loader2, ArrowLeft, Copy, Check, Send } from "lucide-react";
import Card from "@/components/ui/card";
import Badge from "@/components/ui/badge";
import Button from "@/components/ui/button";
import SectionLabel from "@/components/ui/section-label";
import Stat from "@/components/ui/stat";

const decisionTone: Record<string, "success" | "danger" | "warning"> = {
  advance: "success",
  reject: "danger",
  hold: "warning",
};

function CopyLinkButton({ token }: { token: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => {
        navigator.clipboard.writeText(`${window.location.origin}/invite/${token}`);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }}
      className="flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
      title="Copy invite link"
    >
      {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
      {copied ? "Copied" : "Copy link"}
    </button>
  );
}

export default function JobDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const isAdmin = user?.role === "employer_admin";
  const [job, setJob] = useState<any>(null);
  const [template, setTemplate] = useState<any>(null);
  const [counts, setCounts] = useState({ invited: 0, completed: 0 });
  const [candidates, setCandidates] = useState<any[]>([]);
  const [invites, setInvites] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [emailsText, setEmailsText] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [sending, setSending] = useState(false);
  const [resendingId, setResendingId] = useState("");

  const load = useCallback(async () => {
    const [jobData, candidatesData, invitesData] = await Promise.all([
      getJob(id),
      getJobCandidates(id),
      getJobInvitations(id),
    ]);
    setJob(jobData.job);
    setTemplate(jobData.template);
    setCounts(jobData.counts);
    setCandidates(candidatesData.candidates);
    setInvites(invitesData.invitations);
  }, [id]);

  useEffect(() => {
    load()
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [load]);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    const emails = emailsText
      .split(/[\s,;]+/)
      .map((e) => e.trim())
      .filter(Boolean);
    if (emails.length === 0) return;

    setError("");
    setNotice("");
    setSending(true);
    try {
      const { alreadyInvited } = await createJobInvitations(id, emails);
      if (alreadyInvited.length > 0) {
        setNotice(`Already invited, so not emailed again: ${alreadyInvited.join(", ")}`);
      }
      setEmailsText("");
      await load();
    } catch (err: any) {
      setError(err.message || "Failed to create invitations");
    } finally {
      setSending(false);
    }
  }

  async function handleResend(invite: any) {
    setError("");
    setNotice("");
    setResendingId(invite.id);
    try {
      const { invitation, recentlyEmailed } = await resendJobInvitation(id, invite.id);
      if (recentlyEmailed) {
        setNotice(`${invite.email} was emailed a few minutes ago. Try again later.`);
      } else if (invitation.emailStatus === "sent") {
        setNotice(`Invitation emailed again to ${invite.email}.`);
      }
      await load();
      if (invitation.emailStatus === "failed") {
        setError(`${invite.email} was not emailed: ${invitation.emailError}`);
      }
    } catch (err: any) {
      setError(err.message || "Failed to resend the invitation");
    } finally {
      setResendingId("");
    }
  }

  async function toggleActive() {
    try {
      const data = await updateJob(id, { isActive: !job.isActive });
      setJob(data.job);
    } catch (err: any) {
      setError(err.message);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!job) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-12 text-center text-ink-muted">
        {error || "Job not found."}
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 py-12">
      <Link href="/dashboard/jobs" className="flex items-center gap-1 text-sm text-ink-muted hover:text-primary mb-6">
        <ArrowLeft className="w-4 h-4" /> All jobs
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4 mb-8">
        <div>
          <h1 className="font-heading text-4xl font-semibold tracking-tight text-primary mb-1">
            {job.title}
          </h1>
          <p className="text-ink-secondary">
            {template?.title} · {template?.durationMinutes} min
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Badge tone={job.isActive ? "success" : "neutral"}>
            {job.isActive ? "Active" : "Paused"}
          </Badge>
          {isAdmin && (
            <Button variant="secondary" size="sm" onClick={toggleActive}>
              {job.isActive ? "Pause" : "Activate"}
            </Button>
          )}
        </div>
      </div>

      {error && (
        <div className="bg-danger-light text-danger text-sm p-3 rounded-lg mb-4">{error}</div>
      )}

      <div className="grid md:grid-cols-3 gap-4 mb-8">
        <Card className="p-5"><Stat label="Invited" value={counts.invited} /></Card>
        <Card className="p-5"><Stat label="Completed" value={counts.completed} /></Card>
        <Card className="p-5">
          <Stat
            label="Advanced"
            value={candidates.filter((c) => c.session.decision === "advance").length}
          />
        </Card>
      </div>

      {isAdmin && (
        <Card className="mb-8">
          <SectionLabel className="mb-3">Invite candidates</SectionLabel>
          <form onSubmit={handleInvite} className="flex flex-col md:flex-row gap-3">
            <textarea
              value={emailsText}
              onChange={(e) => setEmailsText(e.target.value)}
              placeholder="Paste candidate emails, separated by commas or new lines"
              rows={2}
              disabled={!job.isActive}
              className="flex-1 bg-white border-0 border-b border-ink-faint rounded-t px-3 py-3 text-sm text-ink placeholder:text-ink-faint focus:border-primary focus:outline-none resize-y"
            />
            <Button type="submit" disabled={sending || !job.isActive} className="self-end">
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {sending ? "Sending..." : "Send invites"}
            </Button>
          </form>
          <p className="text-xs text-ink-faint mt-2">
            {job.isActive
              ? "Each address is emailed a single-use link bound to that email. If an email isn't sent, copy the link below and send it yourself."
              : "This job is paused. Activate it to invite candidates."}
          </p>
          {notice && <p className="text-xs text-ink-secondary mt-2">{notice}</p>}
        </Card>
      )}

      {invites.length > 0 && (
        <Card padded={false} className="mb-8">
          <div className="px-6 py-4 border-b border-line">
            <SectionLabel>Invitations</SectionLabel>
          </div>
          <div className="divide-y divide-line-soft">
            {invites.map((invite) => (
              <div key={invite.id} className="flex items-center justify-between px-6 py-3">
                <div>
                  <p className="text-sm text-ink font-medium">{invite.email}</p>
                  <p className="text-xs text-ink-faint">
                    Expires {new Date(invite.expiresAt).toLocaleDateString()}
                    {invite.emailStatus === "sent" && " · Email sent"}
                    {invite.emailStatus === "skipped" && " · Not emailed"}
                  </p>
                  {invite.emailStatus === "failed" && (
                    <p className="text-xs text-danger">Email not sent: {invite.emailError}</p>
                  )}
                  {(invite.emailStatus === "unknown" || invite.emailStatus === "sending") && (
                    <p className="text-xs text-danger">
                      Email not confirmed. Copy the link, or resend it in a few minutes.
                    </p>
                  )}
                </div>
                <div className="flex items-center gap-4">
                  <Badge
                    tone={
                      invite.status === "accepted"
                        ? "success"
                        : invite.status === "expired"
                          ? "danger"
                          : "neutral"
                    }
                  >
                    {invite.status}
                  </Badge>
                  {isAdmin && job.isActive && invite.status === "pending" && (
                    <button
                      onClick={() => handleResend(invite)}
                      disabled={resendingId !== ""}
                      className="text-xs font-semibold text-primary hover:underline disabled:opacity-50"
                    >
                      {resendingId === invite.id ? "Sending..." : "Resend email"}
                    </button>
                  )}
                  {invite.status === "pending" && <CopyLinkButton token={invite.token} />}
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}

      <Card padded={false}>
        <div className="px-6 py-4 border-b border-line">
          <SectionLabel>Candidate pipeline</SectionLabel>
        </div>
        {candidates.length === 0 ? (
          <div className="text-center py-12 text-ink-faint text-sm">
            No candidates yet. Invited candidates appear here once they start their interview.
          </div>
        ) : (
          <div className="divide-y divide-line-soft">
            {candidates.map(({ session, candidate, evaluation }) => (
              <div key={session.id} className="flex items-center justify-between px-6 py-4 hover:bg-cream/60">
                <div>
                  <p className="font-medium text-sm text-ink">{candidate.fullName}</p>
                  <p className="text-xs text-ink-faint">{candidate.email}</p>
                </div>
                <div className="flex items-center gap-4">
                  {evaluation?.overallScore != null && (
                    <div className="text-right">
                      <span className="font-heading text-lg font-semibold text-primary">
                        {evaluation.overallScore}
                      </span>
                      <span className="block text-[10px] font-bold uppercase tracking-label text-ink-muted">
                        Match
                      </span>
                    </div>
                  )}
                  <Badge
                    tone={
                      session.status === "completed"
                        ? "success"
                        : session.status === "in_progress"
                          ? "brand"
                          : "neutral"
                    }
                  >
                    {session.status.replace("_", " ")}
                  </Badge>
                  {session.decision && (
                    <Badge tone={decisionTone[session.decision] || "neutral"}>
                      {session.decision}
                    </Badge>
                  )}
                  {session.status === "completed" && (
                    <Link
                      href={`/dashboard/review/${session.id}`}
                      className="text-xs font-bold uppercase tracking-label text-primary hover:underline"
                    >
                      Review
                    </Link>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
