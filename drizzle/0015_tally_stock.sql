CREATE TABLE "tally_stock_snapshots" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "tally_stock_snapshots_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"source_id" integer NOT NULL,
	"snapshot" text NOT NULL,
	"as_of" date NOT NULL,
	"parts" smallint NOT NULL,
	"received" smallint[] NOT NULL,
	"items" jsonb NOT NULL,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tally_stock_snapshots" ADD CONSTRAINT "tally_stock_snapshots_source_id_tally_sources_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."tally_sources"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "tally_stock_snapshot_unique" ON "tally_stock_snapshots" USING btree ("source_id","snapshot");--> statement-breakpoint
CREATE INDEX "tally_stock_snapshot_completed_idx" ON "tally_stock_snapshots" USING btree ("source_id","completed_at");