import {
  pgTable,
  uuid,
  varchar,
  text,
  integer,
  boolean,
  timestamp,
  jsonb,
  real,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

export const tenants = pgTable("tenants", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: varchar("name", { length: 255 }).notNull(),
  slug: varchar("slug", { length: 100 }).unique().notNull(),
  plan: varchar("plan", { length: 50 }).notNull().default("free"),
  settings: jsonb("settings").default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").references(() => tenants.id, { onDelete: "set null" }),
    email: varchar("email", { length: 255 }).unique().notNull(),
    passwordHash: varchar("password_hash", { length: 255 }),
    fullName: varchar("full_name", { length: 255 }).notNull(),
    role: varchar("role", { length: 50 }).notNull().default("candidate"),
    authProvider: varchar("auth_provider", { length: 50 }).notNull().default("email"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (table) => ({
    tenantIdx: index("idx_users_tenant").on(table.tenantId),
  })
);

export const interviewTemplates = pgTable(
  "interview_templates",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").references(() => tenants.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 255 }).notNull(),
    roleType: varchar("role_type", { length: 100 }).notNull(),
    difficulty: varchar("difficulty", { length: 50 }).notNull().default("medium"),
    durationMinutes: integer("duration_minutes").notNull().default(30),
    systemPrompt: text("system_prompt"),
    questions: jsonb("questions").notNull().default([]),
    scoringCriteria: jsonb("scoring_criteria").default({}),
    isPublic: boolean("is_public").default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (table) => ({
    tenantIdx: index("idx_templates_tenant").on(table.tenantId),
  })
);

export const interviewSessions = pgTable(
  "interview_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    templateId: uuid("template_id")
      .notNull()
      .references(() => interviewTemplates.id),
    candidateId: uuid("candidate_id")
      .notNull()
      .references(() => users.id),
    jobId: uuid("job_id").references(() => jobPostings.id, { onDelete: "set null" }),
    livekitRoomName: varchar("livekit_room_name", { length: 255 }).unique().notNull(),
    status: varchar("status", { length: 50 }).notNull().default("scheduled"),
    recordingUrl: text("recording_url"),
    recordingStatus: varchar("recording_status", { length: 50 }).default("none"),
    inviteToken: varchar("invite_token", { length: 255 }).unique(),
    decision: varchar("decision", { length: 20 }),
    decisionNotes: text("decision_notes"),
    // set null, not the default NO ACTION: deleting a recruiter must not be
    // blocked by decisions they recorded, and the decision itself outlives
    // them. Matches invitations.invitedBy.
    decidedBy: uuid("decided_by").references(() => users.id, { onDelete: "set null" }),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
    startedAt: timestamp("started_at", { withTimezone: true }),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (table) => ({
    candidateIdx: index("idx_sessions_candidate").on(table.candidateId),
    statusIdx: index("idx_sessions_status").on(table.status),
    jobIdx: index("idx_sessions_job").on(table.jobId),
  })
);

export const transcriptEntries = pgTable(
  "transcript_entries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sessionId: uuid("session_id")
      .notNull()
      .references(() => interviewSessions.id, { onDelete: "cascade" }),
    speaker: varchar("speaker", { length: 20 }).notNull(),
    content: text("content").notNull(),
    timestampMs: integer("timestamp_ms").notNull(),
    confidence: real("confidence"),
  },
  (table) => ({
    sessionTimestampIdx: index("idx_transcript_session").on(
      table.sessionId,
      table.timestampMs
    ),
  })
);

export const evaluations = pgTable("evaluations", {
  id: uuid("id").primaryKey().defaultRandom(),
  sessionId: uuid("session_id")
    .unique()
    .notNull()
    .references(() => interviewSessions.id, { onDelete: "cascade" }),
  overallScore: integer("overall_score").notNull().default(0),
  technicalScore: integer("technical_score").default(0),
  communicationScore: integer("communication_score").default(0),
  confidenceScore: integer("confidence_score").default(0),
  problemSolvingScore: integer("problem_solving_score").default(0),
  scoresDetail: jsonb("scores_detail").default({}),
  summary: text("summary"),
  recommendation: varchar("recommendation", { length: 50 }),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
});

export const jobPostings = pgTable(
  "job_postings",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    templateId: uuid("template_id")
      .notNull()
      .references(() => interviewTemplates.id),
    title: varchar("title", { length: 255 }).notNull(),
    publicUrlSlug: varchar("public_url_slug", { length: 255 }).unique().notNull(),
    isActive: boolean("is_active").default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (table) => ({
    tenantIdx: index("idx_jobs_tenant").on(table.tenantId),
  })
);

export const invitations = pgTable(
  "invitations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id")
      .notNull()
      .references(() => tenants.id, { onDelete: "cascade" }),
    // null jobId = teammate invite; set = candidate invite for that job
    jobId: uuid("job_id").references(() => jobPostings.id, { onDelete: "cascade" }),
    email: varchar("email", { length: 255 }).notNull(),
    token: varchar("token", { length: 255 }).unique().notNull(),
    kind: varchar("kind", { length: 20 }).notNull(),
    inviteRole: varchar("invite_role", { length: 50 }),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    sessionId: uuid("session_id").references(() => interviewSessions.id, { onDelete: "set null" }),
    invitedBy: uuid("invited_by").references(() => users.id, { onDelete: "set null" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    // Latest attempt: sending | sent | skipped | failed | unknown; null = created
    // before email delivery existed. "sent" means the provider accepted it, not
    // that it reached the inbox.
    emailStatus: varchar("email_status", { length: 20 }),
    emailError: text("email_error"),
    emailAttemptedAt: timestamp("email_attempted_at", { withTimezone: true }),
    // Last time the provider accepted an email; a later failed resend keeps it.
    emailSentAt: timestamp("email_sent_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow(),
  },
  (table) => ({
    tenantIdx: index("idx_invitations_tenant").on(table.tenantId),
    jobIdx: index("idx_invitations_job").on(table.jobId),
  })
);

/**
 * One row per email the provider accepted, refused or may have accepted, counted for the daily limits.
 * Separate from invitations because one invitation can be emailed several
 * times, and SET NULL so deleting a company does not hand back its slots.
 */
export const emailSends = pgTable(
  "email_sends",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    tenantId: uuid("tenant_id").references(() => tenants.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    createdIdx: index("idx_email_sends_created").on(table.createdAt),
  })
);
