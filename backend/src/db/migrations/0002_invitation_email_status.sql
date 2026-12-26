ALTER TABLE "invitations" ADD COLUMN "email_status" varchar(20);--> statement-breakpoint
ALTER TABLE "invitations" ADD COLUMN "email_error" text;--> statement-breakpoint
ALTER TABLE "invitations" ADD COLUMN "email_sent_at" timestamp with time zone;