import json
import os
import threading
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional, Tuple

from dotenv import load_dotenv
import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from .models import (
    AIInterviewConfigOut,
    AIInterviewConfigUpdateRequest,
    AIInterviewEvaluation,
    AIInterviewMessage,
    AIInterviewQuestion,
    AIInterviewSessionOut,
    ApplicationOut,
    AssessmentCreateRequest,
    AssessmentOut,
    AssessmentQuestion,
    AssessmentSubmitRequest,
    AssessmentSubmitResultOut,
    AssessmentUpdateRequest,
    CandidateApplicationTrackingOut,
    CandidateAssessmentAttemptPaperOut,
    CandidateAssignedAssessmentOut,
    CandidateProfile,
    CandidateQuestionOut,
    DocumentTemplateOut,
    HiredCandidateOption,
    JobCreateRequest,
    JobPost,
    JobTemplate,
    JobUpdateRequest,
    ParseAndScoreResponse,
    PipelineCandidateOut,
    PipelineCandidateUpdateRequest,
    PipelineRound,
    ProceedCandidateRequest,
    ScoreBreakdown,
    UserOut,
    UserRole,
)

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

DATA_DIR = BASE_DIR / "data"
JOBS_FILE = DATA_DIR / "jobs.json"
RESULTS_FILE = DATA_DIR / "results.json"
APPLICATIONS_FILE = DATA_DIR / "applications.json"
RESUMES_DIR = DATA_DIR / "resumes"
USERS_FILE = DATA_DIR / "users.json"
PIPELINES_FILE = DATA_DIR / "pipelines.json"
PIPELINE_CANDIDATES_FILE = DATA_DIR / "pipeline_candidates.json"
ASSESSMENTS_FILE = DATA_DIR / "assessments.json"
ASSESSMENT_SUBMISSIONS_FILE = DATA_DIR / "assessment_submissions.json"
SETTINGS_FILE = DATA_DIR / "settings.json"
DOCUMENT_TEMPLATES_FILE = DATA_DIR / "document_templates.json"
DOCUMENT_FILES_DIR = DATA_DIR / "document_files"
AI_INTERVIEW_CONFIGS_FILE = DATA_DIR / "ai_interview_configs.json"
AI_INTERVIEW_SESSIONS_FILE = DATA_DIR / "ai_interview_sessions.json"

_DB_INIT_LOCK = threading.Lock()
_DB_INITIALIZED = False

JOB_TEMPLATES: List[JobTemplate] = [
    JobTemplate(
        template_id="frontend-react",
        name="Frontend Engineer (React / Next.js)",
        category="Engineering",
        title="Frontend Engineer (React / Next.js)",
        department="Product Engineering",
        employment_type="Full-time",
        location="Remote / Hybrid",
        min_experience_years=2.0,
        education="Bachelor's in Computer Science or equivalent practical experience",
        required_skills=["React", "Next.js", "TypeScript", "JavaScript", "HTML", "CSS", "Tailwind CSS", "REST APIs"],
        preferred_skills=["GraphQL", "Jest", "Playwright", "CI/CD", "Accessibility"],
        description=(
            "Build responsive, accessible web applications using React, Next.js, and TypeScript. "
            "Collaborate closely with product designers and backend engineers to ship fast, intuitive interfaces, "
            "optimize Core Web Vitals, and maintain clean component architecture."
        ),
    ),
    JobTemplate(
        template_id="backend-python",
        name="Backend Engineer (Python / FastAPI)",
        category="Engineering",
        title="Backend Engineer (Python / FastAPI)",
        department="Platform Engineering",
        employment_type="Full-time",
        location="Remote",
        min_experience_years=3.0,
        education="Bachelor's in Computer Science, Software Engineering, or related field",
        required_skills=["Python", "FastAPI", "PostgreSQL", "SQL", "REST APIs", "Docker", "Git"],
        preferred_skills=["Redis", "Celery", "AWS", "Kubernetes", "Pytest"],
        description=(
            "Design and maintain scalable Python microservices and APIs using FastAPI. "
            "Own database schema design, query optimization, authentication flows, background workers, "
            "and automated testing for reliable production deployments."
        ),
    ),
    JobTemplate(
        template_id="fullstack-ts-py",
        name="Full-Stack Developer (Next.js + Python)",
        category="Engineering",
        title="Full-Stack Developer (Next.js + Python)",
        department="Product Engineering",
        employment_type="Full-time",
        location="Hybrid",
        min_experience_years=2.5,
        education="Bachelor's degree in Computer Science or equivalent",
        required_skills=["Next.js", "React", "TypeScript", "Python", "FastAPI", "SQL", "Git"],
        preferred_skills=["Tailwind CSS", "Docker", "PostgreSQL", "LLM APIs", "CI/CD"],
        description=(
            "Deliver end-to-end product features spanning modern Next.js frontends and Python/FastAPI backends. "
            "Translate product requirements into clean data models, API contracts, and polished UI workflows."
        ),
    ),
    JobTemplate(
        template_id="ai-ml-engineer",
        name="Applied AI / ML Engineer",
        category="AI & Data",
        title="Applied AI / ML Engineer",
        department="AI Systems",
        employment_type="Full-time",
        location="Remote",
        min_experience_years=2.0,
        education="Bachelor's or Master's in CS, AI, Data Science, or Mathematics",
        required_skills=["Python", "PyTorch", "Transformers", "NLP", "LLMs", "FastAPI", "Docker"],
        preferred_skills=["Hugging Face", "RAG", "LangChain", "ONNX", "Vector Databases", "CUDA"],
        description=(
            "Build and evaluate NLP, document parsing, and LLM-powered workflows in production. "
            "Fine-tune or serve open-weight models, design structured extraction pipelines, "
            "and benchmark accuracy and latency across real-world datasets."
        ),
    ),
    JobTemplate(
        template_id="data-analyst",
        name="Data Analyst (SQL / Python / BI)",
        category="AI & Data",
        title="Data Analyst",
        department="Analytics",
        employment_type="Full-time",
        location="Hybrid",
        min_experience_years=1.5,
        education="Bachelor's in Statistics, Economics, Data Science, or related field",
        required_skills=["SQL", "Python", "Pandas", "Excel", "Data Visualization", "Statistics"],
        preferred_skills=["Power BI", "Tableau", "dbt", "BigQuery", "A/B Testing"],
        description=(
            "Analyze product and business metrics to uncover actionable growth insights. "
            "Write complex SQL queries, automate reporting pipelines in Python, build executive dashboards, "
            "and partner with stakeholders on experiment design."
        ),
    ),
    JobTemplate(
        template_id="product-manager",
        name="Technical Product Manager",
        category="Product",
        title="Technical Product Manager",
        department="Product Management",
        employment_type="Full-time",
        location="Remote / Hybrid",
        min_experience_years=3.0,
        education="Bachelor's degree in Business, CS, Engineering, or equivalent",
        required_skills=["Product Strategy", "Roadmapping", "User Research", "Agile", "SQL", "Stakeholder Management"],
        preferred_skills=["A/B Testing", "Figma", "API Design", "B2B SaaS", "AI Products"],
        description=(
            "Own the product roadmap from discovery to launch. Conduct user interviews, write crisp PRDs, "
            "prioritize engineering backlogs, define success metrics, and drive cross-functional execution."
        ),
    ),
]


def _utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _database_url() -> str:
    if os.getenv("STORAGE_MODE", "").lower() == "json":
        return ""
    return os.getenv("DATABASE_URL", "").strip()


def storage_backend_info() -> str:
    return "neon-postgres" if _database_url() else "local-json"


def _default_seed_jobs() -> List[JobPost]:
    now = _utc_now()
    return [
        JobPost(
            id="job-fullstack-01",
            title="Full-Stack AI Product Engineer",
            department="Product Engineering",
            employment_type="Full-time",
            location="Remote / Hybrid",
            min_experience_years=2.0,
            education="Bachelor's in Computer Science or equivalent",
            required_skills=["Next.js", "React", "TypeScript", "Python", "FastAPI", "REST APIs", "SQL"],
            preferred_skills=["Tailwind CSS", "Docker", "Hugging Face", "LLMs", "ONNX"],
            description=(
                "We are looking for a Full-Stack AI Product Engineer to build intelligent document and workflow products. "
                "You will craft responsive Next.js + TypeScript interfaces, develop Python/FastAPI microservices, "
                "and integrate lightweight OCR and LLM scoring pipelines."
            ),
            template_used="fullstack-ts-py",
            created_at=now,
            updated_at=now,
        ),
        JobPost(
            id="job-backend-py-02",
            title="Senior Python Backend Engineer",
            department="Platform Engineering",
            employment_type="Full-time",
            location="Remote",
            min_experience_years=4.0,
            education="Bachelor's in Computer Science or related field",
            required_skills=["Python", "FastAPI", "PostgreSQL", "Docker", "REST APIs", "Git", "Pytest"],
            preferred_skills=["Redis", "Kubernetes", "AWS", "CI/CD"],
            description=(
                "Own high-throughput Python backend services, database performance tuning, API security, "
                "and automated CI/CD testing for our core recruiting platform."
            ),
            template_used="backend-python",
            created_at=now,
            updated_at=now,
        ),
    ]


def _ensure_data_dir() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)


def _read_local_jobs() -> List[JobPost]:
    if not JOBS_FILE.exists():
        return []
    raw = json.loads(JOBS_FILE.read_text(encoding="utf-8"))
    return [JobPost(**item) for item in raw]


def _read_local_results() -> List[ParseAndScoreResponse]:
    if not RESULTS_FILE.exists():
        return []
    raw = json.loads(RESULTS_FILE.read_text(encoding="utf-8"))
    return [ParseAndScoreResponse(**item) for item in raw]


def _write_jobs(jobs: List[JobPost]) -> None:
    _ensure_data_dir()
    JOBS_FILE.write_text(
        json.dumps([job.model_dump() for job in jobs], indent=2),
        encoding="utf-8",
    )


def _seed_initial_jobs_json() -> List[JobPost]:
    seed = _default_seed_jobs()
    _write_jobs(seed)
    return seed


def _row_to_job(row: dict) -> JobPost:
    created = row["created_at"]
    updated = row["updated_at"]
    return JobPost(
        id=row["id"],
        title=row["title"],
        department=row["department"],
        employment_type=row["employment_type"],
        location=row["location"],
        min_experience_years=float(row["min_experience_years"]),
        education=row["education"],
        required_skills=list(row["required_skills"] or []),
        preferred_skills=list(row["preferred_skills"] or []),
        description=row["description"],
        template_used=row.get("template_used"),
        created_at=created.isoformat() if isinstance(created, datetime) else str(created),
        updated_at=updated.isoformat() if isinstance(updated, datetime) else str(updated),
    )


def _row_to_result(row: dict) -> ParseAndScoreResponse:
    created = row["created_at"]
    return ParseAndScoreResponse(
        result_id=row["result_id"],
        job_id=row["job_id"],
        job_title=row["job_title"],
        filename=row["filename"],
        raw_text=row["raw_text"],
        parser_used=row["parser_used"],
        candidate=CandidateProfile(**row["candidate"]),
        scoring=ScoreBreakdown(**row["scoring"]),
        created_at=created.isoformat() if isinstance(created, datetime) else str(created),
    )


def _insert_job_row(cur: psycopg.Cursor, job: JobPost) -> None:
    cur.execute(
        """
        INSERT INTO jobs (
            id, title, department, employment_type, location,
            min_experience_years, education, required_skills, preferred_skills,
            description, template_used, created_at, updated_at
        ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
        ON CONFLICT (id) DO NOTHING
        """,
        (
            job.id,
            job.title,
            job.department,
            job.employment_type,
            job.location,
            job.min_experience_years,
            job.education,
            Jsonb(job.required_skills),
            Jsonb(job.preferred_skills),
            job.description,
            job.template_used,
            job.created_at,
            job.updated_at,
        ),
    )


def _insert_result_row(cur: psycopg.Cursor, item: ParseAndScoreResponse) -> None:
    cur.execute(
        """
        INSERT INTO results (
            result_id, job_id, job_title, filename, raw_text,
            parser_used, candidate, scoring, created_at
        ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s)
        ON CONFLICT (result_id) DO NOTHING
        """,
        (
            item.result_id,
            item.job_id,
            item.job_title,
            item.filename,
            item.raw_text,
            item.parser_used,
            Jsonb(item.candidate.model_dump()),
            Jsonb(item.scoring.model_dump()),
            item.created_at,
        ),
    )


def _ensure_db_initialized() -> None:
    global _DB_INITIALIZED
    db_url = _database_url()
    if not db_url or _DB_INITIALIZED:
        return

    with _DB_INIT_LOCK:
        if _DB_INITIALIZED:
            return
        with psycopg.connect(db_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS jobs (
                        id TEXT PRIMARY KEY,
                        title TEXT NOT NULL,
                        department TEXT NOT NULL DEFAULT 'Engineering',
                        employment_type TEXT NOT NULL DEFAULT 'Full-time',
                        location TEXT NOT NULL DEFAULT 'Remote / Hybrid',
                        min_experience_years DOUBLE PRECISION NOT NULL DEFAULT 0.0,
                        education TEXT NOT NULL DEFAULT '',
                        required_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
                        preferred_skills JSONB NOT NULL DEFAULT '[]'::jsonb,
                        description TEXT NOT NULL,
                        template_used TEXT,
                        created_at TIMESTAMPTZ NOT NULL,
                        updated_at TIMESTAMPTZ NOT NULL
                    )
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS assessment_submissions (
                        id TEXT PRIMARY KEY,
                        assessment_id TEXT NOT NULL,
                        assessment_title TEXT NOT NULL,
                        candidate_user_id TEXT NOT NULL,
                        candidate_name TEXT NOT NULL,
                        candidate_email TEXT NOT NULL,
                        job_id TEXT NOT NULL,
                        round_id TEXT NOT NULL,
                        pipeline_entry_id TEXT NOT NULL,
                        answers JSONB NOT NULL,
                        score_obtained INTEGER NOT NULL DEFAULT 0,
                        total_marks INTEGER NOT NULL DEFAULT 0,
                        passing_marks INTEGER NOT NULL DEFAULT 0,
                        passed BOOLEAN NOT NULL DEFAULT FALSE,
                        correct_count INTEGER NOT NULL DEFAULT 0,
                        total_questions INTEGER NOT NULL DEFAULT 0,
                        time_taken_seconds INTEGER NOT NULL DEFAULT 0,
                        submitted_at TIMESTAMPTZ NOT NULL
                    )
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS ai_interview_configs (
                        job_id TEXT PRIMARY KEY,
                        enabled BOOLEAN NOT NULL DEFAULT TRUE,
                        bot_persona TEXT NOT NULL DEFAULT 'Technical Screener',
                        difficulty TEXT NOT NULL DEFAULT 'Mid-Level',
                        num_questions INTEGER NOT NULL DEFAULT 5,
                        duration_minutes INTEGER NOT NULL DEFAULT 20,
                        passing_score INTEGER NOT NULL DEFAULT 70,
                        focus_areas JSONB NOT NULL DEFAULT '[]'::jsonb,
                        custom_instructions TEXT NOT NULL DEFAULT '',
                        updated_at TIMESTAMPTZ NOT NULL
                    )
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS ai_interview_sessions (
                        id TEXT PRIMARY KEY,
                        job_id TEXT NOT NULL,
                        job_title TEXT NOT NULL,
                        candidate_name TEXT NOT NULL,
                        candidate_email TEXT NOT NULL,
                        application_id TEXT,
                        resume_score INTEGER,
                        status TEXT NOT NULL DEFAULT 'invited',
                        ai_interview_score INTEGER,
                        recommendation TEXT NOT NULL DEFAULT 'Awaiting Response',
                        moved_to_round_2 BOOLEAN NOT NULL DEFAULT FALSE,
                        bot_persona TEXT NOT NULL DEFAULT 'Technical Screener',
                        difficulty TEXT NOT NULL DEFAULT 'Mid-Level',
                        duration_minutes INTEGER NOT NULL DEFAULT 20,
                        passing_score INTEGER NOT NULL DEFAULT 70,
                        focus_areas JSONB NOT NULL DEFAULT '[]'::jsonb,
                        questions JSONB NOT NULL DEFAULT '[]'::jsonb,
                        messages JSONB NOT NULL DEFAULT '[]'::jsonb,
                        current_question_index INTEGER NOT NULL DEFAULT 0,
                        evaluation JSONB,
                        invited_at TIMESTAMPTZ NOT NULL,
                        started_at TIMESTAMPTZ,
                        completed_at TIMESTAMPTZ,
                        updated_at TIMESTAMPTZ NOT NULL
                    )
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS app_settings (
                        key TEXT PRIMARY KEY,
                        value JSONB NOT NULL,
                        updated_at TIMESTAMPTZ NOT NULL
                    )
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS document_templates (
                        id TEXT PRIMARY KEY,
                        name TEXT NOT NULL,
                        category TEXT NOT NULL DEFAULT 'Offer Letter',
                        filename TEXT NOT NULL,
                        file_type TEXT NOT NULL,
                        detected_keys JSONB NOT NULL DEFAULT '[]'::jsonb,
                        extracted_text TEXT NOT NULL DEFAULT '',
                        file_bytes BYTEA,
                        created_by TEXT NOT NULL DEFAULT '',
                        created_at TIMESTAMPTZ NOT NULL,
                        updated_at TIMESTAMPTZ NOT NULL
                    )
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS results (
                        result_id TEXT PRIMARY KEY,
                        job_id TEXT NOT NULL,
                        job_title TEXT NOT NULL,
                        filename TEXT NOT NULL,
                        raw_text TEXT NOT NULL,
                        parser_used TEXT NOT NULL,
                        candidate JSONB NOT NULL,
                        scoring JSONB NOT NULL,
                        created_at TIMESTAMPTZ NOT NULL
                    )
                    """
                )
                cur.execute(
                    """
                    CREATE INDEX IF NOT EXISTS idx_results_job_created
                    ON results (job_id, created_at DESC)
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS applications (
                        id TEXT PRIMARY KEY,
                        job_id TEXT NOT NULL,
                        job_title TEXT NOT NULL,
                        full_name TEXT NOT NULL,
                        email TEXT NOT NULL,
                        phone TEXT NOT NULL,
                        location TEXT NOT NULL DEFAULT '',
                        experience_years DOUBLE PRECISION NOT NULL DEFAULT 0.0,
                        portfolio_url TEXT NOT NULL DEFAULT '',
                        cover_note TEXT NOT NULL DEFAULT '',
                        resume_filename TEXT NOT NULL,
                        resume_content_type TEXT NOT NULL DEFAULT 'application/octet-stream',
                        resume_bytes BYTEA NOT NULL,
                        match_score INTEGER,
                        verdict TEXT,
                        scoring_data JSONB,
                        extracted_text TEXT,
                        applicant_user_id TEXT NOT NULL DEFAULT '',
                        created_at TIMESTAMPTZ NOT NULL
                    )
                    """
                )
                cur.execute(
                    """
                    ALTER TABLE applications
                    ADD COLUMN IF NOT EXISTS applicant_user_id TEXT NOT NULL DEFAULT ''
                    """
                )
                cur.execute(
                    """
                    CREATE INDEX IF NOT EXISTS idx_applications_job_created
                    ON applications (job_id, created_at DESC)
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS users (
                        id TEXT PRIMARY KEY,
                        full_name TEXT NOT NULL,
                        email TEXT UNIQUE NOT NULL,
                        phone TEXT NOT NULL,
                        role TEXT NOT NULL CHECK (role IN ('recruiter', 'candidate')),
                        password_hash TEXT NOT NULL,
                        created_at TIMESTAMPTZ NOT NULL
                    )
                    """
                )
                cur.execute(
                    """
                    CREATE INDEX IF NOT EXISTS idx_users_email
                    ON users (email)
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS job_pipelines (
                        job_id TEXT PRIMARY KEY,
                        rounds JSONB NOT NULL,
                        updated_at TIMESTAMPTZ NOT NULL
                    )
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS pipeline_candidates (
                        id TEXT PRIMARY KEY,
                        job_id TEXT NOT NULL,
                        candidate_name TEXT NOT NULL,
                        email TEXT NOT NULL DEFAULT '',
                        phone TEXT NOT NULL DEFAULT '',
                        match_score INTEGER,
                        source TEXT NOT NULL DEFAULT 'screener',
                        source_id TEXT NOT NULL DEFAULT '',
                        current_round_id TEXT NOT NULL,
                        status TEXT NOT NULL DEFAULT 'in_progress',
                        scheduled_at TEXT NOT NULL DEFAULT '',
                        interviewer TEXT NOT NULL DEFAULT '',
                        meeting_link TEXT NOT NULL DEFAULT '',
                        notes TEXT NOT NULL DEFAULT '',
                        created_at TIMESTAMPTZ NOT NULL,
                        updated_at TIMESTAMPTZ NOT NULL
                    )
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS assessment_submissions (
                        id TEXT PRIMARY KEY,
                        assessment_id TEXT NOT NULL,
                        assessment_title TEXT NOT NULL,
                        candidate_user_id TEXT NOT NULL,
                        candidate_name TEXT NOT NULL,
                        candidate_email TEXT NOT NULL,
                        job_id TEXT NOT NULL,
                        round_id TEXT NOT NULL,
                        pipeline_entry_id TEXT NOT NULL,
                        answers JSONB NOT NULL,
                        score_obtained INTEGER NOT NULL DEFAULT 0,
                        total_marks INTEGER NOT NULL DEFAULT 0,
                        passing_marks INTEGER NOT NULL DEFAULT 0,
                        passed BOOLEAN NOT NULL DEFAULT FALSE,
                        correct_count INTEGER NOT NULL DEFAULT 0,
                        total_questions INTEGER NOT NULL DEFAULT 0,
                        time_taken_seconds INTEGER NOT NULL DEFAULT 0,
                        submitted_at TIMESTAMPTZ NOT NULL
                    )
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS ai_interview_configs (
                        job_id TEXT PRIMARY KEY,
                        enabled BOOLEAN NOT NULL DEFAULT TRUE,
                        bot_persona TEXT NOT NULL DEFAULT 'Technical Screener',
                        difficulty TEXT NOT NULL DEFAULT 'Mid-Level',
                        num_questions INTEGER NOT NULL DEFAULT 5,
                        duration_minutes INTEGER NOT NULL DEFAULT 20,
                        passing_score INTEGER NOT NULL DEFAULT 70,
                        focus_areas JSONB NOT NULL DEFAULT '[]'::jsonb,
                        custom_instructions TEXT NOT NULL DEFAULT '',
                        updated_at TIMESTAMPTZ NOT NULL
                    )
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS ai_interview_sessions (
                        id TEXT PRIMARY KEY,
                        job_id TEXT NOT NULL,
                        job_title TEXT NOT NULL,
                        candidate_name TEXT NOT NULL,
                        candidate_email TEXT NOT NULL,
                        application_id TEXT,
                        resume_score INTEGER,
                        status TEXT NOT NULL DEFAULT 'invited',
                        ai_interview_score INTEGER,
                        recommendation TEXT NOT NULL DEFAULT 'Awaiting Response',
                        moved_to_round_2 BOOLEAN NOT NULL DEFAULT FALSE,
                        bot_persona TEXT NOT NULL DEFAULT 'Technical Screener',
                        difficulty TEXT NOT NULL DEFAULT 'Mid-Level',
                        duration_minutes INTEGER NOT NULL DEFAULT 20,
                        passing_score INTEGER NOT NULL DEFAULT 70,
                        focus_areas JSONB NOT NULL DEFAULT '[]'::jsonb,
                        questions JSONB NOT NULL DEFAULT '[]'::jsonb,
                        messages JSONB NOT NULL DEFAULT '[]'::jsonb,
                        current_question_index INTEGER NOT NULL DEFAULT 0,
                        evaluation JSONB,
                        invited_at TIMESTAMPTZ NOT NULL,
                        started_at TIMESTAMPTZ,
                        completed_at TIMESTAMPTZ,
                        updated_at TIMESTAMPTZ NOT NULL
                    )
                    """
                )
                cur.execute(
                    """
                    CREATE INDEX IF NOT EXISTS idx_pipeline_candidates_job
                    ON pipeline_candidates (job_id, created_at DESC)
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS assessments (
                        id TEXT PRIMARY KEY,
                        title TEXT NOT NULL,
                        category TEXT NOT NULL DEFAULT 'Technical',
                        description TEXT NOT NULL DEFAULT '',
                        duration_minutes INTEGER NOT NULL DEFAULT 30,
                        passing_marks INTEGER NOT NULL DEFAULT 0,
                        total_marks INTEGER NOT NULL DEFAULT 0,
                        questions JSONB NOT NULL,
                        created_by TEXT NOT NULL DEFAULT '',
                        created_at TIMESTAMPTZ NOT NULL,
                        updated_at TIMESTAMPTZ NOT NULL
                    )
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS assessment_submissions (
                        id TEXT PRIMARY KEY,
                        assessment_id TEXT NOT NULL,
                        assessment_title TEXT NOT NULL,
                        candidate_user_id TEXT NOT NULL,
                        candidate_name TEXT NOT NULL,
                        candidate_email TEXT NOT NULL,
                        job_id TEXT NOT NULL,
                        round_id TEXT NOT NULL,
                        pipeline_entry_id TEXT NOT NULL,
                        answers JSONB NOT NULL,
                        score_obtained INTEGER NOT NULL DEFAULT 0,
                        total_marks INTEGER NOT NULL DEFAULT 0,
                        passing_marks INTEGER NOT NULL DEFAULT 0,
                        passed BOOLEAN NOT NULL DEFAULT FALSE,
                        correct_count INTEGER NOT NULL DEFAULT 0,
                        total_questions INTEGER NOT NULL DEFAULT 0,
                        time_taken_seconds INTEGER NOT NULL DEFAULT 0,
                        submitted_at TIMESTAMPTZ NOT NULL
                    )
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS ai_interview_configs (
                        job_id TEXT PRIMARY KEY,
                        enabled BOOLEAN NOT NULL DEFAULT TRUE,
                        bot_persona TEXT NOT NULL DEFAULT 'Technical Screener',
                        difficulty TEXT NOT NULL DEFAULT 'Mid-Level',
                        num_questions INTEGER NOT NULL DEFAULT 5,
                        duration_minutes INTEGER NOT NULL DEFAULT 20,
                        passing_score INTEGER NOT NULL DEFAULT 70,
                        focus_areas JSONB NOT NULL DEFAULT '[]'::jsonb,
                        custom_instructions TEXT NOT NULL DEFAULT '',
                        updated_at TIMESTAMPTZ NOT NULL
                    )
                    """
                )
                cur.execute(
                    """
                    CREATE TABLE IF NOT EXISTS ai_interview_sessions (
                        id TEXT PRIMARY KEY,
                        job_id TEXT NOT NULL,
                        job_title TEXT NOT NULL,
                        candidate_name TEXT NOT NULL,
                        candidate_email TEXT NOT NULL,
                        application_id TEXT,
                        resume_score INTEGER,
                        status TEXT NOT NULL DEFAULT 'invited',
                        ai_interview_score INTEGER,
                        recommendation TEXT NOT NULL DEFAULT 'Awaiting Response',
                        moved_to_round_2 BOOLEAN NOT NULL DEFAULT FALSE,
                        bot_persona TEXT NOT NULL DEFAULT 'Technical Screener',
                        difficulty TEXT NOT NULL DEFAULT 'Mid-Level',
                        duration_minutes INTEGER NOT NULL DEFAULT 20,
                        passing_score INTEGER NOT NULL DEFAULT 70,
                        focus_areas JSONB NOT NULL DEFAULT '[]'::jsonb,
                        questions JSONB NOT NULL DEFAULT '[]'::jsonb,
                        messages JSONB NOT NULL DEFAULT '[]'::jsonb,
                        current_question_index INTEGER NOT NULL DEFAULT 0,
                        evaluation JSONB,
                        invited_at TIMESTAMPTZ NOT NULL,
                        started_at TIMESTAMPTZ,
                        completed_at TIMESTAMPTZ,
                        updated_at TIMESTAMPTZ NOT NULL
                    )
                    """
                )

                cur.execute("SELECT COUNT(*) FROM jobs")
                job_count = cur.fetchone()[0]
                if job_count == 0:
                    existing_local_jobs = _read_local_jobs()
                    jobs_to_seed = existing_local_jobs or _default_seed_jobs()
                    for job in jobs_to_seed:
                        _insert_job_row(cur, job)

                cur.execute("SELECT COUNT(*) FROM results")
                result_count = cur.fetchone()[0]
                if result_count == 0:
                    for item in _read_local_results():
                        _insert_result_row(cur, item)
            conn.commit()
        _DB_INITIALIZED = True


def list_jobs() -> List[JobPost]:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT * FROM jobs ORDER BY created_at DESC")
                return [_row_to_job(row) for row in cur.fetchall()]

    _ensure_data_dir()
    if not JOBS_FILE.exists():
        return _seed_initial_jobs_json()
    return _read_local_jobs()


def get_job(job_id: str) -> Optional[JobPost]:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT * FROM jobs WHERE id = %s", (job_id,))
                row = cur.fetchone()
                return _row_to_job(row) if row else None

    for job in list_jobs():
        if job.id == job_id:
            return job
    return None


def create_job(payload: JobCreateRequest) -> JobPost:
    now = _utc_now()
    job = JobPost(
        id=f"job-{uuid.uuid4().hex[:8]}",
        **payload.model_dump(),
        created_at=now,
        updated_at=now,
    )
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url) as conn:
            with conn.cursor() as cur:
                _insert_job_row(cur, job)
            conn.commit()
        return job

    jobs = list_jobs()
    jobs.insert(0, job)
    _write_jobs(jobs)
    return job


def update_job(job_id: str, payload: JobUpdateRequest) -> Optional[JobPost]:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        now = _utc_now()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    UPDATE jobs
                    SET title = %s,
                        department = %s,
                        employment_type = %s,
                        location = %s,
                        min_experience_years = %s,
                        education = %s,
                        required_skills = %s,
                        preferred_skills = %s,
                        description = %s,
                        template_used = %s,
                        updated_at = %s
                    WHERE id = %s
                    RETURNING *
                    """,
                    (
                        payload.title,
                        payload.department,
                        payload.employment_type,
                        payload.location,
                        payload.min_experience_years,
                        payload.education,
                        Jsonb(payload.required_skills),
                        Jsonb(payload.preferred_skills),
                        payload.description,
                        payload.template_used,
                        now,
                        job_id,
                    ),
                )
                row = cur.fetchone()
            conn.commit()
            return _row_to_job(row) if row else None

    jobs = list_jobs()
    for idx, existing in enumerate(jobs):
        if existing.id == job_id:
            updated = JobPost(
                id=existing.id,
                **payload.model_dump(),
                created_at=existing.created_at,
                updated_at=_utc_now(),
            )
            jobs[idx] = updated
            _write_jobs(jobs)
            return updated
    return None


def delete_job(job_id: str) -> bool:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url) as conn:
            with conn.cursor() as cur:
                cur.execute("DELETE FROM jobs WHERE id = %s", (job_id,))
                deleted = cur.rowcount > 0
            conn.commit()
            return deleted

    jobs = list_jobs()
    remaining = [j for j in jobs if j.id != job_id]
    if len(remaining) == len(jobs):
        return False
    _write_jobs(remaining)
    return True


def list_results(job_id: Optional[str] = None) -> List[ParseAndScoreResponse]:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                if job_id:
                    cur.execute(
                        "SELECT * FROM results WHERE job_id = %s ORDER BY created_at DESC LIMIT 100",
                        (job_id,),
                    )
                else:
                    cur.execute(
                        "SELECT * FROM results ORDER BY created_at DESC LIMIT 100"
                    )
                return [_row_to_result(row) for row in cur.fetchall()]

    _ensure_data_dir()
    items = _read_local_results()
    if job_id:
        items = [item for item in items if item.job_id == job_id]
    return items


def save_result(result: ParseAndScoreResponse) -> None:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url) as conn:
            with conn.cursor() as cur:
                _insert_result_row(cur, result)
            conn.commit()
        return

    items = list_results()
    items.insert(0, result)
    trimmed = items[:100]
    _ensure_data_dir()
    RESULTS_FILE.write_text(
        json.dumps([item.model_dump() for item in trimmed], indent=2),
        encoding="utf-8",
    )


def _row_to_application(row: dict) -> ApplicationOut:
    created = row["created_at"]
    scoring_raw = row.get("scoring_data")
    return ApplicationOut(
        id=row["id"],
        job_id=row["job_id"],
        job_title=row["job_title"],
        full_name=row["full_name"],
        email=row["email"],
        phone=row["phone"],
        location=row.get("location") or "",
        experience_years=float(row.get("experience_years") or 0.0),
        portfolio_url=row.get("portfolio_url") or "",
        cover_note=row.get("cover_note") or "",
        resume_filename=row["resume_filename"],
        resume_content_type=row.get("resume_content_type") or "application/octet-stream",
        match_score=row.get("match_score"),
        verdict=row.get("verdict"),
        scoring_data=ScoreBreakdown(**scoring_raw) if scoring_raw else None,
        extracted_text=row.get("extracted_text"),
        applicant_user_id=row.get("applicant_user_id") or "",
        created_at=created.isoformat() if isinstance(created, datetime) else str(created),
    )


def _read_local_applications() -> List[ApplicationOut]:
    if not APPLICATIONS_FILE.exists():
        return []
    raw = json.loads(APPLICATIONS_FILE.read_text(encoding="utf-8"))
    return [ApplicationOut(**item) for item in raw]


def save_application(
    *,
    job: JobPost,
    full_name: str,
    email: str,
    phone: str,
    location: str,
    experience_years: float,
    portfolio_url: str,
    cover_note: str,
    resume_filename: str,
    resume_content_type: str,
    resume_bytes: bytes,
    scoring: Optional[ScoreBreakdown] = None,
    extracted_text: Optional[str] = None,
    applicant_user_id: str = "",
) -> ApplicationOut:
    app_id = f"app-{uuid.uuid4().hex[:8]}"
    now = _utc_now()
    record = ApplicationOut(
        id=app_id,
        job_id=job.id,
        job_title=job.title,
        full_name=full_name.strip(),
        email=email.strip(),
        phone=phone.strip(),
        location=location.strip(),
        experience_years=round(max(0.0, float(experience_years)), 1),
        portfolio_url=portfolio_url.strip(),
        cover_note=cover_note.strip(),
        resume_filename=resume_filename,
        resume_content_type=resume_content_type or "application/octet-stream",
        match_score=scoring.overall_score if scoring else None,
        verdict=scoring.verdict if scoring else None,
        scoring_data=scoring,
        extracted_text=extracted_text,
        applicant_user_id=applicant_user_id.strip(),
        created_at=now,
    )

    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO applications (
                        id, job_id, job_title, full_name, email, phone, location,
                        experience_years, portfolio_url, cover_note,
                        resume_filename, resume_content_type, resume_bytes,
                        match_score, verdict, scoring_data, extracted_text,
                        applicant_user_id, created_at
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        record.id,
                        record.job_id,
                        record.job_title,
                        record.full_name,
                        record.email,
                        record.phone,
                        record.location,
                        record.experience_years,
                        record.portfolio_url,
                        record.cover_note,
                        record.resume_filename,
                        record.resume_content_type,
                        resume_bytes,
                        record.match_score,
                        record.verdict,
                        Jsonb(scoring.model_dump()) if scoring else None,
                        extracted_text,
                        record.applicant_user_id,
                        record.created_at,
                    ),
                )
            conn.commit()
        return record

    _ensure_data_dir()
    RESUMES_DIR.mkdir(parents=True, exist_ok=True)
    safe_name = Path(resume_filename).name
    (RESUMES_DIR / f"{app_id}_{safe_name}").write_bytes(resume_bytes)

    items = _read_local_applications()
    items.insert(0, record)
    APPLICATIONS_FILE.write_text(
        json.dumps([item.model_dump() for item in items], indent=2),
        encoding="utf-8",
    )
    return record


def list_applications_for_job(job_id: str) -> List[ApplicationOut]:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id, job_id, job_title, full_name, email, phone, location,
                           experience_years, portfolio_url, cover_note,
                           resume_filename, resume_content_type,
                           match_score, verdict, scoring_data, extracted_text,
                           applicant_user_id, created_at
                    FROM applications
                    WHERE job_id = %s
                    ORDER BY created_at DESC
                    """,
                    (job_id,),
                )
                return [_row_to_application(row) for row in cur.fetchall()]

    return [item for item in _read_local_applications() if item.job_id == job_id]


def get_application_counts() -> Dict[str, int]:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT job_id, COUNT(*) FROM applications GROUP BY job_id"
                )
                return {str(row[0]): int(row[1]) for row in cur.fetchall()}

    counts: Dict[str, int] = {}
    for item in _read_local_applications():
        counts[item.job_id] = counts.get(item.job_id, 0) + 1
    return counts


def get_application_resume(app_id: str) -> Optional[Tuple[str, str, bytes]]:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT resume_filename, resume_content_type, resume_bytes FROM applications WHERE id = %s",
                    (app_id,),
                )
                row = cur.fetchone()
                if not row:
                    return None
                return (
                    row["resume_filename"],
                    row["resume_content_type"] or "application/octet-stream",
                    bytes(row["resume_bytes"]),
                )

    for item in _read_local_applications():
        if item.id == app_id:
            safe_name = Path(item.resume_filename).name
            path = RESUMES_DIR / f"{item.id}_{safe_name}"
            if path.exists():
                return item.resume_filename, item.resume_content_type, path.read_bytes()
    return None


def list_application_resumes_for_job(job_id: str) -> List[Tuple[str, str, bytes]]:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT full_name, resume_filename, resume_bytes
                    FROM applications
                    WHERE job_id = %s
                    ORDER BY created_at DESC
                    """,
                    (job_id,),
                )
                return [
                    (row["full_name"], row["resume_filename"], bytes(row["resume_bytes"]))
                    for row in cur.fetchall()
                ]

    out: List[Tuple[str, str, bytes]] = []
    for item in _read_local_applications():
        if item.job_id == job_id:
            safe_name = Path(item.resume_filename).name
            path = RESUMES_DIR / f"{item.id}_{safe_name}"
            if path.exists():
                out.append((item.full_name, item.resume_filename, path.read_bytes()))
    return out


def _row_to_user(row: dict) -> UserOut:
    created = row["created_at"]
    return UserOut(
        id=row["id"],
        full_name=row["full_name"],
        email=row["email"],
        phone=row["phone"],
        role=row["role"],
        created_at=created.isoformat() if isinstance(created, datetime) else str(created),
    )


def _read_local_users() -> List[dict]:
    if not USERS_FILE.exists():
        return []
    return json.loads(USERS_FILE.read_text(encoding="utf-8"))


def _write_local_users(users: List[dict]) -> None:
    _ensure_data_dir()
    USERS_FILE.write_text(json.dumps(users, indent=2), encoding="utf-8")


def create_user(
    *,
    full_name: str,
    email: str,
    phone: str,
    role: UserRole,
    password_hash: str,
) -> UserOut:
    clean_email = email.strip().lower()
    user = UserOut(
        id=f"usr-{uuid.uuid4().hex[:8]}",
        full_name=full_name.strip(),
        email=clean_email,
        phone=phone.strip(),
        role=role,
        created_at=_utc_now(),
    )

    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO users (id, full_name, email, phone, role, password_hash, created_at)
                    VALUES (%s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        user.id,
                        user.full_name,
                        user.email,
                        user.phone,
                        user.role,
                        password_hash,
                        user.created_at,
                    ),
                )
            conn.commit()
        return user

    users = _read_local_users()
    if any(u["email"] == clean_email for u in users):
        raise ValueError("Email already registered.")
    record = {**user.model_dump(), "password_hash": password_hash}
    users.append(record)
    _write_local_users(users)
    return user


def get_user_auth_by_email(email: str) -> Optional[Tuple[UserOut, str]]:
    clean_email = email.strip().lower()
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT * FROM users WHERE email = %s", (clean_email,))
                row = cur.fetchone()
                if not row:
                    return None
                return _row_to_user(row), str(row["password_hash"])

    for row in _read_local_users():
        if row["email"] == clean_email:
            return _row_to_user(row), str(row["password_hash"])
    return None


def get_user_by_id(user_id: str) -> Optional[UserOut]:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT * FROM users WHERE id = %s", (user_id,))
                row = cur.fetchone()
                return _row_to_user(row) if row else None

    for row in _read_local_users():
        if row["id"] == user_id:
            return _row_to_user(row)
    return None


def default_pipeline_rounds() -> List[PipelineRound]:
    return [
        PipelineRound(
            id="round-phone",
            title="Phone Screening",
            round_type="Phone Call",
            description="Initial 15-minute phone call to verify availability, communication, and role interest.",
        ),
        PipelineRound(
            id="round-tech-test",
            title="Technical Assessment",
            round_type="Technical Assessment",
            description="Hands-on coding or problem-solving assignment tailored to the role's core skills.",
        ),
        PipelineRound(
            id="round-virtual",
            title="Virtual Technical Interview",
            round_type="Virtual Interview",
            description="Live technical deep-dive covering architecture, past projects, and system skills.",
        ),
        PipelineRound(
            id="round-hr",
            title="HR & Final Offer",
            round_type="HR Round",
            description="Culture fit discussion, compensation alignment, and final offer approval.",
        ),
    ]


def _read_local_pipelines() -> Dict[str, List[dict]]:
    if not PIPELINES_FILE.exists():
        return {}
    return json.loads(PIPELINES_FILE.read_text(encoding="utf-8"))


def _write_local_pipelines(data: Dict[str, List[dict]]) -> None:
    _ensure_data_dir()
    PIPELINES_FILE.write_text(json.dumps(data, indent=2), encoding="utf-8")


def _read_local_pipeline_candidates() -> List[PipelineCandidateOut]:
    if not PIPELINE_CANDIDATES_FILE.exists():
        return []
    raw = json.loads(PIPELINE_CANDIDATES_FILE.read_text(encoding="utf-8"))
    return [PipelineCandidateOut(**item) for item in raw]


def _write_local_pipeline_candidates(items: List[PipelineCandidateOut]) -> None:
    _ensure_data_dir()
    PIPELINE_CANDIDATES_FILE.write_text(
        json.dumps([item.model_dump() for item in items], indent=2),
        encoding="utf-8",
    )


def _row_to_pipeline_candidate(row: dict) -> PipelineCandidateOut:
    created = row["created_at"]
    updated = row["updated_at"]
    return PipelineCandidateOut(
        id=row["id"],
        job_id=row["job_id"],
        candidate_name=row["candidate_name"],
        email=row.get("email") or "",
        phone=row.get("phone") or "",
        match_score=row.get("match_score"),
        source=row.get("source") or "screener",
        source_id=row.get("source_id") or "",
        current_round_id=row["current_round_id"],
        status=row.get("status") or "in_progress",
        scheduled_at=row.get("scheduled_at") or "",
        interviewer=row.get("interviewer") or "",
        meeting_link=row.get("meeting_link") or "",
        notes=row.get("notes") or "",
        created_at=created.isoformat() if isinstance(created, datetime) else str(created),
        updated_at=updated.isoformat() if isinstance(updated, datetime) else str(updated),
    )


def get_job_pipeline_rounds(job_id: str) -> List[PipelineRound]:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT rounds FROM job_pipelines WHERE job_id = %s",
                    (job_id,),
                )
                row = cur.fetchone()
                if row and row.get("rounds"):
                    return [PipelineRound(**r) for r in row["rounds"]]
                seeded = default_pipeline_rounds()
                cur.execute(
                    """
                    INSERT INTO job_pipelines (job_id, rounds, updated_at)
                    VALUES (%s, %s, %s)
                    ON CONFLICT (job_id) DO NOTHING
                    """,
                    (job_id, Jsonb([r.model_dump() for r in seeded]), _utc_now()),
                )
            conn.commit()
        return seeded

    all_pipelines = _read_local_pipelines()
    if job_id in all_pipelines and all_pipelines[job_id]:
        return [PipelineRound(**r) for r in all_pipelines[job_id]]
    seeded = default_pipeline_rounds()
    all_pipelines[job_id] = [r.model_dump() for r in seeded]
    _write_local_pipelines(all_pipelines)
    return seeded


def save_job_pipeline_rounds(job_id: str, rounds: List[PipelineRound]) -> List[PipelineRound]:
    cleaned: List[PipelineRound] = []
    seen_ids = set()
    for r in rounds:
        rid = (r.id or f"round-{uuid.uuid4().hex[:6]}").strip()
        if rid in seen_ids:
            rid = f"round-{uuid.uuid4().hex[:6]}"
        seen_ids.add(rid)
        asmt_id = (r.assessment_id or "").strip()
        asmt_title = (r.assessment_title or "").strip()
        if asmt_id and not asmt_title:
            asmt_obj = get_assessment(asmt_id)
            if asmt_obj:
                asmt_title = asmt_obj.title
        cleaned.append(
            PipelineRound(
                id=rid,
                title=r.title.strip(),
                round_type=r.round_type.strip() or "Interview",
                description=r.description.strip(),
                assessment_id=asmt_id,
                assessment_title=asmt_title if asmt_id else "",
            )
        )

    valid_ids = {r.id for r in cleaned}
    first_round_id = cleaned[0].id
    now = _utc_now()

    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO job_pipelines (job_id, rounds, updated_at)
                    VALUES (%s, %s, %s)
                    ON CONFLICT (job_id) DO UPDATE
                    SET rounds = EXCLUDED.rounds, updated_at = EXCLUDED.updated_at
                    """,
                    (job_id, Jsonb([r.model_dump() for r in cleaned]), now),
                )
                # Ensure any candidate sitting in a deleted round moves safely to Round 1
                cur.execute(
                    """
                    UPDATE pipeline_candidates
                    SET current_round_id = %s, updated_at = %s
                    WHERE job_id = %s AND NOT (current_round_id = ANY(%s))
                    """,
                    (first_round_id, now, job_id, list(valid_ids)),
                )
            conn.commit()
        return cleaned

    all_pipelines = _read_local_pipelines()
    all_pipelines[job_id] = [r.model_dump() for r in cleaned]
    _write_local_pipelines(all_pipelines)

    candidates = _read_local_pipeline_candidates()
    changed = False
    for c in candidates:
        if c.job_id == job_id and c.current_round_id not in valid_ids:
            c.current_round_id = first_round_id
            c.updated_at = now
            changed = True
    if changed:
        _write_local_pipeline_candidates(candidates)
    return cleaned


def list_pipeline_candidates(job_id: str) -> List[PipelineCandidateOut]:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT * FROM pipeline_candidates WHERE job_id = %s ORDER BY created_at DESC",
                    (job_id,),
                )
                return [_row_to_pipeline_candidate(row) for row in cur.fetchall()]

    return [c for c in _read_local_pipeline_candidates() if c.job_id == job_id]


def proceed_candidate_to_pipeline(
    job_id: str,
    payload: ProceedCandidateRequest,
) -> PipelineCandidateOut:
    rounds = get_job_pipeline_rounds(job_id)
    first_round_id = rounds[0].id
    now = _utc_now()
    clean_source_id = payload.source_id.strip()
    clean_email = payload.email.strip().lower()

    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                if clean_source_id:
                    cur.execute(
                        "SELECT * FROM pipeline_candidates WHERE job_id = %s AND source_id = %s",
                        (job_id, clean_source_id),
                    )
                    existing = cur.fetchone()
                    if existing:
                        return _row_to_pipeline_candidate(existing)
                elif clean_email:
                    cur.execute(
                        "SELECT * FROM pipeline_candidates WHERE job_id = %s AND LOWER(email) = %s",
                        (job_id, clean_email),
                    )
                    existing = cur.fetchone()
                    if existing:
                        return _row_to_pipeline_candidate(existing)

                entry = PipelineCandidateOut(
                    id=f"plc-{uuid.uuid4().hex[:8]}",
                    job_id=job_id,
                    candidate_name=payload.candidate_name.strip(),
                    email=payload.email.strip(),
                    phone=payload.phone.strip(),
                    match_score=payload.match_score,
                    source=payload.source.strip() or "screener",
                    source_id=clean_source_id,
                    current_round_id=first_round_id,
                    status="in_progress",
                    created_at=now,
                    updated_at=now,
                )
                cur.execute(
                    """
                    INSERT INTO pipeline_candidates (
                        id, job_id, candidate_name, email, phone, match_score,
                        source, source_id, current_round_id, status,
                        scheduled_at, interviewer, meeting_link, notes, created_at, updated_at
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        entry.id,
                        entry.job_id,
                        entry.candidate_name,
                        entry.email,
                        entry.phone,
                        entry.match_score,
                        entry.source,
                        entry.source_id,
                        entry.current_round_id,
                        entry.status,
                        entry.scheduled_at,
                        entry.interviewer,
                        entry.meeting_link,
                        entry.notes,
                        entry.created_at,
                        entry.updated_at,
                    ),
                )
            conn.commit()
        return entry

    items = _read_local_pipeline_candidates()
    for item in items:
        if item.job_id == job_id and (
            (clean_source_id and item.source_id == clean_source_id)
            or (clean_email and item.email.strip().lower() == clean_email)
        ):
            return item

    entry = PipelineCandidateOut(
        id=f"plc-{uuid.uuid4().hex[:8]}",
        job_id=job_id,
        candidate_name=payload.candidate_name.strip(),
        email=payload.email.strip(),
        phone=payload.phone.strip(),
        match_score=payload.match_score,
        source=payload.source.strip() or "screener",
        source_id=clean_source_id,
        current_round_id=first_round_id,
        status="in_progress",
        created_at=now,
        updated_at=now,
    )
    items.insert(0, entry)
    _write_local_pipeline_candidates(items)
    return entry


def get_pipeline_candidate(entry_id: str) -> Optional[PipelineCandidateOut]:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT * FROM pipeline_candidates WHERE id = %s",
                    (entry_id,),
                )
                row = cur.fetchone()
                return _row_to_pipeline_candidate(row) if row else None
    for item in _read_local_pipeline_candidates():
        if item.id == entry_id:
            return item
    return None


def update_pipeline_candidate(
    entry_id: str,
    payload: PipelineCandidateUpdateRequest,
) -> Optional[PipelineCandidateOut]:
    now = _utc_now()
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT * FROM pipeline_candidates WHERE id = %s",
                    (entry_id,),
                )
                row = cur.fetchone()
                if not row:
                    return None
                existing = _row_to_pipeline_candidate(row)
                next_round = payload.current_round_id if payload.current_round_id is not None else existing.current_round_id
                next_status = payload.status if payload.status is not None else existing.status
                next_sched = payload.scheduled_at if payload.scheduled_at is not None else existing.scheduled_at
                next_interviewer = payload.interviewer if payload.interviewer is not None else existing.interviewer
                next_link = payload.meeting_link if payload.meeting_link is not None else existing.meeting_link
                next_notes = payload.notes if payload.notes is not None else existing.notes

                cur.execute(
                    """
                    UPDATE pipeline_candidates
                    SET current_round_id = %s,
                        status = %s,
                        scheduled_at = %s,
                        interviewer = %s,
                        meeting_link = %s,
                        notes = %s,
                        updated_at = %s
                    WHERE id = %s
                    RETURNING *
                    """,
                    (
                        next_round,
                        next_status,
                        next_sched,
                        next_interviewer,
                        next_link,
                        next_notes,
                        now,
                        entry_id,
                    ),
                )
                updated_row = cur.fetchone()
            conn.commit()
            return _row_to_pipeline_candidate(updated_row) if updated_row else None

    items = _read_local_pipeline_candidates()
    for idx, existing in enumerate(items):
        if existing.id == entry_id:
            updated = PipelineCandidateOut(
                id=existing.id,
                job_id=existing.job_id,
                candidate_name=existing.candidate_name,
                email=existing.email,
                phone=existing.phone,
                match_score=existing.match_score,
                source=existing.source,
                source_id=existing.source_id,
                current_round_id=payload.current_round_id if payload.current_round_id is not None else existing.current_round_id,
                status=payload.status if payload.status is not None else existing.status,
                scheduled_at=payload.scheduled_at if payload.scheduled_at is not None else existing.scheduled_at,
                interviewer=payload.interviewer if payload.interviewer is not None else existing.interviewer,
                meeting_link=payload.meeting_link if payload.meeting_link is not None else existing.meeting_link,
                notes=payload.notes if payload.notes is not None else existing.notes,
                created_at=existing.created_at,
                updated_at=now,
            )
            items[idx] = updated
            _write_local_pipeline_candidates(items)
            return updated
    return None


def delete_pipeline_candidate(entry_id: str) -> bool:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "DELETE FROM pipeline_candidates WHERE id = %s",
                    (entry_id,),
                )
                deleted = cur.rowcount > 0
            conn.commit()
            return deleted

    items = _read_local_pipeline_candidates()
    remaining = [item for item in items if item.id != entry_id]
    if len(remaining) == len(items):
        return False
    _write_local_pipeline_candidates(remaining)
    return True


def list_candidate_application_history(user: UserOut) -> List[CandidateApplicationTrackingOut]:
    clean_user_email = user.email.strip().lower()
    apps: List[ApplicationOut] = []
    pipeline_entries: List[PipelineCandidateOut] = []

    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id, job_id, job_title, full_name, email, phone, location,
                           experience_years, portfolio_url, cover_note,
                           resume_filename, resume_content_type,
                           match_score, verdict, scoring_data, extracted_text,
                           applicant_user_id, created_at
                    FROM applications
                    WHERE applicant_user_id = %s OR LOWER(email) = %s
                    ORDER BY created_at DESC
                    """,
                    (user.id, clean_user_email),
                )
                apps = [_row_to_application(row) for row in cur.fetchall()]
                if apps:
                    app_ids = [a.id for a in apps]
                    app_emails = list({clean_user_email, *(a.email.strip().lower() for a in apps if a.email.strip())})
                    cur.execute(
                        """
                        SELECT * FROM pipeline_candidates
                        WHERE source_id = ANY(%s) OR LOWER(email) = ANY(%s)
                        ORDER BY updated_at DESC
                        """,
                        (app_ids, app_emails),
                    )
                    pipeline_entries = [_row_to_pipeline_candidate(row) for row in cur.fetchall()]
    else:
        all_apps = _read_local_applications()
        apps = [
            a
            for a in all_apps
            if a.applicant_user_id == user.id or a.email.strip().lower() == clean_user_email
        ]
        pipeline_entries = _read_local_pipeline_candidates()

    if not apps:
        return []

    jobs_by_id = {j.id: j for j in list_jobs()}
    rounds_cache: Dict[str, List[PipelineRound]] = {}
    out: List[CandidateApplicationTrackingOut] = []

    for app in apps:
        job_meta = jobs_by_id.get(app.job_id)

        app_email = app.email.strip().lower()
        matched_pipe: Optional[PipelineCandidateOut] = None
        for entry in pipeline_entries:
            if entry.job_id != app.job_id:
                continue
            if entry.source_id and entry.source_id == app.id:
                matched_pipe = entry
                break
        if matched_pipe is None:
            for entry in pipeline_entries:
                if entry.job_id != app.job_id:
                    continue
                entry_email = entry.email.strip().lower()
                if entry_email and (entry_email == app_email or entry_email == clean_user_email):
                    matched_pipe = entry
                    break

        visible_rounds: List[PipelineRound] = []
        current_round_title: Optional[str] = None
        if matched_pipe is not None:
            if app.job_id not in rounds_cache:
                rounds_cache[app.job_id] = get_job_pipeline_rounds(app.job_id)
            visible_rounds = rounds_cache[app.job_id]
            round_lookup = {r.id: r.title for r in visible_rounds}
            current_round_title = round_lookup.get(matched_pipe.current_round_id)

        out.append(
            CandidateApplicationTrackingOut(
                application_id=app.id,
                job_id=app.job_id,
                job_title=job_meta.title if job_meta else app.job_title,
                department=job_meta.department if job_meta else "",
                location=job_meta.location if job_meta else app.location,
                employment_type=job_meta.employment_type if job_meta else "",
                full_name=app.full_name,
                email=app.email,
                resume_filename=app.resume_filename,
                applied_at=app.created_at,
                stage_status=matched_pipe.status if matched_pipe else "applied",
                rounds=visible_rounds,
                current_round_id=matched_pipe.current_round_id if matched_pipe else None,
                current_round_title=current_round_title,
                scheduled_at=matched_pipe.scheduled_at if matched_pipe else "",
                interviewer=matched_pipe.interviewer if matched_pipe else "",
                meeting_link=matched_pipe.meeting_link if matched_pipe else "",
                pipeline_updated_at=matched_pipe.updated_at if matched_pipe else None,
            )
        )

    return out


def _normalize_assessment_questions(
    raw_questions: List[AssessmentQuestion],
) -> Tuple[List[AssessmentQuestion], int]:
    cleaned: List[AssessmentQuestion] = []
    total_marks = 0
    for idx, q in enumerate(raw_questions):
        prompt = q.prompt.strip()
        if not prompt:
            raise ValueError(f"Question {idx + 1} prompt cannot be empty.")

        options = [opt.strip() for opt in q.options if opt and opt.strip()]
        if len(options) < 2:
            raise ValueError(f"Question {idx + 1} must have at least 2 non-empty options.")

        unique_correct = sorted({int(c) for c in q.correct_options if 0 <= int(c) < len(options)})
        if not unique_correct:
            raise ValueError(f"Question {idx + 1} must select at least 1 valid correct option.")
        if q.question_type == "single_choice" and len(unique_correct) > 1:
            raise ValueError(
                f"Question {idx + 1} is Single Choice and can only have 1 correct option."
            )

        marks = max(1, int(q.marks))
        total_marks += marks
        cleaned.append(
            AssessmentQuestion(
                id=q.id.strip() or f"q-{uuid.uuid4().hex[:8]}",
                prompt=prompt,
                question_type=q.question_type,
                options=options,
                correct_options=unique_correct,
                marks=marks,
            )
        )
    return cleaned, total_marks


def _row_to_assessment(row: dict) -> AssessmentOut:
    created = row["created_at"]
    updated = row["updated_at"]
    questions = [AssessmentQuestion(**q) for q in (row.get("questions") or [])]
    return AssessmentOut(
        id=row["id"],
        title=row["title"],
        category=row.get("category") or "Technical",
        description=row.get("description") or "",
        duration_minutes=int(row.get("duration_minutes") or 30),
        passing_marks=int(row.get("passing_marks") or 0),
        total_marks=int(row.get("total_marks") or sum(q.marks for q in questions)),
        questions=questions,
        created_by=row.get("created_by") or "",
        created_at=created.isoformat() if isinstance(created, datetime) else str(created),
        updated_at=updated.isoformat() if isinstance(updated, datetime) else str(updated),
    )


def _read_local_assessments() -> List[AssessmentOut]:
    if not ASSESSMENTS_FILE.exists():
        return []
    raw = json.loads(ASSESSMENTS_FILE.read_text(encoding="utf-8"))
    return [AssessmentOut(**item) for item in raw]


def _write_local_assessments(items: List[AssessmentOut]) -> None:
    _ensure_data_dir()
    ASSESSMENTS_FILE.write_text(
        json.dumps([item.model_dump() for item in items], indent=2),
        encoding="utf-8",
    )


def list_assessments() -> List[AssessmentOut]:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT * FROM assessments ORDER BY updated_at DESC"
                )
                return [_row_to_assessment(row) for row in cur.fetchall()]
    return _read_local_assessments()


def get_assessment(assessment_id: str) -> Optional[AssessmentOut]:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT * FROM assessments WHERE id = %s",
                    (assessment_id,),
                )
                row = cur.fetchone()
                return _row_to_assessment(row) if row else None
    for item in _read_local_assessments():
        if item.id == assessment_id:
            return item
    return None


def create_assessment(
    payload: AssessmentCreateRequest,
    created_by: str = "",
) -> AssessmentOut:
    questions, total_marks = _normalize_assessment_questions(payload.questions)
    passing_marks = max(0, int(payload.passing_marks))
    now = _utc_now()
    record = AssessmentOut(
        id=f"asmt-{uuid.uuid4().hex[:8]}",
        title=payload.title.strip(),
        category=payload.category.strip() or "Technical",
        description=payload.description.strip(),
        duration_minutes=int(payload.duration_minutes),
        passing_marks=passing_marks,
        total_marks=total_marks,
        questions=questions,
        created_by=created_by.strip(),
        created_at=now,
        updated_at=now,
    )

    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO assessments (
                        id, title, category, description, duration_minutes,
                        passing_marks, total_marks, questions, created_by,
                        created_at, updated_at
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        record.id,
                        record.title,
                        record.category,
                        record.description,
                        record.duration_minutes,
                        record.passing_marks,
                        record.total_marks,
                        Jsonb([q.model_dump() for q in record.questions]),
                        record.created_by,
                        record.created_at,
                        record.updated_at,
                    ),
                )
            conn.commit()
        return record

    items = _read_local_assessments()
    items.insert(0, record)
    _write_local_assessments(items)
    return record


def update_assessment(
    assessment_id: str,
    payload: AssessmentUpdateRequest,
) -> Optional[AssessmentOut]:
    existing = get_assessment(assessment_id)
    if not existing:
        return None

    next_questions = existing.questions
    next_total_marks = existing.total_marks
    if payload.questions is not None:
        next_questions, next_total_marks = _normalize_assessment_questions(
            payload.questions
        )

    raw_passing = (
        int(payload.passing_marks)
        if payload.passing_marks is not None
        else existing.passing_marks
    )
    next_passing = max(0, raw_passing)
    now = _utc_now()

    updated = AssessmentOut(
        id=existing.id,
        title=payload.title.strip() if payload.title is not None else existing.title,
        category=payload.category.strip() if payload.category is not None else existing.category,
        description=payload.description.strip() if payload.description is not None else existing.description,
        duration_minutes=int(payload.duration_minutes) if payload.duration_minutes is not None else existing.duration_minutes,
        passing_marks=next_passing,
        total_marks=next_total_marks,
        questions=next_questions,
        created_by=existing.created_by,
        created_at=existing.created_at,
        updated_at=now,
    )

    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    UPDATE assessments
                    SET title = %s,
                        category = %s,
                        description = %s,
                        duration_minutes = %s,
                        passing_marks = %s,
                        total_marks = %s,
                        questions = %s,
                        updated_at = %s
                    WHERE id = %s
                    """,
                    (
                        updated.title,
                        updated.category,
                        updated.description,
                        updated.duration_minutes,
                        updated.passing_marks,
                        updated.total_marks,
                        Jsonb([q.model_dump() for q in updated.questions]),
                        updated.updated_at,
                        assessment_id,
                    ),
                )
            conn.commit()
        return updated

    items = _read_local_assessments()
    for i, item in enumerate(items):
        if item.id == assessment_id:
            items[i] = updated
            break
    _write_local_assessments(items)
    return updated


def delete_assessment(assessment_id: str) -> bool:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "DELETE FROM assessments WHERE id = %s",
                    (assessment_id,),
                )
                deleted = cur.rowcount > 0
            conn.commit()
            return deleted

    items = _read_local_assessments()
    remaining = [item for item in items if item.id != assessment_id]
    if len(remaining) == len(items):
        return False
    _write_local_assessments(remaining)
    return True


def list_candidate_assigned_assessments(
    user: UserOut,
) -> List[CandidateAssignedAssessmentOut]:
    clean_user_email = user.email.strip().lower()
    pipeline_entries: List[PipelineCandidateOut] = []

    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id, email FROM applications
                    WHERE applicant_user_id = %s OR LOWER(email) = %s
                    """,
                    (user.id, clean_user_email),
                )
                app_rows = cur.fetchall()
                app_ids = [r["id"] for r in app_rows]
                emails = list(
                    {
                        clean_user_email,
                        *(
                            str(r["email"]).strip().lower()
                            for r in app_rows
                            if r.get("email")
                        ),
                    }
                )
                if app_ids:
                    cur.execute(
                        """
                        SELECT * FROM pipeline_candidates
                        WHERE status = 'in_progress'
                          AND (source_id = ANY(%s) OR LOWER(email) = ANY(%s))
                        ORDER BY updated_at DESC
                        """,
                        (app_ids, emails),
                    )
                else:
                    cur.execute(
                        """
                        SELECT * FROM pipeline_candidates
                        WHERE status = 'in_progress'
                          AND LOWER(email) = ANY(%s)
                        ORDER BY updated_at DESC
                        """,
                        (emails,),
                    )
                pipeline_entries = [
                    _row_to_pipeline_candidate(row) for row in cur.fetchall()
                ]
    else:
        local_apps = [
            a
            for a in _read_local_applications()
            if a.applicant_user_id == user.id
            or a.email.strip().lower() == clean_user_email
        ]
        app_ids = {a.id for a in local_apps}
        emails = {
            clean_user_email,
            *(a.email.strip().lower() for a in local_apps if a.email.strip()),
        }
        for entry in _read_local_pipeline_candidates():
            if entry.status != "in_progress":
                continue
            if (entry.source_id and entry.source_id in app_ids) or (
                entry.email.strip().lower() in emails
            ):
                pipeline_entries.append(entry)

    if not pipeline_entries:
        return []

    jobs_by_id = {j.id: j for j in list_jobs()}
    rounds_cache: Dict[str, List[PipelineRound]] = {}
    asmt_cache: Dict[str, Optional[AssessmentOut]] = {}
    seen_keys = set()
    assigned: List[CandidateAssignedAssessmentOut] = []

    for entry in pipeline_entries:
        if entry.job_id not in rounds_cache:
            rounds_cache[entry.job_id] = get_job_pipeline_rounds(entry.job_id)
        rounds = rounds_cache[entry.job_id]
        current_round = next(
            (r for r in rounds if r.id == entry.current_round_id), None
        )
        if not current_round or not current_round.assessment_id:
            continue

        asmt_id = current_round.assessment_id
        dedupe_key = (entry.id, asmt_id)
        if dedupe_key in seen_keys:
            continue
        seen_keys.add(dedupe_key)

        if asmt_id not in asmt_cache:
            asmt_cache[asmt_id] = get_assessment(asmt_id)
        asmt = asmt_cache[asmt_id]
        if not asmt:
            continue

        existing_sub = _get_submission_for_attempt(entry.id, asmt.id)
        job_meta = jobs_by_id.get(entry.job_id)
        assigned.append(
            CandidateAssignedAssessmentOut(
                assessment_id=asmt.id,
                assessment_title=asmt.title,
                description=asmt.description,
                duration_minutes=asmt.duration_minutes,
                passing_marks=asmt.passing_marks,
                total_marks=asmt.total_marks,
                question_count=len(asmt.questions),
                job_id=entry.job_id,
                job_title=job_meta.title if job_meta else entry.job_id,
                department=job_meta.department if job_meta else "",
                round_id=current_round.id,
                round_title=current_round.title,
                round_type=current_round.round_type,
                pipeline_entry_id=entry.id,
                scheduled_at=entry.scheduled_at,
                status="completed" if existing_sub else "pending",
                score_obtained=existing_sub.score_obtained if existing_sub else None,
                passed=existing_sub.passed if existing_sub else None,
            )
        )

    return assigned


def _read_local_submissions() -> List[dict]:
    if not ASSESSMENT_SUBMISSIONS_FILE.exists():
        return []
    return json.loads(ASSESSMENT_SUBMISSIONS_FILE.read_text(encoding="utf-8"))


def _write_local_submissions(items: List[dict]) -> None:
    _ensure_data_dir()
    ASSESSMENT_SUBMISSIONS_FILE.write_text(
        json.dumps(items, indent=2),
        encoding="utf-8",
    )


def _get_submission_for_attempt(
    pipeline_entry_id: str,
    assessment_id: str,
) -> Optional[AssessmentSubmitResultOut]:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id, assessment_id, assessment_title, score_obtained,
                           total_marks, passing_marks, passed, correct_count,
                           total_questions, time_taken_seconds, submitted_at
                    FROM assessment_submissions
                    WHERE pipeline_entry_id = %s AND assessment_id = %s
                    ORDER BY submitted_at DESC
                    LIMIT 1
                    """,
                    (pipeline_entry_id, assessment_id),
                )
                row = cur.fetchone()
                if not row:
                    return None
                sub_at = row["submitted_at"]
                return AssessmentSubmitResultOut(
                    submission_id=row["id"],
                    assessment_id=row["assessment_id"],
                    assessment_title=row["assessment_title"],
                    score_obtained=int(row["score_obtained"]),
                    total_marks=int(row["total_marks"]),
                    passing_marks=int(row["passing_marks"]),
                    passed=bool(row["passed"]),
                    correct_count=int(row["correct_count"]),
                    total_questions=int(row["total_questions"]),
                    time_taken_seconds=int(row["time_taken_seconds"]),
                    submitted_at=sub_at.isoformat() if isinstance(sub_at, datetime) else str(sub_at),
                )

    for item in _read_local_submissions():
        if (
            item.get("pipeline_entry_id") == pipeline_entry_id
            and item.get("assessment_id") == assessment_id
        ):
            return AssessmentSubmitResultOut(
                submission_id=item["id"],
                assessment_id=item["assessment_id"],
                assessment_title=item["assessment_title"],
                score_obtained=int(item["score_obtained"]),
                total_marks=int(item["total_marks"]),
                passing_marks=int(item["passing_marks"]),
                passed=bool(item["passed"]),
                correct_count=int(item["correct_count"]),
                total_questions=int(item["total_questions"]),
                time_taken_seconds=int(item.get("time_taken_seconds") or 0),
                submitted_at=str(item["submitted_at"]),
            )
    return None


def get_candidate_assessment_paper(
    assessment_id: str,
    user: UserOut,
) -> Tuple[Optional[CandidateAssessmentAttemptPaperOut], Optional[str]]:
    assigned = list_candidate_assigned_assessments(user)
    match = next((a for a in assigned if a.assessment_id == assessment_id), None)
    if not match:
        return None, "not_found"
    if match.status == "completed":
        return None, "already_completed"

    asmt = get_assessment(assessment_id)
    if not asmt or not asmt.questions:
        return None, "no_questions"

    safe_questions = [
        CandidateQuestionOut(
            id=q.id,
            prompt=q.prompt,
            question_type=q.question_type,
            options=list(q.options),
            marks=q.marks,
        )
        for q in asmt.questions
    ]
    return (
        CandidateAssessmentAttemptPaperOut(
            assessment_id=asmt.id,
            assessment_title=asmt.title,
            description=asmt.description,
            duration_minutes=asmt.duration_minutes,
            passing_marks=asmt.passing_marks,
            total_marks=asmt.total_marks,
            job_id=match.job_id,
            job_title=match.job_title,
            round_id=match.round_id,
            round_title=match.round_title,
            pipeline_entry_id=match.pipeline_entry_id,
            questions=safe_questions,
        ),
        None,
    )


def submit_candidate_assessment(
    assessment_id: str,
    user: UserOut,
    payload: AssessmentSubmitRequest,
) -> Tuple[Optional[AssessmentSubmitResultOut], Optional[str]]:
    assigned = list_candidate_assigned_assessments(user)
    match = next((a for a in assigned if a.assessment_id == assessment_id), None)
    if not match:
        return None, "not_found"
    if match.status == "completed":
        existing_sub = _get_submission_for_attempt(match.pipeline_entry_id, assessment_id)
        return existing_sub, "already_completed"

    asmt = get_assessment(assessment_id)
    if not asmt:
        return None, "not_found"

    answer_map = {
        a.question_id: sorted({int(idx) for idx in a.selected_options})
        for a in payload.answers
    }
    score_obtained = 0
    correct_count = 0
    for q in asmt.questions:
        selected = answer_map.get(q.id, [])
        if selected == sorted(q.correct_options):
            score_obtained += q.marks
            correct_count += 1

    passed = score_obtained >= asmt.passing_marks
    now = _utc_now()
    sub_id = f"sub-{uuid.uuid4().hex[:8]}"
    answers_dump = [a.model_dump() for a in payload.answers]

    result = AssessmentSubmitResultOut(
        submission_id=sub_id,
        assessment_id=asmt.id,
        assessment_title=asmt.title,
        score_obtained=score_obtained,
        total_marks=asmt.total_marks,
        passing_marks=asmt.passing_marks,
        passed=passed,
        correct_count=correct_count,
        total_questions=len(asmt.questions),
        time_taken_seconds=int(payload.time_taken_seconds),
        submitted_at=now,
    )

    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO assessment_submissions (
                        id, assessment_id, assessment_title,
                        candidate_user_id, candidate_name, candidate_email,
                        job_id, round_id, pipeline_entry_id, answers,
                        score_obtained, total_marks, passing_marks, passed,
                        correct_count, total_questions, time_taken_seconds,
                        submitted_at
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        sub_id,
                        asmt.id,
                        asmt.title,
                        user.id,
                        user.full_name,
                        user.email,
                        match.job_id,
                        match.round_id,
                        match.pipeline_entry_id,
                        Jsonb(answers_dump),
                        score_obtained,
                        asmt.total_marks,
                        asmt.passing_marks,
                        passed,
                        correct_count,
                        len(asmt.questions),
                        int(payload.time_taken_seconds),
                        now,
                    ),
                )
            conn.commit()
    else:
        items = _read_local_submissions()
        items.insert(
            0,
            {
                "id": sub_id,
                "assessment_id": asmt.id,
                "assessment_title": asmt.title,
                "candidate_user_id": user.id,
                "candidate_name": user.full_name,
                "candidate_email": user.email,
                "job_id": match.job_id,
                "round_id": match.round_id,
                "pipeline_entry_id": match.pipeline_entry_id,
                "answers": answers_dump,
                "score_obtained": score_obtained,
                "total_marks": asmt.total_marks,
                "passing_marks": asmt.passing_marks,
                "passed": passed,
                "correct_count": correct_count,
                "total_questions": len(asmt.questions),
                "time_taken_seconds": int(payload.time_taken_seconds),
                "submitted_at": now,
            },
        )
        _write_local_submissions(items)

    # Append score summary to pipeline candidate notes so recruiter sees it on the board
    status_label = "Passed" if passed else "Completed"
    note_line = f'Assessment "{asmt.title}": {score_obtained}/{asmt.total_marks} ({status_label})'
    update_pipeline_candidate(
        match.pipeline_entry_id,
        PipelineCandidateUpdateRequest(notes=note_line),
    )

    return result, None


def delete_assessment_submissions(assessment_id: str) -> None:
    """Remove all submissions for an assessment (used during cleanup/tests)."""
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "DELETE FROM assessment_submissions WHERE assessment_id = %s",
                    (assessment_id,),
                )
            conn.commit()
        return

    items = [
        item for item in _read_local_submissions()
        if item.get("assessment_id") != assessment_id
    ]
    _write_local_submissions(items)


def _read_local_settings() -> Dict[str, dict]:
    if not SETTINGS_FILE.exists():
        return {}
    return json.loads(SETTINGS_FILE.read_text(encoding="utf-8"))


def _write_local_settings(data: Dict[str, dict]) -> None:
    _ensure_data_dir()
    SETTINGS_FILE.write_text(
        json.dumps(data, indent=2),
        encoding="utf-8",
    )


def get_email_settings_record() -> Tuple[bool, Optional[str]]:
    """Return (email_enabled, updated_at) from Neon Postgres or local settings.json."""
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT value, updated_at FROM app_settings WHERE key = %s",
                    ("email_notifications",),
                )
                row = cur.fetchone()
                if not row:
                    return False, None
                val = row["value"] or {}
                upd = row["updated_at"]
                upd_str = upd.isoformat() if isinstance(upd, datetime) else str(upd)
                return bool(val.get("email_enabled", False)), upd_str

    settings = _read_local_settings()
    entry = settings.get("email_notifications")
    if not isinstance(entry, dict):
        return False, None
    return bool(entry.get("email_enabled", False)), entry.get("updated_at")


def get_email_enabled() -> bool:
    enabled, _ = get_email_settings_record()
    return enabled


def set_email_enabled(enabled: bool) -> Tuple[bool, str]:
    now = datetime.now(timezone.utc).isoformat()
    payload = {"email_enabled": bool(enabled)}
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO app_settings (key, value, updated_at)
                    VALUES (%s, %s, %s)
                    ON CONFLICT (key) DO UPDATE SET
                        value = EXCLUDED.value,
                        updated_at = EXCLUDED.updated_at
                    """,
                    ("email_notifications", Jsonb(payload), now),
                )
            conn.commit()
        return bool(enabled), now

    settings = _read_local_settings()
    settings["email_notifications"] = {
        "email_enabled": bool(enabled),
        "updated_at": now,
    }
    _write_local_settings(settings)
    return bool(enabled), now


def _read_local_doc_templates() -> List[DocumentTemplateOut]:
    if not DOCUMENT_TEMPLATES_FILE.exists():
        return []
    raw = json.loads(DOCUMENT_TEMPLATES_FILE.read_text(encoding="utf-8"))
    return [DocumentTemplateOut(**item) for item in raw]


def _write_local_doc_templates(items: List[DocumentTemplateOut]) -> None:
    _ensure_data_dir()
    DOCUMENT_TEMPLATES_FILE.write_text(
        json.dumps([item.model_dump() for item in items], indent=2),
        encoding="utf-8",
    )


def _row_to_doc_template(row: dict) -> DocumentTemplateOut:
    created = row["created_at"]
    updated = row["updated_at"]
    return DocumentTemplateOut(
        id=row["id"],
        name=row["name"],
        category=row.get("category") or "Offer Letter",
        filename=row["filename"],
        file_type=row["file_type"],
        detected_keys=list(row.get("detected_keys") or []),
        extracted_text=row.get("extracted_text") or "",
        created_by=row.get("created_by") or "",
        created_at=created.isoformat() if isinstance(created, datetime) else str(created),
        updated_at=updated.isoformat() if isinstance(updated, datetime) else str(updated),
    )


def list_document_templates() -> List[DocumentTemplateOut]:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT id, name, category, filename, file_type, detected_keys,
                           extracted_text, created_by, created_at, updated_at
                    FROM document_templates
                    ORDER BY updated_at DESC
                    """
                )
                return [_row_to_doc_template(row) for row in cur.fetchall()]
    return _read_local_doc_templates()


def create_document_template(
    *,
    name: str,
    category: str,
    filename: str,
    file_type: str,
    detected_keys: List[str],
    extracted_text: str,
    file_bytes: bytes,
    created_by: str,
) -> DocumentTemplateOut:
    now = _utc_now()
    tpl_id = f"doc-{uuid.uuid4().hex[:8]}"
    record = DocumentTemplateOut(
        id=tpl_id,
        name=name.strip(),
        category=category.strip() or "Offer Letter",
        filename=filename.strip(),
        file_type=file_type,
        detected_keys=detected_keys,
        extracted_text=extracted_text,
        created_by=created_by.strip(),
        created_at=now,
        updated_at=now,
    )

    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO document_templates (
                        id, name, category, filename, file_type, detected_keys,
                        extracted_text, file_bytes, created_by, created_at, updated_at
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    """,
                    (
                        record.id,
                        record.name,
                        record.category,
                        record.filename,
                        record.file_type,
                        Jsonb(record.detected_keys),
                        record.extracted_text,
                        file_bytes,
                        record.created_by,
                        now,
                        now,
                    ),
                )
            conn.commit()
        return record

    _ensure_data_dir()
    DOCUMENT_FILES_DIR.mkdir(parents=True, exist_ok=True)
    (DOCUMENT_FILES_DIR / f"{tpl_id}.{file_type}").write_bytes(file_bytes)
    items = _read_local_doc_templates()
    items.insert(0, record)
    _write_local_doc_templates(items)
    return record


def get_document_template_with_bytes(
    template_id: str,
) -> Optional[Tuple[DocumentTemplateOut, bytes]]:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT * FROM document_templates WHERE id = %s",
                    (template_id,),
                )
                row = cur.fetchone()
                if not row:
                    return None
                raw = bytes(row.get("file_bytes") or b"")
                return _row_to_doc_template(row), raw

    for item in _read_local_doc_templates():
        if item.id == template_id:
            file_path = DOCUMENT_FILES_DIR / f"{item.id}.{item.file_type}"
            raw = file_path.read_bytes() if file_path.exists() else b""
            return item, raw
    return None


def delete_document_template(template_id: str) -> bool:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "DELETE FROM document_templates WHERE id = %s",
                    (template_id,),
                )
                deleted = cur.rowcount > 0
            conn.commit()
        return deleted

    items = _read_local_doc_templates()
    remaining = [item for item in items if item.id != template_id]
    if len(remaining) == len(items):
        return False
    for ext in ("docx", "pdf", "txt"):
        p = DOCUMENT_FILES_DIR / f"{template_id}.{ext}"
        if p.exists():
            p.unlink()
    _write_local_doc_templates(remaining)
    return True


def list_hired_candidates() -> List[HiredCandidateOption]:
    """Return all candidates marked 'hired' across job pipelines, enriched with job fields."""
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    SELECT pc.id AS pipeline_entry_id,
                           pc.candidate_name,
                           pc.email,
                           pc.phone,
                           pc.job_id,
                           pc.updated_at,
                           j.title AS job_title,
                           j.department,
                           j.location,
                           j.employment_type
                    FROM pipeline_candidates pc
                    LEFT JOIN jobs j ON j.id = pc.job_id
                    WHERE pc.status = 'hired'
                    ORDER BY pc.updated_at DESC
                    """
                )
                rows = cur.fetchall()
                out: List[HiredCandidateOption] = []
                for row in rows:
                    upd = row.get("updated_at")
                    out.append(
                        HiredCandidateOption(
                            pipeline_entry_id=row["pipeline_entry_id"],
                            candidate_name=row["candidate_name"],
                            email=row.get("email") or "",
                            phone=row.get("phone") or "",
                            job_id=row["job_id"],
                            job_title=row.get("job_title") or "Role",
                            department=row.get("department") or "",
                            location=row.get("location") or "",
                            employment_type=row.get("employment_type") or "",
                            updated_at=upd.isoformat() if isinstance(upd, datetime) else str(upd or ""),
                        )
                    )
                return out

    jobs_by_id = {j.id: j for j in list_jobs()}
    candidates = [
        c for c in _read_local_pipeline_candidates() if c.status == "hired"
    ]
    candidates.sort(key=lambda c: c.updated_at, reverse=True)
    out_local: List[HiredCandidateOption] = []
    for c in candidates:
        job = jobs_by_id.get(c.job_id)
        out_local.append(
            HiredCandidateOption(
                pipeline_entry_id=c.id,
                candidate_name=c.candidate_name,
                email=c.email,
                phone=c.phone,
                job_id=c.job_id,
                job_title=job.title if job else "Role",
                department=job.department if job else "",
                location=job.location if job else "",
                employment_type=job.employment_type if job else "",
                updated_at=c.updated_at,
            )
        )
    return out_local


# ---------------------------------------------------------------------------
# AI Interview Configs (per job position) & Sessions
# ---------------------------------------------------------------------------


def _default_ai_config_for_job(job: JobPost) -> AIInterviewConfigOut:
    return AIInterviewConfigOut(
        job_id=job.id,
        job_title=job.title,
        department=job.department,
        required_skills=list(job.required_skills),
        enabled=True,
        bot_persona="Technical Screener",
        difficulty="Senior" if "senior" in job.title.lower() or job.min_experience_years >= 4 else "Mid-Level",
        num_questions=5,
        duration_minutes=20,
        passing_score=70,
        focus_areas=list(job.required_skills[:5]),
        custom_instructions="",
        updated_at=job.updated_at,
    )


def _read_local_ai_configs() -> Dict[str, dict]:
    _ensure_data_dir()
    if not AI_INTERVIEW_CONFIGS_FILE.exists():
        return {}
    try:
        data = json.loads(AI_INTERVIEW_CONFIGS_FILE.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _write_local_ai_configs(configs: Dict[str, dict]) -> None:
    _ensure_data_dir()
    AI_INTERVIEW_CONFIGS_FILE.write_text(
        json.dumps(configs, indent=2), encoding="utf-8"
    )


def list_ai_interview_configs() -> List[AIInterviewConfigOut]:
    jobs = list_jobs()
    db_url = _database_url()
    saved_map: Dict[str, dict] = {}

    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT * FROM ai_interview_configs")
                for row in cur.fetchall():
                    upd = row.get("updated_at")
                    saved_map[row["job_id"]] = {
                        "enabled": bool(row.get("enabled", True)),
                        "bot_persona": row.get("bot_persona") or "Technical Screener",
                        "difficulty": row.get("difficulty") or "Mid-Level",
                        "num_questions": int(row.get("num_questions") or 5),
                        "duration_minutes": int(row.get("duration_minutes") or 20),
                        "passing_score": int(row.get("passing_score") or 70),
                        "focus_areas": list(row.get("focus_areas") or []),
                        "custom_instructions": row.get("custom_instructions") or "",
                        "updated_at": upd.isoformat() if isinstance(upd, datetime) else str(upd or ""),
                    }
    else:
        saved_map = _read_local_ai_configs()

    out: List[AIInterviewConfigOut] = []
    for job in jobs:
        base = _default_ai_config_for_job(job)
        if job.id in saved_map:
            cfg = saved_map[job.id]
            out.append(
                AIInterviewConfigOut(
                    job_id=job.id,
                    job_title=job.title,
                    department=job.department,
                    required_skills=list(job.required_skills),
                    enabled=bool(cfg.get("enabled", True)),
                    bot_persona=cfg.get("bot_persona") or base.bot_persona,
                    difficulty=cfg.get("difficulty") or base.difficulty,
                    num_questions=int(cfg.get("num_questions") or base.num_questions),
                    duration_minutes=int(cfg.get("duration_minutes") or base.duration_minutes),
                    passing_score=int(cfg.get("passing_score") if cfg.get("passing_score") is not None else base.passing_score),
                    focus_areas=list(cfg.get("focus_areas") or base.focus_areas),
                    custom_instructions=cfg.get("custom_instructions") or "",
                    updated_at=cfg.get("updated_at") or base.updated_at,
                )
            )
        else:
            out.append(base)
    return out


def get_ai_interview_config(job_id: str) -> Optional[AIInterviewConfigOut]:
    for cfg in list_ai_interview_configs():
        if cfg.job_id == job_id:
            return cfg
    return None


def upsert_ai_interview_config(
    job: JobPost, payload: AIInterviewConfigUpdateRequest
) -> AIInterviewConfigOut:
    now = datetime.now(timezone.utc).isoformat()
    focus = [s.strip() for s in payload.focus_areas if s.strip()]
    if not focus:
        focus = list(job.required_skills[:5])

    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO ai_interview_configs (
                        job_id, enabled, bot_persona, difficulty, num_questions,
                        duration_minutes, passing_score, focus_areas, custom_instructions, updated_at
                    ) VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                    ON CONFLICT (job_id) DO UPDATE SET
                        enabled = EXCLUDED.enabled,
                        bot_persona = EXCLUDED.bot_persona,
                        difficulty = EXCLUDED.difficulty,
                        num_questions = EXCLUDED.num_questions,
                        duration_minutes = EXCLUDED.duration_minutes,
                        passing_score = EXCLUDED.passing_score,
                        focus_areas = EXCLUDED.focus_areas,
                        custom_instructions = EXCLUDED.custom_instructions,
                        updated_at = EXCLUDED.updated_at
                    """,
                    (
                        job.id,
                        payload.enabled,
                        payload.bot_persona.strip() or "Technical Screener",
                        payload.difficulty,
                        payload.num_questions,
                        payload.duration_minutes,
                        payload.passing_score,
                        Jsonb(focus),
                        payload.custom_instructions.strip(),
                        now,
                    ),
                )
    else:
        configs = _read_local_ai_configs()
        configs[job.id] = {
            "enabled": payload.enabled,
            "bot_persona": payload.bot_persona.strip() or "Technical Screener",
            "difficulty": payload.difficulty,
            "num_questions": payload.num_questions,
            "duration_minutes": payload.duration_minutes,
            "passing_score": payload.passing_score,
            "focus_areas": focus,
            "custom_instructions": payload.custom_instructions.strip(),
            "updated_at": now,
        }
        _write_local_ai_configs(configs)

    return AIInterviewConfigOut(
        job_id=job.id,
        job_title=job.title,
        department=job.department,
        required_skills=list(job.required_skills),
        enabled=payload.enabled,
        bot_persona=payload.bot_persona.strip() or "Technical Screener",
        difficulty=payload.difficulty,
        num_questions=payload.num_questions,
        duration_minutes=payload.duration_minutes,
        passing_score=payload.passing_score,
        focus_areas=focus,
        custom_instructions=payload.custom_instructions.strip(),
        updated_at=now,
    )


def _read_local_ai_sessions() -> List[AIInterviewSessionOut]:
    _ensure_data_dir()
    if not AI_INTERVIEW_SESSIONS_FILE.exists():
        return []
    try:
        raw = json.loads(AI_INTERVIEW_SESSIONS_FILE.read_text(encoding="utf-8"))
        return [AIInterviewSessionOut(**item) for item in raw]
    except Exception:
        return []


def _write_local_ai_sessions(sessions: List[AIInterviewSessionOut]) -> None:
    _ensure_data_dir()
    AI_INTERVIEW_SESSIONS_FILE.write_text(
        json.dumps([s.model_dump() for s in sessions], indent=2),
        encoding="utf-8",
    )


def _row_to_ai_session(row: dict) -> AIInterviewSessionOut:
    def _iso(val: object) -> Optional[str]:
        if val is None:
            return None
        return val.isoformat() if isinstance(val, datetime) else str(val)

    eval_raw = row.get("evaluation")
    return AIInterviewSessionOut(
        id=row["id"],
        job_id=row["job_id"],
        job_title=row["job_title"],
        candidate_name=row["candidate_name"],
        candidate_email=row["candidate_email"],
        application_id=row.get("application_id"),
        resume_score=row.get("resume_score"),
        status=row.get("status") or "invited",
        ai_interview_score=row.get("ai_interview_score"),
        recommendation=row.get("recommendation") or "Awaiting Response",
        moved_to_round_2=bool(row.get("moved_to_round_2", False)),
        bot_persona=row.get("bot_persona") or "Technical Screener",
        difficulty=row.get("difficulty") or "Mid-Level",
        duration_minutes=int(row.get("duration_minutes") or 20),
        passing_score=int(row.get("passing_score") or 70),
        focus_areas=list(row.get("focus_areas") or []),
        questions=[AIInterviewQuestion(**q) for q in (row.get("questions") or [])],
        messages=[AIInterviewMessage(**m) for m in (row.get("messages") or [])],
        current_question_index=int(row.get("current_question_index") or 0),
        evaluation=AIInterviewEvaluation(**eval_raw) if eval_raw else None,
        invited_at=_iso(row.get("invited_at")) or "",
        started_at=_iso(row.get("started_at")),
        completed_at=_iso(row.get("completed_at")),
        updated_at=_iso(row.get("updated_at")) or "",
    )


def list_ai_interview_sessions(
    job_id: Optional[str] = None, status: Optional[str] = None
) -> List[AIInterviewSessionOut]:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT * FROM ai_interview_sessions ORDER BY invited_at DESC"
                )
                sessions = [_row_to_ai_session(r) for r in cur.fetchall()]
    else:
        sessions = _read_local_ai_sessions()
        sessions.sort(key=lambda s: s.invited_at, reverse=True)

    if job_id:
        sessions = [s for s in sessions if s.job_id == job_id]
    if status:
        sessions = [s for s in sessions if s.status == status]
    return sessions


def get_ai_interview_session(session_id: str) -> Optional[AIInterviewSessionOut]:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url, row_factory=dict_row) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "SELECT * FROM ai_interview_sessions WHERE id = %s",
                    (session_id,),
                )
                row = cur.fetchone()
                return _row_to_ai_session(row) if row else None
    for s in _read_local_ai_sessions():
        if s.id == session_id:
            return s
    return None


def save_ai_interview_session(session: AIInterviewSessionOut) -> AIInterviewSessionOut:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO ai_interview_sessions (
                        id, job_id, job_title, candidate_name, candidate_email,
                        application_id, resume_score, status, ai_interview_score,
                        recommendation, moved_to_round_2, bot_persona, difficulty,
                        duration_minutes, passing_score, focus_areas, questions,
                        messages, current_question_index, evaluation,
                        invited_at, started_at, completed_at, updated_at
                    ) VALUES (
                        %s, %s, %s, %s, %s,
                        %s, %s, %s, %s,
                        %s, %s, %s, %s,
                        %s, %s, %s, %s,
                        %s, %s, %s,
                        %s, %s, %s, %s
                    )
                    ON CONFLICT (id) DO UPDATE SET
                        status = EXCLUDED.status,
                        ai_interview_score = EXCLUDED.ai_interview_score,
                        recommendation = EXCLUDED.recommendation,
                        moved_to_round_2 = EXCLUDED.moved_to_round_2,
                        questions = EXCLUDED.questions,
                        messages = EXCLUDED.messages,
                        current_question_index = EXCLUDED.current_question_index,
                        evaluation = EXCLUDED.evaluation,
                        started_at = EXCLUDED.started_at,
                        completed_at = EXCLUDED.completed_at,
                        updated_at = EXCLUDED.updated_at
                    """,
                    (
                        session.id,
                        session.job_id,
                        session.job_title,
                        session.candidate_name,
                        session.candidate_email,
                        session.application_id,
                        session.resume_score,
                        session.status,
                        session.ai_interview_score,
                        session.recommendation,
                        session.moved_to_round_2,
                        session.bot_persona,
                        session.difficulty,
                        session.duration_minutes,
                        session.passing_score,
                        Jsonb(session.focus_areas),
                        Jsonb([q.model_dump() for q in session.questions]),
                        Jsonb([m.model_dump() for m in session.messages]),
                        session.current_question_index,
                        Jsonb(session.evaluation.model_dump()) if session.evaluation else None,
                        session.invited_at,
                        session.started_at,
                        session.completed_at,
                        session.updated_at,
                    ),
                )
        return session

    sessions = _read_local_ai_sessions()
    updated = False
    for idx, existing in enumerate(sessions):
        if existing.id == session.id:
            sessions[idx] = session
            updated = True
            break
    if not updated:
        sessions.insert(0, session)
    _write_local_ai_sessions(sessions)
    return session


def delete_ai_interview_session(session_id: str) -> bool:
    db_url = _database_url()
    if db_url:
        _ensure_db_initialized()
        with psycopg.connect(db_url) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "DELETE FROM ai_interview_sessions WHERE id = %s",
                    (session_id,),
                )
                return cur.rowcount > 0

    sessions = _read_local_ai_sessions()
    filtered = [s for s in sessions if s.id != session_id]
    if len(filtered) == len(sessions):
        return False
    _write_local_ai_sessions(filtered)
    return True

