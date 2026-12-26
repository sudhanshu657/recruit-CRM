from typing import Dict, List, Literal, Optional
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
    assessment_id: str = Field(default="", max_length=64)
    assessment_title: str = Field(default="", max_length=160)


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
    notify_candidate: bool = False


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


QuestionType = Literal["single_choice", "multiple_choice"]


class AssessmentQuestion(BaseModel):
    id: str = ""
    prompt: str = Field(..., min_length=1, max_length=1000)
    question_type: QuestionType = "single_choice"
    options: List[str] = Field(..., min_length=2)
    correct_options: List[int] = Field(..., min_length=1)
    marks: int = Field(default=5, ge=1, le=1000)


class AssessmentCreateRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=160)
    category: str = Field(default="Technical", max_length=80)
    description: str = Field(default="", max_length=1000)
    duration_minutes: int = Field(default=30, ge=5, le=240)
    passing_marks: int = Field(default=0, ge=0, le=10000)
    questions: List[AssessmentQuestion] = Field(default_factory=list)


class AssessmentUpdateRequest(BaseModel):
    title: Optional[str] = Field(default=None, min_length=2, max_length=160)
    category: Optional[str] = Field(default=None, max_length=80)
    description: Optional[str] = Field(default=None, max_length=1000)
    duration_minutes: Optional[int] = Field(default=None, ge=5, le=240)
    passing_marks: Optional[int] = Field(default=None, ge=0, le=10000)
    questions: Optional[List[AssessmentQuestion]] = None


class AssessmentOut(BaseModel):
    id: str
    title: str
    category: str = "Technical"
    description: str = ""
    duration_minutes: int = 30
    passing_marks: int = 0
    total_marks: int = 0
    questions: List[AssessmentQuestion] = Field(default_factory=list)
    created_by: str = ""
    created_at: str
    updated_at: str


AIGenerateQuestionType = Literal["single_choice", "multiple_choice", "mixed"]


class AssessmentGenerateRequest(BaseModel):
    prompt: str = Field(..., min_length=2, max_length=1000)
    num_questions: int = Field(default=5, ge=1, le=20)
    question_type: AIGenerateQuestionType = "single_choice"
    marks_per_question: int = Field(default=1, ge=1, le=1000)


class AssessmentGenerateResponse(BaseModel):
    assessment: AssessmentOut
    added_question_ids: List[str] = Field(default_factory=list)
    generator_used: str = "built-in-ai"


class CandidateAssignedAssessmentOut(BaseModel):
    assessment_id: str
    assessment_title: str
    description: str = ""
    duration_minutes: int = 30
    passing_marks: int = 0
    total_marks: int = 0
    question_count: int = 0
    job_id: str
    job_title: str
    department: str = ""
    round_id: str
    round_title: str
    round_type: str = ""
    pipeline_entry_id: str
    scheduled_at: str = ""
    status: str = "pending"
    score_obtained: Optional[int] = None
    passed: Optional[bool] = None


class CandidateQuestionOut(BaseModel):
    id: str
    prompt: str
    question_type: QuestionType
    options: List[str] = Field(default_factory=list)
    marks: int = 1


class CandidateAssessmentAttemptPaperOut(BaseModel):
    assessment_id: str
    assessment_title: str
    description: str = ""
    duration_minutes: int = 30
    passing_marks: int = 0
    total_marks: int = 0
    job_id: str
    job_title: str
    round_id: str
    round_title: str
    pipeline_entry_id: str
    questions: List[CandidateQuestionOut] = Field(default_factory=list)


class AssessmentAnswerSubmission(BaseModel):
    question_id: str
    selected_options: List[int] = Field(default_factory=list)


class AssessmentSubmitRequest(BaseModel):
    answers: List[AssessmentAnswerSubmission] = Field(default_factory=list)
    time_taken_seconds: int = Field(default=0, ge=0, le=86400)


class AssessmentSubmitResultOut(BaseModel):
    submission_id: str
    assessment_id: str
    assessment_title: str
    score_obtained: int
    total_marks: int
    passing_marks: int
    passed: bool
    correct_count: int
    total_questions: int
    time_taken_seconds: int = 0
    submitted_at: str


class EmailSettingsOut(BaseModel):
    email_enabled: bool = False
    smtp_configured: bool = False
    smtp_host: str = ""
    smtp_port: int = 587
    from_email: str = ""
    updated_at: Optional[str] = None


class EmailSettingsUpdateRequest(BaseModel):
    email_enabled: bool


class EmailTestRequest(BaseModel):
    to_email: Optional[str] = None


class EmailTestResponse(BaseModel):
    sent: bool
    detail: str


class DocumentSystemKey(BaseModel):
    key: str
    token: str
    label: str
    source: str


class HiredCandidateOption(BaseModel):
    pipeline_entry_id: str
    candidate_name: str
    email: str = ""
    phone: str = ""
    job_id: str
    job_title: str
    department: str = ""
    location: str = ""
    employment_type: str = ""
    updated_at: str = ""


class DocumentTemplateOut(BaseModel):
    id: str
    name: str
    category: str = "Offer Letter"
    filename: str
    file_type: str
    detected_keys: List[str] = Field(default_factory=list)
    extracted_text: str = ""
    created_by: str = ""
    created_at: str
    updated_at: str


class DocumentGenerateRequest(BaseModel):
    pipeline_entry_id: Optional[str] = None
    values: Dict[str, str] = Field(default_factory=dict)


AIInterviewDifficulty = Literal["Junior", "Mid-Level", "Senior"]
AIInterviewStatus = Literal["invited", "in_progress", "completed"]


class AIInterviewConfigBase(BaseModel):
    enabled: bool = True
    bot_persona: str = Field(default="Technical Screener", max_length=100)
    difficulty: AIInterviewDifficulty = "Mid-Level"
    num_questions: int = Field(default=5, ge=2, le=12)
    duration_minutes: int = Field(default=20, ge=5, le=90)
    passing_score: int = Field(default=70, ge=0, le=100)
    focus_areas: List[str] = Field(default_factory=list)
    custom_instructions: str = Field(default="", max_length=1500)


class AIInterviewConfigUpdateRequest(AIInterviewConfigBase):
    pass


class AIInterviewConfigOut(AIInterviewConfigBase):
    job_id: str
    job_title: str
    department: str = ""
    required_skills: List[str] = Field(default_factory=list)
    updated_at: str = ""


class AIInterviewQuestion(BaseModel):
    id: str
    prompt: str
    topic: str = "General"
    expected_points: List[str] = Field(default_factory=list)


class AIInterviewMessage(BaseModel):
    id: str
    sender: Literal["bot", "candidate"]
    content: str
    question_id: Optional[str] = None
    created_at: str


class AIInterviewEvaluation(BaseModel):
    overall_score: int = Field(..., ge=0, le=100)
    technical_score: int = Field(..., ge=0, le=100)
    communication_score: int = Field(..., ge=0, le=100)
    problem_solving_score: int = Field(..., ge=0, le=100)
    recommendation: str
    strengths: List[str] = Field(default_factory=list)
    gaps: List[str] = Field(default_factory=list)
    summary: str = ""
    engine_used: str = "built-in-ai"


class AIInterviewCreateRequest(BaseModel):
    job_id: str
    candidate_name: str = Field(..., min_length=2, max_length=160)
    candidate_email: str = Field(..., min_length=3, max_length=200)
    application_id: Optional[str] = None
    resume_score: Optional[int] = Field(default=None, ge=0, le=100)
    resume_text: str = ""
    custom_focus_areas: Optional[List[str]] = None
    num_questions: Optional[int] = Field(default=None, ge=2, le=12)
    difficulty: Optional[AIInterviewDifficulty] = None


class AIInterviewAnswerRequest(BaseModel):
    answer: str = Field(..., min_length=1, max_length=5000)


class AIInterviewSessionOut(BaseModel):
    id: str
    job_id: str
    job_title: str
    candidate_name: str
    candidate_email: str
    application_id: Optional[str] = None
    resume_score: Optional[int] = None
    status: AIInterviewStatus = "invited"
    ai_interview_score: Optional[int] = None
    recommendation: str = "Awaiting Response"
    moved_to_round_2: bool = False
    bot_persona: str = "Technical Screener"
    difficulty: AIInterviewDifficulty = "Mid-Level"
    duration_minutes: int = 20
    passing_score: int = 70
    focus_areas: List[str] = Field(default_factory=list)
    questions: List[AIInterviewQuestion] = Field(default_factory=list)
    messages: List[AIInterviewMessage] = Field(default_factory=list)
    current_question_index: int = 0
    evaluation: Optional[AIInterviewEvaluation] = None
    invited_at: str
    started_at: Optional[str] = None
    completed_at: Optional[str] = None
    updated_at: str


class AIInterviewListResponse(BaseModel):
    invited_count: int = 0
    in_progress_count: int = 0
    completed_count: int = 0
    total_count: int = 0
    sessions: List[AIInterviewSessionOut] = Field(default_factory=list)


class AIInterviewRoomOut(BaseModel):
    id: str
    job_id: str
    job_title: str
    candidate_name: str
    candidate_email: str
    status: AIInterviewStatus
    bot_persona: str
    difficulty: AIInterviewDifficulty
    duration_minutes: int
    total_questions: int
    current_question_index: int
    current_question_prompt: Optional[str] = None
    current_question_topic: Optional[str] = None
    messages: List[AIInterviewMessage] = Field(default_factory=list)
    ai_interview_score: Optional[int] = None
    recommendation: Optional[str] = None
    evaluation: Optional[AIInterviewEvaluation] = None
    started_at: Optional[str] = None
    completed_at: Optional[str] = None

