CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE TYPE "public"."analysis_status" AS ENUM('New', 'Acknowledged', 'Actioned');--> statement-breakpoint
CREATE TYPE "public"."notification_type" AS ENUM('slack');--> statement-breakpoint
CREATE TYPE "public"."sentiment_type" AS ENUM('positive', 'neutral', 'negative');--> statement-breakpoint
CREATE TYPE "public"."source_type" AS ENUM('github');--> statement-breakpoint
CREATE TABLE "feedback_analyses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"feedback_item_id" uuid NOT NULL,
	"sentiment" "sentiment_type" NOT NULL,
	"topics" jsonb NOT NULL,
	"severity_score" integer NOT NULL,
	"summary" text NOT NULL,
	"status" "analysis_status" DEFAULT 'New' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "feedback_analyses_feedback_item_id_unique" UNIQUE("feedback_item_id"),
	CONSTRAINT "severity_score_range" CHECK ("feedback_analyses"."severity_score" >= 1 AND "feedback_analyses"."severity_score" <= 5),
	CONSTRAINT "analysis_topics_count" CHECK (jsonb_array_length("feedback_analyses"."topics") BETWEEN 1 AND 5),
	CONSTRAINT "analysis_summary_length" CHECK (length("feedback_analyses"."summary") BETWEEN 5 AND 200)
);
--> statement-breakpoint
CREATE TABLE "feedback_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"source" text NOT NULL,
	"external_id" text NOT NULL,
	"raw_content" text NOT NULL,
	"original_timestamp" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "feedback_items_user_source_external_idx" UNIQUE("user_id","source","external_id"),
	CONSTRAINT "feedback_items_user_id_id_unique" UNIQUE("user_id","id"),
	CONSTRAINT "raw_content_length" CHECK (length("feedback_items"."raw_content") <= 8000)
);
--> statement-breakpoint
CREATE TABLE "ingest_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"ok" boolean,
	"error" text,
	"fetched" integer,
	"inserted" integer,
	"analyzed" integer
);
--> statement-breakpoint
CREATE TABLE "rate_limits" (
	"key" text PRIMARY KEY NOT NULL,
	"window_started_at" timestamp with time zone NOT NULL,
	"count" integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "user_notifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"type" "notification_type" NOT NULL,
	"config" jsonb NOT NULL,
	"secret_cipher" text,
	"enabled" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "user_settings" (
	"user_id" text PRIMARY KEY NOT NULL,
	"provider" text NOT NULL,
	"model" text NOT NULL,
	"api_key_cipher" text
);
--> statement-breakpoint
CREATE TABLE "user_sources" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"type" "source_type" NOT NULL,
	"config" jsonb NOT NULL,
	"secret_cipher" text,
	"enabled" boolean DEFAULT true NOT NULL,
	"last_checked" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "feedback_analyses" ADD CONSTRAINT "feedback_analyses_owner_fkey" FOREIGN KEY ("user_id","feedback_item_id") REFERENCES "public"."feedback_items"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "feedback_items" ADD CONSTRAINT "feedback_items_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingest_runs" ADD CONSTRAINT "ingest_runs_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_notifications" ADD CONSTRAINT "user_notifications_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_settings" ADD CONSTRAINT "user_settings_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_sources" ADD CONSTRAINT "user_sources_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "feedback_analyses_user_created_idx" ON "feedback_analyses" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "feedback_analyses_user_sentiment_idx" ON "feedback_analyses" USING btree ("user_id","sentiment");--> statement-breakpoint
CREATE INDEX "feedback_analyses_user_status_idx" ON "feedback_analyses" USING btree ("user_id","status");--> statement-breakpoint
CREATE INDEX "feedback_analyses_user_severity_idx" ON "feedback_analyses" USING btree ("user_id","severity_score");--> statement-breakpoint
CREATE INDEX "feedback_analyses_topics_idx" ON "feedback_analyses" USING gin ("topics");--> statement-breakpoint
CREATE INDEX "feedback_items_user_created_idx" ON "feedback_items" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "feedback_items_user_original_idx" ON "feedback_items" USING btree ("user_id","original_timestamp");--> statement-breakpoint
CREATE INDEX "feedback_items_raw_content_trgm_idx" ON "feedback_items" USING gin (lower("raw_content") gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "ingest_runs_user_started_idx" ON "ingest_runs" USING btree ("user_id","started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "ingest_runs_active_user_idx" ON "ingest_runs" USING btree ("user_id") WHERE "ingest_runs"."finished_at" is null;--> statement-breakpoint
CREATE INDEX "rate_limits_window_idx" ON "rate_limits" USING btree ("window_started_at");--> statement-breakpoint
CREATE UNIQUE INDEX "user_email_lower_unique" ON "user" USING btree (lower("email"));--> statement-breakpoint
CREATE INDEX "user_notifications_user_id_idx" ON "user_notifications" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "user_notifications_enabled_idx" ON "user_notifications" USING btree ("user_id") WHERE enabled;--> statement-breakpoint
CREATE INDEX "user_sources_user_id_idx" ON "user_sources" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "user_sources_enabled_idx" ON "user_sources" USING btree ("user_id") WHERE enabled;--> statement-breakpoint
CREATE UNIQUE INDEX "user_sources_user_repo_unique" ON "user_sources" USING btree ("user_id",("config" ->> 'repo')) WHERE "user_sources"."type" = 'github';--> statement-breakpoint
CREATE VIEW "public"."feedback_topics" AS (select "feedback_items"."user_id", t.topic as "topic", MAX(DATE("feedback_items"."original_timestamp")) as "day", COUNT(*) as "cnt" from "feedback_items" inner join "feedback_analyses" on "feedback_analyses"."feedback_item_id" = "feedback_items"."id" inner join LATERAL jsonb_array_elements_text("feedback_analyses"."topics") AS t(topic) on true group by "feedback_items"."user_id", t.topic);--> statement-breakpoint
CREATE VIEW "public"."feedback_trend" AS (select "feedback_items"."user_id", DATE("feedback_items"."original_timestamp") as "day", COUNT(*) as "cnt", COUNT(*) - LAG(COUNT(*), 1, COUNT(*)) OVER (PARTITION BY "feedback_items"."user_id" ORDER BY DATE("feedback_items"."original_timestamp")) as "delta" from "feedback_items" inner join "feedback_analyses" on "feedback_analyses"."feedback_item_id" = "feedback_items"."id" group by "feedback_items"."user_id", DATE("feedback_items"."original_timestamp"));