CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS startups_name_trgm_idx ON startups USING gin (name gin_trgm_ops);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS founders_name_trgm_idx ON founders USING gin (name gin_trgm_ops);
