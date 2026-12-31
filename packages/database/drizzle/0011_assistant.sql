CREATE TABLE "assistant_cache" (
	"tenant_id" text NOT NULL,
	"kind" text NOT NULL,
	"key" text NOT NULL,
	"value" jsonb NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "assistant_cache_tenant_id_kind_key_pk" PRIMARY KEY("tenant_id","kind","key")
);
--> statement-breakpoint
CREATE TABLE "assistant_usage" (
	"tenant_id" text NOT NULL,
	"day" text NOT NULL,
	"tokens" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "assistant_usage_tenant_id_day_pk" PRIMARY KEY("tenant_id","day")
);
--> statement-breakpoint
CREATE TABLE "mail_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tenant_id" text NOT NULL,
	"description" text NOT NULL,
	"query" text NOT NULL,
	"action" text NOT NULL,
	"label_name" text,
	"enabled" boolean DEFAULT true NOT NULL,
	"last_run_at" timestamp with time zone,
	"last_error" text,
	"affected_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "mail_triage" (
	"tenant_id" text NOT NULL,
	"thread_id" text NOT NULL,
	"message_id" text NOT NULL,
	"history_id" text,
	"category" text NOT NULL,
	"reason" text NOT NULL,
	"commitment" text,
	"due_at" timestamp with time zone,
	"summary" jsonb NOT NULL,
	"received_at" timestamp with time zone NOT NULL,
	"in_view" boolean DEFAULT true NOT NULL,
	"draft" text,
	"done_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "mail_triage_tenant_id_thread_id_pk" PRIMARY KEY("tenant_id","thread_id")
);
--> statement-breakpoint
CREATE INDEX "mail_rules_tenant_idx" ON "mail_rules" USING btree ("tenant_id");--> statement-breakpoint
CREATE INDEX "mail_triage_view_idx" ON "mail_triage" USING btree ("tenant_id","category","received_at");