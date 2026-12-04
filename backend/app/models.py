from typing import List, Literal, Optional
from pydantic import BaseModel, Field


class JobTemplate(BaseModel):
    template_id: str
    name: str
    category: str
    title: str
    department: str
    employment_type: str = "Full-time"
    location: str = "Remote / Hybrid"
    min_experience_years: float = 2.0
    education: str = "Bachelor's degree in Computer Science or equivalent"
    required_skills: List[str] = Field(default_factory=list)
    preferred_skills: List[str] = Field(default_factory=list)
    description: str


class JobBase(BaseModel):
    title: str = Field(..., min_length=2, max_length=160)
    department: str = Field(default="Engineering", max_length=100)
    employment_type: str = Field(default="Full-time", max_length=60)
    location: str = Field(default="Remote / Hybrid", max_length=120)
    min_experience_years: float = Field(default=0.0, ge=0.0, le=50.0)
    education: str = Field(default="", max_length=240)
    required_skills: List[str] = Field(default_factory=list)
    preferred_skills: List[str] = Field(default_factory=list)
    description: str = Field(..., min_length=10)
    template_used: Optional[str] = None


class JobCreateRequest(JobBase):
    pass


class JobUpdateRequest(JobBase):
    pass


class JobPost(JobBase):
    id: str
    created_at: str
    updated_at: str


class ExperienceEntry(BaseModel):
    role: str = ""
    company: str = ""
    duration: str = ""
    highlights: List[str] = Field(default_factory=list)


class EducationEntry(BaseModel):
    degree: str = ""
    institution: str = ""
    year: str = ""


class CandidateProfile(BaseModel):
    name: str = "Unknown Candidate"
    email: Optional[str] = None
    phone: Optional[str] = None
    location: Optional[str] = None
    summary: str = ""
    total_experience_years: float = 0.0
    skills: List[str] = Field(default_factory=list)
    experience_entries: List[ExperienceEntry] = Field(default_factory=list)
    education_entries: List[EducationEntry] = Field(default_factory=list)


class ScoreBreakdown(BaseModel):
    overall_score: int = Field(..., ge=0, le=100)
    skills_score: int = Field(..., ge=0, le=100)
    experience_score: int = Field(..., ge=0, le=100)
    role_fit_score: int = Field(..., ge=0, le=100)
    verdict: str
    matched_required_skills: List[str] = Field(default_factory=list)
    missing_required_skills: List[str] = Field(default_factory=list)
    matched_preferred_skills: List[str] = Field(default_factory=list)
    extra_skills: List[str] = Field(default_factory=list)
    strengths: List[str] = Field(default_factory=list)
    gaps: List[str] = Field(default_factory=list)
    recommendation: str = ""
    engine_used: str = "local"


class ParseAndScoreResponse(BaseModel):
    result_id: str
    job_id: str
    job_title: str
    filename: str
    raw_text: str
    parser_used: str
    candidate: CandidateProfile
    scoring: ScoreBreakdown
    created_at: str


class KaggleHealthRequest(BaseModel):
    kaggle_url: str


class KaggleHealthResponse(BaseModel):
    reachable: bool
    model: Optional[str] = None
    detail: str


class BulkRankedMatch(BaseModel):
    rank: int
    result: ParseAndScoreResponse


class BulkFailedFile(BaseModel):
    filename: str
    error: str


class BulkReportSummary(BaseModel):
    highest_score: int
    average_score: float
    strong_matches_count: int
    top_candidate_name: Optional[str] = None
    summary_text: str


class BulkReportResponse(BaseModel):
    report_id: str
    job_id: str
    job_title: str
    total_uploaded: int
    total_scored: int
    top_n: int
    top_matches: List[BulkRankedMatch] = Field(default_factory=list)
    all_ranked: List[BulkRankedMatch] = Field(default_factory=list)
    failed_files: List[BulkFailedFile] = Field(default_factory=list)
    summary: BulkReportSummary
    created_at: str


class ApplicationOut(BaseModel):
    id: str
    job_id: str
    job_title: str
    full_name: str
    email: str
    phone: str
    location: str = ""
    experience_years: float = 0.0
    portfolio_url: str = ""
    cover_note: str = ""
    resume_filename: str
    resume_content_type: str = "application/octet-stream"
    match_score: Optional[int] = None
    verdict: Optional[str] = None
    scoring_data: Optional[ScoreBreakdown] = None
    extracted_text: Optional[str] = None
    applicant_user_id: str = ""
    created_at: str


class ApplicationSubmitResponse(BaseModel):
    application: ApplicationOut
    message: str


UserRole = Literal["recruiter", "candidate"]


class SignupRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: str = Field(..., min_length=5, max_length=180)
    phone: str = Field(..., min_length=7, max_length=32)
    password: str = Field(..., min_length=6, max_length=128)
    role: UserRole


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=180)
    password: str = Field(..., min_length=1, max_length=128)


class UserOut(BaseModel):
    id: str
    full_name: str
    email: str
    phone: str
    role: UserRole
    created_at: str


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


PipelineCandidateStatus = Literal["in_progress", "hired", "rejected"]


class PipelineRound(BaseModel):
    id: str
    title: str = Field(..., min_length=1, max_length=100)
    round_type: str = Field(default="Interview", max_length=60)
    description: str = Field(default="", max_length=400)


class PipelineUpdateRequest(BaseModel):
    rounds: List[PipelineRound] = Field(..., min_length=1)


class ProceedCandidateRequest(BaseModel):
    candidate_name: str = Field(..., min_length=1, max_length=140)
    email: str = ""
    phone: str = ""
    match_score: Optional[int] = None
    source: str = "screener"
    source_id: str = ""


class PipelineCandidateOut(BaseModel):
    id: str
    job_id: str
    candidate_name: str
    email: str = ""
    phone: str = ""
    match_score: Optional[int] = None
    source: str = "screener"
    source_id: str = ""
    current_round_id: str
    status: PipelineCandidateStatus = "in_progress"
    scheduled_at: str = ""
    interviewer: str = ""
    meeting_link: str = ""
    notes: str = ""
    created_at: str
    updated_at: str


class PipelineCandidateUpdateRequest(BaseModel):
    current_round_id: Optional[str] = None
    status: Optional[PipelineCandidateStatus] = None
    scheduled_at: Optional[str] = None
    interviewer: Optional[str] = None
    meeting_link: Optional[str] = None
    notes: Optional[str] = None


class JobPipelineResponse(BaseModel):
    job: JobPost
    rounds: List[PipelineRound] = Field(default_factory=list)
    candidates: List[PipelineCandidateOut] = Field(default_factory=list)


CandidateStageStatus = Literal["applied", "in_progress", "hired", "rejected"]


class CandidateApplicationTrackingOut(BaseModel):
    application_id: str
    job_id: str
    job_title: str
    department: str = ""
    location: str = ""
    employment_type: str = ""
    full_name: str
    email: str
    resume_filename: str
    applied_at: str
    stage_status: CandidateStageStatus = "applied"
    rounds: List[PipelineRound] = Field(default_factory=list)
    current_round_id: Optional[str] = None
    current_round_title: Optional[str] = None
    scheduled_at: str = ""
    interviewer: str = ""
    meeting_link: str = ""
    pipeline_updated_at: Optional[str] = None
