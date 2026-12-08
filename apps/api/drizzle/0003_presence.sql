CREATE TABLE "presence" (
	"connection_id" uuid PRIMARY KEY NOT NULL,
	"instance_id" text NOT NULL,
	"project_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"connected_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "presence" ADD CONSTRAINT "presence_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "presence_project_id_last_seen_at_index" ON "presence" USING btree ("project_id","last_seen_at");--> statement-breakpoint
CREATE INDEX "presence_instance_id_index" ON "presence" USING btree ("instance_id");