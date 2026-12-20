ALTER TABLE "activity_log" ADD COLUMN "actor_type" text DEFAULT 'user' NOT NULL;--> statement-breakpoint
ALTER TABLE "activity_log" ADD COLUMN "outcome" text DEFAULT 'success' NOT NULL;--> statement-breakpoint
ALTER TABLE "activity_log" ADD COLUMN "request_id" text;--> statement-breakpoint
ALTER TABLE "activity_log" ADD COLUMN "source" text DEFAULT 'unknown' NOT NULL;--> statement-breakpoint
CREATE INDEX "activity_log_outcome_idx" ON "activity_log" USING btree ("outcome");--> statement-breakpoint
CREATE INDEX "activity_log_request_id_idx" ON "activity_log" USING btree ("request_id");--> statement-breakpoint
CREATE INDEX "activity_log_source_idx" ON "activity_log" USING btree ("source");