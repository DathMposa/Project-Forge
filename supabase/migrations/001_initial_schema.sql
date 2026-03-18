-- ProjectForge Initial Schema Migration
-- Creates all core tables for the application

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Custom enum types
CREATE TYPE project_phase AS ENUM ('intake', 'requirements', 'architecture', 'planning', 'design');
CREATE TYPE phase_status AS ENUM ('not_started', 'in_progress', 'pending_review', 'approved', 'rejected');
CREATE TYPE artifact_type AS ENUM (
  'project_brief', 'stakeholder_map', 'srs', 'epics', 'traceability_matrix', 'risk_register',
  'architecture_doc', 'architecture_diagram', 'erd', 'openapi_spec', 'tech_stack', 'adr',
  'user_stories', 'sprint_plan', 'gantt_chart', 'raci_matrix',
  'user_flows', 'wireframes', 'design_tokens', 'component_inventory', 'accessibility_checklist'
);
CREATE TYPE agent_role AS ENUM ('intake', 'requirements', 'architect', 'planner', 'ux_designer');

-- Profiles table (extends Supabase auth.users)
CREATE TABLE profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Projects table
CREATE TABLE projects (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT,
  industry TEXT,
  project_type TEXT,
  current_phase project_phase DEFAULT 'intake' NOT NULL,
  status TEXT DEFAULT 'active' NOT NULL,
  template_id UUID,
  metadata JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Project phases tracking
CREATE TABLE project_phases (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  phase project_phase NOT NULL,
  status phase_status DEFAULT 'not_started' NOT NULL,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  approved_by UUID REFERENCES profiles(id),
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  UNIQUE(project_id, phase)
);

-- Artifacts table
CREATE TABLE artifacts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  phase project_phase NOT NULL,
  type artifact_type NOT NULL,
  title TEXT NOT NULL,
  content JSONB NOT NULL DEFAULT '{}',
  version INTEGER DEFAULT 1 NOT NULL,
  status TEXT DEFAULT 'draft' NOT NULL,
  confidence_score SMALLINT CHECK (confidence_score >= 0 AND confidence_score <= 100),
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Artifact version history
CREATE TABLE artifact_versions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  artifact_id UUID NOT NULL REFERENCES artifacts(id) ON DELETE CASCADE,
  version INTEGER NOT NULL,
  content JSONB NOT NULL,
  change_summary TEXT,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  UNIQUE(artifact_id, version)
);

-- Agent sessions (conversation tracking + token usage)
CREATE TABLE agent_sessions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  agent_role agent_role NOT NULL,
  phase project_phase NOT NULL,
  messages JSONB DEFAULT '[]' NOT NULL,
  status TEXT DEFAULT 'active' NOT NULL,
  tokens_used INTEGER DEFAULT 0 NOT NULL,
  model_used TEXT DEFAULT 'anthropic/claude-4-sonnet' NOT NULL,
  started_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Audit logs
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID REFERENCES profiles(id),
  project_id UUID REFERENCES projects(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  details JSONB,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Indexes for performance
CREATE INDEX idx_projects_user_id ON projects(user_id);
CREATE INDEX idx_projects_status ON projects(status);
CREATE INDEX idx_project_phases_project_id ON project_phases(project_id);
CREATE INDEX idx_artifacts_project_id ON artifacts(project_id);
CREATE INDEX idx_artifacts_phase ON artifacts(phase);
CREATE INDEX idx_artifacts_type ON artifacts(type);
CREATE INDEX idx_artifact_versions_artifact_id ON artifact_versions(artifact_id);
CREATE INDEX idx_agent_sessions_project_id ON agent_sessions(project_id);
CREATE INDEX idx_audit_logs_project_id ON audit_logs(project_id);
CREATE INDEX idx_audit_logs_user_id ON audit_logs(user_id);
CREATE INDEX idx_audit_logs_created_at ON audit_logs(created_at);

-- Row Level Security (RLS)
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE project_phases ENABLE ROW LEVEL SECURITY;
ALTER TABLE artifacts ENABLE ROW LEVEL SECURITY;
ALTER TABLE artifact_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE agent_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- RLS Policies: profiles
CREATE POLICY "Users can view their own profile" ON profiles
  FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update their own profile" ON profiles
  FOR UPDATE USING (auth.uid() = id);

-- RLS Policies: projects
CREATE POLICY "Users can view their own projects" ON projects
  FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can create projects" ON projects
  FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update their own projects" ON projects
  FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete their own projects" ON projects
  FOR DELETE USING (auth.uid() = user_id);

-- RLS Policies: project_phases
CREATE POLICY "Users can view phases of their projects" ON project_phases
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM projects WHERE projects.id = project_phases.project_id AND projects.user_id = auth.uid())
  );
CREATE POLICY "Users can manage phases of their projects" ON project_phases
  FOR ALL USING (
    EXISTS (SELECT 1 FROM projects WHERE projects.id = project_phases.project_id AND projects.user_id = auth.uid())
  );

-- RLS Policies: artifacts
CREATE POLICY "Users can view artifacts of their projects" ON artifacts
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM projects WHERE projects.id = artifacts.project_id AND projects.user_id = auth.uid())
  );
CREATE POLICY "Users can manage artifacts of their projects" ON artifacts
  FOR ALL USING (
    EXISTS (SELECT 1 FROM projects WHERE projects.id = artifacts.project_id AND projects.user_id = auth.uid())
  );

-- RLS Policies: artifact_versions
CREATE POLICY "Users can view versions of their artifacts" ON artifact_versions
  FOR SELECT USING (
    EXISTS (
      SELECT 1 FROM artifacts
      JOIN projects ON projects.id = artifacts.project_id
      WHERE artifacts.id = artifact_versions.artifact_id AND projects.user_id = auth.uid()
    )
  );
CREATE POLICY "Users can manage versions of their artifacts" ON artifact_versions
  FOR ALL USING (
    EXISTS (
      SELECT 1 FROM artifacts
      JOIN projects ON projects.id = artifacts.project_id
      WHERE artifacts.id = artifact_versions.artifact_id AND projects.user_id = auth.uid()
    )
  );

-- RLS Policies: agent_sessions
CREATE POLICY "Users can view sessions of their projects" ON agent_sessions
  FOR SELECT USING (
    EXISTS (SELECT 1 FROM projects WHERE projects.id = agent_sessions.project_id AND projects.user_id = auth.uid())
  );
CREATE POLICY "Users can manage sessions of their projects" ON agent_sessions
  FOR ALL USING (
    EXISTS (SELECT 1 FROM projects WHERE projects.id = agent_sessions.project_id AND projects.user_id = auth.uid())
  );

-- RLS Policies: audit_logs
CREATE POLICY "Users can view their own audit logs" ON audit_logs
  FOR SELECT USING (auth.uid() = user_id);

-- Trigger: auto-create profile on user signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (NEW.id, NEW.email, NEW.raw_user_meta_data->>'full_name');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_user();

-- Trigger: auto-create phase records when project is created
CREATE OR REPLACE FUNCTION public.handle_new_project()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.project_phases (project_id, phase, status)
  VALUES
    (NEW.id, 'intake', 'not_started'),
    (NEW.id, 'requirements', 'not_started'),
    (NEW.id, 'architecture', 'not_started'),
    (NEW.id, 'planning', 'not_started'),
    (NEW.id, 'design', 'not_started');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_project_created
  AFTER INSERT ON projects
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_new_project();

-- Trigger: update updated_at timestamp
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_profiles_updated_at BEFORE UPDATE ON profiles
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER update_projects_updated_at BEFORE UPDATE ON projects
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER update_project_phases_updated_at BEFORE UPDATE ON project_phases
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
CREATE TRIGGER update_artifacts_updated_at BEFORE UPDATE ON artifacts
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
