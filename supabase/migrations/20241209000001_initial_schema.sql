-- BriefReady Database Schema for Supabase (PostgreSQL)
-- Run this in Supabase SQL Editor or via CLI: supabase db push

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Projects table
CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY DEFAULT 'proj_' || substr(md5(random()::text || clock_timestamp()::text), 1, 12),
    project_name TEXT NOT NULL DEFAULT 'Untitled Project',
    original_request TEXT NOT NULL,
    client_budget NUMERIC(12, 2),
    currency TEXT NOT NULL DEFAULT 'USD',
    client_cpk TEXT,
    selected_tier TEXT,
    version INTEGER NOT NULL DEFAULT 1,
    document_html TEXT,
    document_edited BOOLEAN NOT NULL DEFAULT FALSE,
    reference_sites JSONB NOT NULL DEFAULT '[]'::jsonb,
    consultation JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Consultation bookings (pre-workflow Meet/Zoom calls)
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

-- Requirements table
CREATE TABLE IF NOT EXISTS requirements (
    id TEXT PRIMARY KEY DEFAULT 'req_' || substr(md5(random()::text || clock_timestamp()::text), 1, 8),
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    type TEXT NOT NULL CHECK (type IN ('feature', 'constraint', 'deadline', 'responsibility', 'budget', 'deliverable')),
    content TEXT NOT NULL,
    classification TEXT NOT NULL CHECK (classification IN ('confirmed', 'unclear', 'missing')),
    confidence NUMERIC(3, 2) NOT NULL CHECK (confidence >= 0 AND confidence <= 1),
    source_phrase TEXT,
    source_position_start INTEGER,
    source_position_end INTEGER,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Vague Terms table
CREATE TABLE IF NOT EXISTS vague_terms (
    id TEXT PRIMARY KEY DEFAULT 'vt_' || substr(md5(random()::text || clock_timestamp()::text), 1, 8),
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    term TEXT NOT NULL,
    location_start INTEGER NOT NULL,
    location_end INTEGER NOT NULL,
    context TEXT,
    why_unclear TEXT,
    interpretations TEXT[] NOT NULL DEFAULT '{}',
    suggested_questions TEXT[] NOT NULL DEFAULT '{}',
    importance TEXT NOT NULL CHECK (importance IN ('low', 'medium', 'high')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Checklist Items table
CREATE TABLE IF NOT EXISTS checklist_items (
    id TEXT PRIMARY KEY DEFAULT 'chk_' || substr(md5(random()::text || clock_timestamp()::text), 1, 8),
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    description TEXT NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('confirmed', 'pending', 'missing')),
    requirement_id TEXT REFERENCES requirements(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Client Questions table
CREATE TABLE IF NOT EXISTS client_questions (
    id TEXT PRIMARY KEY DEFAULT 'q_' || substr(md5(random()::text || clock_timestamp()::text), 1, 8),
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    requirement_id TEXT REFERENCES requirements(id) ON DELETE SET NULL,
    question TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('multiple-choice', 'text', 'yes-no', 'date', 'number', 'multi-select')),
    options TEXT[],
    answer TEXT,
    explanation TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Client Answers table (separate for flexibility)
CREATE TABLE IF NOT EXISTS client_answers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    question_id TEXT NOT NULL REFERENCES client_questions(id) ON DELETE CASCADE,
    answer TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(project_id, question_id)
);

-- Service Tiers table (for project-specific recommendations)
CREATE TABLE IF NOT EXISTS service_tiers (
    id TEXT PRIMARY KEY DEFAULT 'tier_' || substr(md5(random()::text || clock_timestamp()::text), 1, 8),
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    name TEXT NOT NULL CHECK (name IN ('starter', 'professional', 'enterprise')),
    description TEXT NOT NULL,
    included_features TEXT[] NOT NULL DEFAULT '{}',
    excluded_features TEXT[] NOT NULL DEFAULT '{}',
    estimated_price_min NUMERIC(12, 2) NOT NULL,
    estimated_price_max NUMERIC(12, 2) NOT NULL,
    price_currency TEXT NOT NULL DEFAULT 'USD',
    estimated_timeline_min TEXT NOT NULL,
    estimated_timeline_max TEXT NOT NULL,
    is_recommended BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_requirements_project_id ON requirements(project_id);
CREATE INDEX IF NOT EXISTS idx_vague_terms_project_id ON vague_terms(project_id);
CREATE INDEX IF NOT EXISTS idx_checklist_items_project_id ON checklist_items(project_id);
CREATE INDEX IF NOT EXISTS idx_client_questions_project_id ON client_questions(project_id);
CREATE INDEX IF NOT EXISTS idx_client_answers_project_id ON client_answers(project_id);
CREATE INDEX IF NOT EXISTS idx_service_tiers_project_id ON service_tiers(project_id);
CREATE INDEX IF NOT EXISTS idx_projects_created_at ON projects(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_client_answers_question_id ON client_answers(question_id);

-- Row Level Security (RLS) - Enabled on all exposed public tables.
-- The FastAPI backend accesses these tables with the server-side service_role key
-- (which bypasses RLS), keeping direct anon/authenticated PostgREST access locked down.
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE requirements ENABLE ROW LEVEL SECURITY;
ALTER TABLE vague_terms ENABLE ROW LEVEL SECURITY;
ALTER TABLE checklist_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_tiers ENABLE ROW LEVEL SECURITY;
ALTER TABLE consultations ENABLE ROW LEVEL SECURITY;

-- Function to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

-- Trigger for projects table
DROP TRIGGER IF EXISTS update_projects_updated_at ON projects;
CREATE TRIGGER update_projects_updated_at
    BEFORE UPDATE ON projects
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();