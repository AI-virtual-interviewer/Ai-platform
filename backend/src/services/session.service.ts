import { db } from "../db/index.js";
import { interviewSessions, interviewTemplates, jobPostings } from "../db/schema.js";
import { eq } from "drizzle-orm";
import { createRoom } from "./livekit.service.js";
import { v4 as uuidv4 } from "uuid";
import { interviewSessionsTotal } from "../metrics.js";
import type { UserPayload } from "../middleware/auth.js";

interface CreateSessionArgs {
  templateId: string;
  candidateId: string;
  jobId?: string | null;
  language?: string;
  inviteToken?: string | null;
}

/**
 * Create an interview session and provision its LiveKit room.
 * Shared by candidate self-serve sessions, job applications, and invite acceptance.
 */
export async function createInterviewSession(args: CreateSessionArgs) {
  const [template] = await db
    .select()
    .from(interviewTemplates)
    .where(eq(interviewTemplates.id, args.templateId))
    .limit(1);

  if (!template) {
    return { error: "Template not found" as const };
  }

  const sessionId = uuidv4();
  const roomName = `interview_${sessionId}`;

  const metadata = JSON.stringify({
    templateId: template.id,
    questions: template.questions,
    systemPrompt: template.systemPrompt,
    scoringCriteria: template.scoringCriteria,
    durationMinutes: template.durationMinutes,
    language: args.language ?? "en",
  });

  await createRoom(roomName, metadata);

  const [session] = await db
    .insert(interviewSessions)
    .values({
      id: sessionId,
      templateId: args.templateId,
      candidateId: args.candidateId,
      jobId: args.jobId ?? null,
      livekitRoomName: roomName,
      status: "scheduled",
      inviteToken: args.inviteToken ?? null,
    })
    .returning();

  interviewSessionsTotal.inc({ status: "scheduled" });
  return { session };
}

/**
 * Whether the caller may read this session: the candidate who owns it, or an
 * employer whose tenant owns the job the session belongs to.
 */
export async function canAccessSession(
  user: UserPayload,
  session: { candidateId: string; jobId: string | null }
): Promise<boolean> {
  if (session.candidateId === user.id) return true;

  const isEmployer = user.role === "employer_admin" || user.role === "employer_viewer";
  if (!isEmployer || !user.tenantId || !session.jobId) return false;

  const [job] = await db
    .select({ tenantId: jobPostings.tenantId })
    .from(jobPostings)
    .where(eq(jobPostings.id, session.jobId))
    .limit(1);

  return job?.tenantId === user.tenantId;
}
