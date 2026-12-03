CREATE TYPE "public"."constraint_scope_type" AS ENUM('school', 'teacher', 'class', 'subject', 'room', 'lesson');--> statement-breakpoint
CREATE TYPE "public"."generation_complexity" AS ENUM('normal', 'large', 'max');--> statement-breakpoint
CREATE TYPE "public"."generation_mode" AS ENUM('normal', 'draft', 'test');--> statement-breakpoint
CREATE TYPE "public"."generation_status" AS ENUM('queued', 'running', 'done', 'failed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."time_off_scope" AS ENUM('class', 'teacher', 'subject', 'room');--> statement-breakpoint
CREATE TYPE "public"."time_off_state" AS ENUM('maybe', 'forbidden');--> statement-breakpoint
CREATE TYPE "public"."timetable_status" AS ENUM('draft', 'published', 'archived');--> statement-breakpoint
CREATE TABLE "division" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"cohort_id" text NOT NULL,
	"name" text NOT NULL,
	"order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "division_cohort_name_unique" UNIQUE("cohort_id","name")
);
--> statement-breakpoint
CREATE TABLE "generation_run" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"timetable_id" text NOT NULL,
	"user_id" uuid NOT NULL,
	"mode" "generation_mode" NOT NULL,
	"complexity" "generation_complexity" NOT NULL,
	"subset" jsonb NOT NULL,
	"status" "generation_status" DEFAULT 'queued' NOT NULL,
	"progress" integer DEFAULT 0 NOT NULL,
	"placed" integer DEFAULT 0 NOT NULL,
	"total" integer DEFAULT 0 NOT NULL,
	"best_fitness" double precision,
	"hard_violations" integer,
	"relaxed_constraint_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"seed" integer NOT NULL,
	"base_version" integer NOT NULL,
	"trace" jsonb,
	"result" jsonb,
	"violations" jsonb,
	"error" text,
	"started_at" timestamp,
	"finished_at" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "lesson_requirement" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"school_year" integer NOT NULL,
	"subject_id" text NOT NULL,
	"cohort_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"group_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"teacher_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"block_lengths" integer[] DEFAULT '{1}'::integer[] NOT NULL,
	"weeks_definition_id" text NOT NULL,
	"allowed_classroom_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"required_room_type_id" text,
	"min_capacity" integer,
	"pinned_day_id" text,
	"pinned_period_id" text,
	"priority" integer DEFAULT 5 NOT NULL,
	"notes" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "time_off" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scope" time_off_scope NOT NULL,
	"scope_id" text NOT NULL,
	"day_definition_id" text NOT NULL,
	"period_id" text NOT NULL,
	"weeks_definition_id" text NOT NULL,
	"state" time_off_state NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "time_off_unique" UNIQUE("scope","scope_id","day_definition_id","period_id","weeks_definition_id")
);
--> statement-breakpoint
CREATE TABLE "timetable_constraint" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"scope_type" "constraint_scope_type" NOT NULL,
	"scope_ids" text[] DEFAULT '{}'::text[] NOT NULL,
	"params" jsonb NOT NULL,
	"strict" boolean DEFAULT true NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"weeks_definition_id" text,
	"note" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "timetable_setting" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"long_break_minutes" integer DEFAULT 15 NOT NULL,
	"late_period_threshold" integer DEFAULT 8 NOT NULL,
	"default_teacher_max_per_day" integer,
	"default_teacher_max_per_week" integer,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cohort" ADD COLUMN "school_year" integer;--> statement-breakpoint
ALTER TABLE "group" ADD COLUMN "division_id" uuid;--> statement-breakpoint
ALTER TABLE "group" ADD COLUMN "order" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "lesson" ADD COLUMN "locked" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "lesson" ADD COLUMN "requirement_id" uuid;--> statement-breakpoint
ALTER TABLE "teacher" ADD COLUMN "color" text;--> statement-breakpoint
ALTER TABLE "timetable" ADD COLUMN "status" timetable_status DEFAULT 'draft' NOT NULL;--> statement-breakpoint
ALTER TABLE "timetable" ADD COLUMN "source_timetable_id" text;--> statement-breakpoint
ALTER TABLE "timetable" ADD COLUMN "version" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "timetable" ADD COLUMN "edit_lock_user_id" uuid;--> statement-breakpoint
ALTER TABLE "timetable" ADD COLUMN "edit_lock_acquired_at" timestamp;--> statement-breakpoint
ALTER TABLE "timetable" ADD COLUMN "edit_lock_heartbeat_at" timestamp;--> statement-breakpoint
ALTER TABLE "division" ADD CONSTRAINT "division_cohort_id_cohort_id_fk" FOREIGN KEY ("cohort_id") REFERENCES "public"."cohort"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "generation_run" ADD CONSTRAINT "generation_run_timetable_id_timetable_id_fk" FOREIGN KEY ("timetable_id") REFERENCES "public"."timetable"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_requirement" ADD CONSTRAINT "lesson_requirement_subject_id_subject_id_fk" FOREIGN KEY ("subject_id") REFERENCES "public"."subject"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_requirement" ADD CONSTRAINT "lesson_requirement_weeks_definition_id_week_definition_id_fk" FOREIGN KEY ("weeks_definition_id") REFERENCES "public"."week_definition"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_requirement" ADD CONSTRAINT "lesson_requirement_required_room_type_id_classroom_type_id_fk" FOREIGN KEY ("required_room_type_id") REFERENCES "public"."classroom_type"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_requirement" ADD CONSTRAINT "lesson_requirement_pinned_day_id_day_definition_id_fk" FOREIGN KEY ("pinned_day_id") REFERENCES "public"."day_definition"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lesson_requirement" ADD CONSTRAINT "lesson_requirement_pinned_period_id_period_id_fk" FOREIGN KEY ("pinned_period_id") REFERENCES "public"."period"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_off" ADD CONSTRAINT "time_off_day_definition_id_day_definition_id_fk" FOREIGN KEY ("day_definition_id") REFERENCES "public"."day_definition"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_off" ADD CONSTRAINT "time_off_period_id_period_id_fk" FOREIGN KEY ("period_id") REFERENCES "public"."period"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "time_off" ADD CONSTRAINT "time_off_weeks_definition_id_week_definition_id_fk" FOREIGN KEY ("weeks_definition_id") REFERENCES "public"."week_definition"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timetable_constraint" ADD CONSTRAINT "timetable_constraint_weeks_definition_id_week_definition_id_fk" FOREIGN KEY ("weeks_definition_id") REFERENCES "public"."week_definition"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "division_cohort_id_idx" ON "division" USING btree ("cohort_id");--> statement-breakpoint
CREATE INDEX "generation_run_timetable_id_idx" ON "generation_run" USING btree ("timetable_id","created_at");--> statement-breakpoint
CREATE INDEX "generation_run_status_idx" ON "generation_run" USING btree ("status");--> statement-breakpoint
CREATE INDEX "lesson_requirement_school_year_idx" ON "lesson_requirement" USING btree ("school_year");--> statement-breakpoint
CREATE INDEX "lesson_requirement_subject_id_idx" ON "lesson_requirement" USING btree ("subject_id");--> statement-breakpoint
CREATE INDEX "lesson_requirement_cohort_ids_idx" ON "lesson_requirement" USING gin ("cohort_ids");--> statement-breakpoint
CREATE INDEX "lesson_requirement_teacher_ids_idx" ON "lesson_requirement" USING gin ("teacher_ids");--> statement-breakpoint
CREATE INDEX "time_off_scope_idx" ON "time_off" USING btree ("scope","scope_id");--> statement-breakpoint
CREATE INDEX "timetable_constraint_kind_idx" ON "timetable_constraint" USING btree ("kind");--> statement-breakpoint
CREATE INDEX "timetable_constraint_scope_idx" ON "timetable_constraint" USING btree ("scope_type","scope_ids");--> statement-breakpoint
ALTER TABLE "group" ADD CONSTRAINT "group_division_id_division_id_fk" FOREIGN KEY ("division_id") REFERENCES "public"."division"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "timetable" ADD CONSTRAINT "timetable_edit_lock_user_id_user_id_fk" FOREIGN KEY ("edit_lock_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "cohort_school_year_idx" ON "cohort" USING btree ("school_year");--> statement-breakpoint
CREATE INDEX "group_division_id_idx" ON "group" USING btree ("division_id");--> statement-breakpoint
CREATE INDEX "lesson_timetable_slot_idx" ON "lesson" USING btree ("timetable_id","day_definition_id","period_id");--> statement-breakpoint
CREATE INDEX "lesson_requirement_id_idx" ON "lesson" USING btree ("requirement_id");--> statement-breakpoint
CREATE INDEX "lesson_teacher_ids_idx" ON "lesson" USING gin ("teacher_ids");--> statement-breakpoint
CREATE INDEX "lesson_classroom_ids_idx" ON "lesson" USING gin ("classroom_ids");--> statement-breakpoint
CREATE INDEX "lesson_group_ids_idx" ON "lesson" USING gin ("group_ids");--> statement-breakpoint
CREATE INDEX "lesson_cohort_mtm_cohort_id_idx" ON "lesson_cohort_mtm" USING btree ("cohort_id");--> statement-breakpoint
CREATE INDEX "timetable_status_idx" ON "timetable" USING btree ("status");--> statement-breakpoint
CREATE INDEX "timetable_source_timetable_id_idx" ON "timetable" USING btree ("source_timetable_id");--> statement-breakpoint
-- Backfill status: archive everything, then publish the current timetable.
UPDATE timetable SET status = 'archived';--> statement-breakpoint
UPDATE timetable SET status = 'published' WHERE id = (
	SELECT id FROM timetable
	WHERE valid_to IS NULL AND valid_from <= CURRENT_DATE
	ORDER BY valid_from DESC, created_at DESC
	LIMIT 1
);--> statement-breakpoint
-- One published timetable, enforced by the database.
CREATE UNIQUE INDEX timetable_one_published_idx
	ON timetable (status) WHERE status = 'published';--> statement-breakpoint
-- Backfill school_year from the published timetable, fallback to the newest valid_from.
UPDATE cohort SET school_year = COALESCE((
	SELECT EXTRACT(YEAR FROM t.valid_from)::int FROM timetable t
	WHERE t.status = 'published' LIMIT 1
), (
	SELECT EXTRACT(YEAR FROM t.valid_from)::int FROM timetable t
	ORDER BY t.valid_from DESC NULLS LAST LIMIT 1
), EXTRACT(YEAR FROM CURRENT_DATE)::int);--> statement-breakpoint
ALTER TABLE cohort ALTER COLUMN school_year SET NOT NULL;--> statement-breakpoint
-- The singleton settings row.
INSERT INTO timetable_setting (id) VALUES (1) ON CONFLICT DO NOTHING;--> statement-breakpoint
ALTER TABLE lesson_requirement
	ADD CONSTRAINT lesson_requirement_block_lengths_check
	CHECK (cardinality(block_lengths) BETWEEN 1 AND 12
	       AND block_lengths <@ ARRAY[1,2,3,4,5,6,7,8]::integer[]);--> statement-breakpoint
ALTER TABLE cohort
	ADD CONSTRAINT cohort_school_year_check CHECK (school_year BETWEEN 2000 AND 2100);--> statement-breakpoint
ALTER TABLE generation_run
	ADD CONSTRAINT generation_run_progress_check CHECK (progress BETWEEN 0 AND 100);--> statement-breakpoint
ALTER TABLE timetable_constraint
	ADD CONSTRAINT timetable_constraint_scope_ids_check
	CHECK (cardinality(scope_ids) <= 200);--> statement-breakpoint
ALTER TABLE teacher
	ADD CONSTRAINT teacher_color_check
	CHECK (color IS NULL OR color ~ '^#[0-9a-fA-F]{6}$');--> statement-breakpoint
-- Grant the new permissions to the existing timetable keepers.
UPDATE role
SET can = can || ARRAY['timetable:edit','timetable:generate','timetable:publish',
                       'timetable:settings','campus:manage']
WHERE 'import:timetable' = ANY(can)
	AND NOT ('timetable:edit' = ANY(can));