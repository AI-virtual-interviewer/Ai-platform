-- Create Packmind database
SELECT 'CREATE DATABASE packmind' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'packmind')
gexec

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ─── Tenants (B2B organizations) ─────────────────
CREATE TABLE IF NOT EXISTS tenants (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(255) NOT NULL,
    slug VARCHAR(100) UNIQUE NOT NULL,
    plan VARCHAR(50) NOT NULL DEFAULT 'free',
    settings JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── Users ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID REFERENCES tenants(id) ON DELETE SET NULL,
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255),
    full_name VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'candidate',
    auth_provider VARCHAR(50) NOT NULL DEFAULT 'email',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_users_tenant ON users(tenant_id);
CREATE INDEX idx_users_email ON users(email);

-- ─── Interview Templates ─────────────────────────
CREATE TABLE IF NOT EXISTS interview_templates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID REFERENCES tenants(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    role_type VARCHAR(100) NOT NULL,
    difficulty VARCHAR(50) NOT NULL DEFAULT 'medium',
    duration_minutes INT NOT NULL DEFAULT 30,
    system_prompt TEXT,
    questions JSONB NOT NULL DEFAULT '[]',
    scoring_criteria JSONB DEFAULT '{}',
    is_public BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_templates_tenant ON interview_templates(tenant_id);
CREATE INDEX idx_templates_public ON interview_templates(is_public) WHERE is_public = true;

-- ─── Interview Sessions ──────────────────────────
CREATE TABLE IF NOT EXISTS interview_sessions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    template_id UUID NOT NULL REFERENCES interview_templates(id),
    candidate_id UUID NOT NULL REFERENCES users(id),
    livekit_room_name VARCHAR(255) UNIQUE NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'scheduled',
    recording_url TEXT,
    recording_status VARCHAR(50) DEFAULT 'none',
    invite_token VARCHAR(255) UNIQUE,
    started_at TIMESTAMPTZ,
    ended_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_sessions_candidate ON interview_sessions(candidate_id);
CREATE INDEX idx_sessions_template ON interview_sessions(template_id);
CREATE INDEX idx_sessions_status ON interview_sessions(status);
CREATE INDEX idx_sessions_invite ON interview_sessions(invite_token) WHERE invite_token IS NOT NULL;

-- ─── Transcript Entries ──────────────────────────
CREATE TABLE IF NOT EXISTS transcript_entries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id UUID NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
    speaker VARCHAR(20) NOT NULL,
    content TEXT NOT NULL,
    timestamp_ms INT NOT NULL,
    confidence FLOAT
);

CREATE INDEX idx_transcript_session ON transcript_entries(session_id, timestamp_ms);

-- ─── Evaluations ─────────────────────────────────
CREATE TABLE IF NOT EXISTS evaluations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    session_id UUID UNIQUE NOT NULL REFERENCES interview_sessions(id) ON DELETE CASCADE,
    overall_score INT NOT NULL DEFAULT 0,
    technical_score INT DEFAULT 0,
    communication_score INT DEFAULT 0,
    confidence_score INT DEFAULT 0,
    problem_solving_score INT DEFAULT 0,
    scores_detail JSONB DEFAULT '{}',
    summary TEXT,
    recommendation VARCHAR(50),
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ─── Job Postings (B2B) ─────────────────────────
CREATE TABLE IF NOT EXISTS job_postings (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    template_id UUID NOT NULL REFERENCES interview_templates(id),
    title VARCHAR(255) NOT NULL,
    public_url_slug VARCHAR(255) UNIQUE NOT NULL,
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_jobs_tenant ON job_postings(tenant_id);
CREATE INDEX idx_jobs_slug ON job_postings(public_url_slug);

-- ─── Seed: Default Interview Templates (B2C) ────
INSERT INTO interview_templates (title, role_type, difficulty, duration_minutes, system_prompt, questions, scoring_criteria, is_public) VALUES
(
    'Frontend Developer Screen',
    'Frontend Engineer',
    'medium',
    20,
    'You are a senior technical interviewer conducting a frontend developer screening. Be professional, friendly, and conversational. Ask one question at a time. Listen carefully and ask follow-up questions based on their answers. Keep the conversation natural.',
    '[
        {"text": "Can you walk me through your experience with React or similar frontend frameworks?", "category": "experience", "follow_ups": ["What was a challenging project you worked on?", "How did you handle state management?"]},
        {"text": "How would you optimize a web application that is loading slowly?", "category": "technical", "follow_ups": ["What tools would you use to identify bottlenecks?", "How about image optimization?"]},
        {"text": "Explain the difference between CSS Grid and Flexbox. When would you use each?", "category": "technical", "follow_ups": ["Can you give a practical example?"]},
        {"text": "How do you approach writing tests for frontend components?", "category": "testing", "follow_ups": ["What testing libraries do you prefer?", "How do you decide what to test?"]},
        {"text": "Describe a time you had to debug a complex issue in production.", "category": "problem_solving", "follow_ups": ["What was your debugging process?", "What did you learn from it?"]}
    ]',
    '{"technical": 30, "communication": 25, "problem_solving": 25, "confidence": 20}',
    true
),
(
    'Backend Developer Screen',
    'Backend Engineer',
    'medium',
    20,
    'You are a senior technical interviewer conducting a backend developer screening. Be professional and conversational. Focus on system design thinking, API design, and database knowledge.',
    '[
        {"text": "Tell me about your backend development experience. What languages and frameworks do you work with?", "category": "experience", "follow_ups": ["What drew you to that stack?"]},
        {"text": "How would you design a REST API for a social media feed?", "category": "system_design", "follow_ups": ["How would you handle pagination?", "What about caching?"]},
        {"text": "Explain the difference between SQL and NoSQL databases. When would you choose one over the other?", "category": "technical", "follow_ups": ["Give me an example from a project you worked on."]},
        {"text": "How do you handle authentication and authorization in your applications?", "category": "security", "follow_ups": ["What about JWT vs session-based auth?"]},
        {"text": "Describe how you would troubleshoot a service that is experiencing intermittent failures.", "category": "problem_solving", "follow_ups": ["What monitoring tools do you use?", "How would you prevent this in the future?"]}
    ]',
    '{"technical": 30, "communication": 25, "problem_solving": 25, "confidence": 20}',
    true
),
(
    'Behavioral Interview',
    'General',
    'easy',
    15,
    'You are a friendly HR interviewer conducting a behavioral interview. Use the STAR method (Situation, Task, Action, Result) to evaluate responses. Be warm, encouraging, and ask thoughtful follow-up questions.',
    '[
        {"text": "Tell me about yourself and what motivated you to apply for this role.", "category": "motivation", "follow_ups": ["What excites you most about this opportunity?"]},
        {"text": "Describe a situation where you had to work with a difficult team member. How did you handle it?", "category": "teamwork", "follow_ups": ["What was the outcome?", "What would you do differently?"]},
        {"text": "Tell me about a time you failed at something. What did you learn?", "category": "growth", "follow_ups": ["How did that experience change your approach?"]},
        {"text": "How do you prioritize when you have multiple deadlines?", "category": "time_management", "follow_ups": ["Can you give me a specific example?"]},
        {"text": "Where do you see yourself in 3-5 years?", "category": "career_goals", "follow_ups": ["What skills are you looking to develop?"]}
    ]',
    '{"communication": 35, "confidence": 25, "problem_solving": 20, "technical": 20}',
    true
),
(
    'Product Manager Screen',
    'Product Manager',
    'medium',
    25,
    'You are an experienced product leader interviewing a PM candidate. Focus on product thinking, prioritization, metrics, and stakeholder management. Be conversational and probe deeper on their product sense.',
    '[
        {"text": "Tell me about a product you have built or managed. What was your role?", "category": "experience", "follow_ups": ["How did you measure success?", "What would you change?"]},
        {"text": "How would you prioritize features for a new product launch?", "category": "prioritization", "follow_ups": ["What frameworks do you use?", "How do you handle stakeholder disagreements?"]},
        {"text": "Pick a product you use daily. How would you improve it?", "category": "product_sense", "follow_ups": ["Who is the target user?", "How would you validate this idea?"]},
        {"text": "How do you define and track success metrics for a feature?", "category": "metrics", "follow_ups": ["What is the difference between leading and lagging indicators?"]},
        {"text": "Describe a time you had to say no to a stakeholder. How did you handle it?", "category": "stakeholder_management", "follow_ups": ["What was the outcome?"]}
    ]',
    '{"problem_solving": 30, "communication": 30, "technical": 20, "confidence": 20}',
    true
),
(
    'Full Stack Developer Screen',
    'Full Stack Engineer',
    'hard',
    30,
    'You are a senior engineering manager conducting a rigorous full-stack developer interview. Cover both frontend and backend topics, system design, and architecture decisions. Be professional but challenging.',
    '[
        {"text": "Walk me through a full-stack application you built end-to-end. What architecture decisions did you make?", "category": "architecture", "follow_ups": ["Why did you choose that stack?", "What would you change knowing what you know now?"]},
        {"text": "How would you design a real-time collaborative editing system like Google Docs?", "category": "system_design", "follow_ups": ["How would you handle conflict resolution?", "What about offline support?"]},
        {"text": "Explain how you would implement authentication with OAuth2 and JWT in a microservices architecture.", "category": "security", "follow_ups": ["How do you handle token refresh?", "What about service-to-service auth?"]},
        {"text": "How do you approach database schema design for a new project?", "category": "database", "follow_ups": ["How do you handle migrations?", "What about performance optimization?"]},
        {"text": "Describe your CI/CD pipeline and deployment strategy for a production application.", "category": "devops", "follow_ups": ["How do you handle rollbacks?", "What monitoring do you set up?"]},
        {"text": "What is your approach to error handling and logging across the full stack?", "category": "reliability", "follow_ups": ["How do you debug production issues?"]}
    ]',
    '{"technical": 35, "problem_solving": 30, "communication": 20, "confidence": 15}',
    true
);
