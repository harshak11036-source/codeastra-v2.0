-- BriefReady feature-gap migration
-- Adds consultation booking, editable rich document, and reference gallery
-- storage to an existing database created by 20241209000001_initial_schema.sql.
--
-- Run this in the Supabase SQL editor (or `supabase db push`) before relying
-- on those features in production.

ALTER TABLE projects
    ADD COLUMN IF NOT EXISTS document_html TEXT,
    ADD COLUMN IF NOT EXISTS document_edited BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS reference_sites JSONB NOT NULL DEFAULT '[]'::jsonb,
    ADD COLUMN IF NOT EXISTS consultation JSONB;

CREATE TABLE IF NOT EXISTS consultations (
    id TEXT PRIMARY KEY,
    project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
    name TEXT NOT NULL,
    email TEXT NOT NULL,
    preferred_date TEXT NOT NULL,
    preferred_time TEXT NOT NULL,
    timezone TEXT NOT NULL DEFAULT 'UTC',
    platform TEXT NOT NULL DEFAULT 'google-meet' CHECK (platform IN ('google-meet', 'zoom')),
    notes TEXT,
    meeting_url TEXT,
    calendar_url TEXT,
    status TEXT NOT NULL DEFAULT 'confirmed',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_consultations_created_at ON consultations(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_consultations_project_id ON consultations(project_id);

ALTER TABLE consultations ENABLE ROW LEVEL SECURITY;
