CREATE TABLE "api_rate_limits" (
	"key" varchar(200) PRIMARY KEY NOT NULL,
	"hit_count" integer NOT NULL,
	"reset_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
CREATE INDEX "idx_api_rate_limits_reset_at" ON "api_rate_limits" USING btree ("reset_at");