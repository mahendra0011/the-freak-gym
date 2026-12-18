ALTER TABLE "member_goals" ADD COLUMN IF NOT EXISTS "fasting_mode" text;
--> statement-breakpoint
ALTER TABLE "member_goals" ADD COLUMN IF NOT EXISTS "tdee_adaptive_kcal" integer;
--> statement-breakpoint
ALTER TABLE "member_goals" ADD COLUMN IF NOT EXISTS "tdee_calc_at" timestamp with time zone;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "wellness_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"date" date NOT NULL,
	"sleep_hours" numeric(4, 1),
	"sleep_quality" integer,
	"stress" integer,
	"mood" integer,
	"cravings" integer,
	"soreness" integer,
	"hrv_ms" integer,
	"plank_sec" integer,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "wellness_logs" ADD CONSTRAINT "wellness_logs_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "wellness_logs_member_date_uq" ON "wellness_logs" USING btree ("member_id","date");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "wellness_logs_member_date_idx" ON "wellness_logs" USING btree ("member_id","date");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "injuries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"area" text NOT NULL,
	"description" text,
	"pain_level" integer DEFAULT 4 NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"started_on" date NOT NULL,
	"expected_weeks" integer DEFAULT 4 NOT NULL,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "injuries" ADD CONSTRAINT "injuries_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "injuries_member_status_idx" ON "injuries" USING btree ("member_id","status");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "body_scans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"date" date NOT NULL,
	"front_url" text,
	"side_url" text,
	"bf_low" numeric(4, 1),
	"bf_high" numeric(4, 1),
	"confidence" text,
	"summary" text,
	"details" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "body_scans" ADD CONSTRAINT "body_scans_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "body_scans_member_date_idx" ON "body_scans" USING btree ("member_id","date");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "health_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"title" text NOT NULL,
	"report_date" date,
	"file_url" text,
	"markers" jsonb,
	"summary" text,
	"flagged" boolean DEFAULT false NOT NULL,
	"flag_reason" text,
	"status" text DEFAULT 'new' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "health_reports" ADD CONSTRAINT "health_reports_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "health_reports_member_created_idx" ON "health_reports" USING btree ("member_id","created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "thali_corrections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"description" text,
	"predicted" jsonb,
	"corrected" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "thali_corrections" ADD CONSTRAINT "thali_corrections_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "thali_corrections_member_created_idx" ON "thali_corrections" USING btree ("member_id","created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "wearable_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"status" text DEFAULT 'connected' NOT NULL,
	"device_name" text,
	"last_sync_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "wearable_connections" ADD CONSTRAINT "wearable_connections_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "wearable_connections_member_provider_uq" ON "wearable_connections" USING btree ("member_id","provider");
