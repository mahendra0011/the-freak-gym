ALTER TYPE "public"."attendance_method" ADD VALUE 'card';--> statement-breakpoint
ALTER TYPE "public"."attendance_method" ADD VALUE 'pin';--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "card_number" text;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "pin_hash" text;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "pin_failed_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "members" ADD COLUMN "pin_locked_until" timestamp with time zone;--> statement-breakpoint
CREATE UNIQUE INDEX "members_gym_card_uq" ON "members" USING btree ("gym_id","card_number");
