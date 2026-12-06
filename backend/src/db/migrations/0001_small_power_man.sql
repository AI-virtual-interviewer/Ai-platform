-- Re-point interview_sessions.decided_by at ON DELETE SET NULL.
--
-- Deleting a recruiter who had recorded a hiring decision failed with
-- 23503 (foreign key violation) surfaced as a 500, because this constraint
-- defaulted to NO ACTION. invitations.invited_by already had SET NULL; this
-- column was missed. The decision outlives the account that made it.
--
-- Written defensively rather than as drizzle-kit's bare `DROP CONSTRAINT`.
-- The demo database was baselined from a `drizzle-kit push` schema rather than
-- replayed from this migration chain, so the existing constraint's NAME is a
-- convention we expect, not one we can prove. A bare DROP aborts the entire
-- migration if that guess is wrong. `DROP ... IF EXISTS` has the opposite
-- failure: it silently leaves the old NO ACTION constraint in place and the
-- ADD below then creates a SECOND fk on the same column, so the deploy goes
-- green while deletes still fail.
--
-- So: find whatever foreign key currently constrains decided_by, drop it by
-- its real name, then add ours. Correct whether there is one, none, or one
-- under a name we did not expect.
DO $$
DECLARE
  con_name text;
BEGIN
  FOR con_name IN
    SELECT con.conname
    FROM pg_constraint con
    JOIN pg_class rel ON rel.oid = con.conrelid
    JOIN pg_namespace nsp ON nsp.oid = rel.relnamespace
    WHERE con.contype = 'f'
      AND nsp.nspname = 'public'
      AND rel.relname = 'interview_sessions'
      AND con.conkey = ARRAY[
        (SELECT attnum FROM pg_attribute
          WHERE attrelid = rel.oid AND attname = 'decided_by' AND NOT attisdropped)
      ]::smallint[]
  LOOP
    EXECUTE format('ALTER TABLE "interview_sessions" DROP CONSTRAINT %I', con_name);
  END LOOP;
END $$;
--> statement-breakpoint
ALTER TABLE "interview_sessions" ADD CONSTRAINT "interview_sessions_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
