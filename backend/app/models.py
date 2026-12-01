from typing import List, Optional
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
