"use client";

import { useEffect, useState } from "react";
import { getTeam, createTeamInvitation } from "@/lib/api";
import { useAuth } from "@/components/auth-provider";
import { Loader2, Copy, Check, UserPlus } from "lucide-react";
import Card from "@/components/ui/card";
import Badge from "@/components/ui/badge";
import Button from "@/components/ui/button";
import Label from "@/components/ui/label";
import Input from "@/components/ui/input";
import SectionLabel from "@/components/ui/section-label";

const roleLabels: Record<string, string> = {
  employer_admin: "Admin",
  employer_viewer: "Viewer",
};

export default function TeamPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "employer_admin";
  const [members, setMembers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"employer_admin" | "employer_viewer">("employer_viewer");
  const [inviteLink, setInviteLink] = useState("");
  const [inviteNote, setInviteNote] = useState("");
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    getTeam()
      .then((d) => setMembers(d.members))
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInviteLink("");
    setSending(true);
    try {
      const data = await createTeamInvitation(email, role);
      setInviteLink(`${window.location.origin}/invite/${data.invitation.token}`);
      setInviteNote(
        data.recentlyEmailed
          ? `The role is saved. ${data.invitation.email} was emailed a few minutes ago, so no new email was sent.`
          : data.invitation.emailStatus === "sent"
          ? `Invitation emailed to ${data.invitation.email}.`
          : data.invitation.emailStatus === "failed"
            ? `Email not sent: ${data.invitation.emailError}. Copy the link and send it yourself.`
            : data.invitation.emailStatus === "unknown"
              ? "We could not confirm the email was sent. Copy the link and send it yourself."
              : "No email was sent. Copy the link and send it yourself."
      );
      setEmail("");
    } catch (err: any) {
      setError(err.message || "Failed to create invitation");
    } finally {
      setSending(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-12">
      <h1 className="font-heading text-4xl font-semibold tracking-tight text-primary mb-2">Team</h1>
      <p className="text-ink-secondary mb-8">People in your hiring workspace.</p>

      {error && (
        <div className="bg-danger-light text-danger text-sm p-3 rounded-lg mb-4">{error}</div>
      )}

      {isAdmin && (
        <Card className="mb-8">
          <SectionLabel className="mb-3">Invite a teammate</SectionLabel>
          <form onSubmit={handleInvite} className="grid md:grid-cols-[1fr_auto_auto] gap-4 items-end">
            <div>
              <Label className="mb-2">Email</Label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder="colleague@company.com"
              />
            </div>
            <div>
              <Label className="mb-2">Role</Label>
              <select
                value={role}
                onChange={(e) => setRole(e.target.value as typeof role)}
                className="px-3 py-4 bg-white border-0 border-b border-ink-faint rounded-t text-base text-ink focus:border-primary focus:outline-none"
              >
                <option value="employer_viewer">Viewer (read-only)</option>
                <option value="employer_admin">Admin</option>
              </select>
            </div>
            <Button type="submit" disabled={sending} className="py-3.5">
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
              Invite
            </Button>
          </form>
          {inviteLink && (
            <div className="mt-4 bg-success-light rounded-lg p-3">
              <p className="text-xs text-ink mb-2">{inviteNote}</p>
              <div className="flex items-center gap-3">
                <code className="text-xs text-ink flex-1 truncate">{inviteLink}</code>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(inviteLink);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                  className="flex items-center gap-1 text-xs font-semibold text-success"
                >
                  {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? "Copied" : "Copy link"}
                </button>
              </div>
            </div>
          )}
        </Card>
      )}

      <Card padded={false}>
        <div className="px-6 py-4 border-b border-line">
          <SectionLabel>Members</SectionLabel>
        </div>
        <div className="divide-y divide-line-soft">
          {members.map((member) => (
            <div key={member.id} className="flex items-center justify-between px-6 py-4">
              <div>
                <p className="font-medium text-sm text-ink">{member.fullName}</p>
                <p className="text-xs text-ink-faint">{member.email}</p>
              </div>
              <Badge tone={member.role === "employer_admin" ? "brand" : "neutral"}>
                {roleLabels[member.role] || member.role}
              </Badge>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
