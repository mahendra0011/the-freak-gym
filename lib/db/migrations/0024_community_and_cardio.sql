ALTER TABLE "member_goals" ADD COLUMN IF NOT EXISTS "community_opt_in" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
ALTER TABLE "workout_sets" ADD COLUMN IF NOT EXISTS "set_type" text DEFAULT 'normal' NOT NULL;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "challenge_participants" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"challenge_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "challenge_participants" ADD CONSTRAINT "challenge_participants_challenge_id_challenges_id_fk" FOREIGN KEY ("challenge_id") REFERENCES "public"."challenges"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "challenge_participants" ADD CONSTRAINT "challenge_participants_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "challenge_participants_uq" ON "challenge_participants" USING btree ("challenge_id","member_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "challenge_participants_member_idx" ON "challenge_participants" USING btree ("member_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "member_friends" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"gym_id" uuid NOT NULL,
	"requester_id" uuid NOT NULL,
	"addressee_id" uuid NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"responded_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "member_friends" ADD CONSTRAINT "member_friends_gym_id_gyms_id_fk" FOREIGN KEY ("gym_id") REFERENCES "public"."gyms"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "member_friends" ADD CONSTRAINT "member_friends_requester_id_members_id_fk" FOREIGN KEY ("requester_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "member_friends" ADD CONSTRAINT "member_friends_addressee_id_members_id_fk" FOREIGN KEY ("addressee_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "member_friends_pair_uq" ON "member_friends" USING btree ("requester_id","addressee_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "member_friends_addressee_idx" ON "member_friends" USING btree ("addressee_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "member_friends_gym_idx" ON "member_friends" USING btree ("gym_id");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "community_posts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"gym_id" uuid NOT NULL,
	"member_id" uuid NOT NULL,
	"content" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "community_posts" ADD CONSTRAINT "community_posts_gym_id_gyms_id_fk" FOREIGN KEY ("gym_id") REFERENCES "public"."gyms"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "community_posts" ADD CONSTRAINT "community_posts_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "community_posts_gym_created_idx" ON "community_posts" USING btree ("gym_id","created_at");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "cardio_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"member_id" uuid NOT NULL,
	"activity" text DEFAULT 'run' NOT NULL,
	"distance_km" numeric(7, 2) DEFAULT '0' NOT NULL,
	"duration_sec" integer DEFAULT 0 NOT NULL,
	"calories" integer,
	"route_json" jsonb,
	"date" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cardio_sessions" ADD CONSTRAINT "cardio_sessions_member_id_members_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."members"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "cardio_sessions_member_date_idx" ON "cardio_sessions" USING btree ("member_id","date");
--> statement-breakpoint
UPDATE "exercises"
SET "instructions" =
  'Setup: ' || CASE lower(coalesce("equipment", 'gym'))
    WHEN 'bodyweight' THEN 'Find a clear mat or floor space with room to move freely.'
    WHEN 'dumbbell' THEN 'Choose a pair of dumbbells you can control for all reps and set them at your sides.'
    ELSE 'Set up the machine or barbell with a safe load, adjust the seat or bench, and check the pins and collars.'
  END || E'\n' ||
  'Execution: ' || CASE lower("muscle_primary")
    WHEN 'chest' THEN 'Press or raise the weight in front of the chest with a controlled arc; keep the shoulder blades set back and down.'
    WHEN 'back' THEN 'Pull with the elbows (row) or drive them down to the hips (pulldown); keep the chest tall and avoid shrugging.'
    WHEN 'shoulders' THEN 'Press or raise the weight overhead with a neutral spine; keep the ribs down and move smoothly without swinging.'
    WHEN 'biceps' THEN 'Curl with the elbows pinned near the torso; lower under control and squeeze at the top without leaning back.'
    WHEN 'triceps' THEN 'Extend the elbows fully and lock out the arm; keep the upper arm still and lower under control.'
    WHEN 'legs' THEN 'Brace the core, keep the knees tracking over the toes and drive through the whole foot; control the lowering phase.'
    WHEN 'quads' THEN 'Squat or lunge with the chest up and knees tracking over the toes; drive up through the mid-foot.'
    WHEN 'hamstrings' THEN 'Hinge at the hips with a flat back and soft knees; feel the stretch at the back of the thigh.'
    WHEN 'glutes' THEN 'Hinge or bridge by squeezing the glutes at the top; keep the ribs down and avoid arching the lower back.'
    WHEN 'core' THEN 'Brace as if bracing for a punch, keep the lower back neutral and breathe steadily - never hold your breath.'
    ELSE 'Move the weight through a full, pain-free range with the trunk braced and the target muscle doing the work.'
  END || E'\n' ||
  'Tempo: lower for about 2 seconds and lift with control - stop 1-2 reps before technical failure.' || E'\n' ||
  'Breathing: exhale on the effort, inhale on the way back. Stop immediately if you feel sharp pain.'
WHERE "instructions" IS NULL OR btrim("instructions") = '';
