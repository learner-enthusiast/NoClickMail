CREATE TABLE "gmail_watches" (
	"tenant_id" text PRIMARY KEY NOT NULL,
	"email_address" text NOT NULL,
	"expires_at" timestamp with time zone
);
--> statement-breakpoint
CREATE INDEX "gmail_watches_email_address_idx" ON "gmail_watches" USING btree ("email_address");