export interface JobTemplate {
  template_id: string;
  name: string;
  category: string;
  title: string;
  department: string;
  employment_type: string;
  location: string;
  min_experience_years: number;
  education: string;
  required_skills: string[];
  preferred_skills: string[];
  description: string;
}

export interface JobPayload {
  title: string;
  department: string;
  employment_type: string;
  location: string;
  min_experience_years: number;
  education: string;
  required_skills: string[];
  preferred_skills: string[];
  description: string;
  template_used?: string | null;
}

export interface JobPost extends JobPayload {
  id: string;
  created_at: string;
  updated_at: string;
}

export interface ExperienceEntry {
  role: string;
  company: string;
  duration: string;
  highlights: string[];
}

export interface EducationEntry {
  degree: string;
  institution: string;
  year: string;
}

export interface CandidateProfile {
  name: string;
  email?: string | null;
  phone?: string | null;
  location?: string | null;
  summary: string;
  total_experience_years: number;
  skills: string[];
  experience_entries: ExperienceEntry[];
  education_entries: EducationEntry[];
}

export interface ScoreBreakdown {
  overall_score: number;
  skills_score: number;
  experience_score: number;
  role_fit_score: number;
  verdict: string;
  matched_required_skills: string[];
  missing_required_skills: string[];
  matched_preferred_skills: string[];
  extra_skills: string[];
  strengths: string[];
  gaps: string[];
  recommendation: string;
  engine_used: string;
}

export interface ParseAndScoreResponse {
  result_id: string;
  job_id: string;
  job_title: string;
  filename: string;
  raw_text: string;
  parser_used: string;
  candidate: CandidateProfile;
  scoring: ScoreBreakdown;
  created_at: string;
}

export interface HealthResponse {
  status: string;
  ocria_nano_ready: boolean;
  local_parser: string;
  database?: string;
}

export interface KaggleHealthResponse {
  reachable: boolean;
  model?: string | null;
  detail: string;
}

export interface BulkRankedMatch {
  rank: number;
  result: ParseAndScoreResponse;
}

export interface BulkFailedFile {
  filename: string;
  error: string;
}

export interface BulkReportSummary {
  highest_score: number;
  average_score: number;
  strong_matches_count: number;
  top_candidate_name?: string | null;
  summary_text: string;
}

export interface BulkReportResponse {
  report_id: string;
  job_id: string;
  job_title: string;
  total_uploaded: number;
  total_scored: number;
  top_n: number;
  top_matches: BulkRankedMatch[];
  all_ranked: BulkRankedMatch[];
  failed_files: BulkFailedFile[];
  summary: BulkReportSummary;
  created_at: string;
}

export interface ApplicationOut {
  id: string;
  job_id: string;
  job_title: string;
  full_name: string;
  email: string;
  phone: string;
  location: string;
  experience_years: number;
  portfolio_url: string;
  cover_note: string;
  resume_filename: string;
  resume_content_type: string;
  match_score?: number | null;
  verdict?: string | null;
  scoring_data?: ScoreBreakdown | null;
  extracted_text?: string | null;
  created_at: string;
}

export interface ApplicationSubmitResponse {
  application: ApplicationOut;
  message: string;
}

export type UserRole = "recruiter" | "candidate";

export interface UserOut {
  id: string;
  full_name: string;
  email: string;
  phone: string;
  role: UserRole;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: UserOut;
}

export interface SignupPayload {
  full_name: string;
  email: string;
  phone: string;
  password: string;
  role: UserRole;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export type PipelineCandidateStatus = "in_progress" | "hired" | "rejected";

export interface PipelineRound {
  id: string;
  title: string;
  round_type: string;
  description: string;
}

export interface PipelineCandidateOut {
  id: string;
  job_id: string;
  candidate_name: string;
  email: string;
  phone: string;
  match_score?: number | null;
  source: string;
  source_id: string;
  current_round_id: string;
  status: PipelineCandidateStatus;
  scheduled_at: string;
  interviewer: string;
  meeting_link: string;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface JobPipelineResponse {
  job: JobPost;
  rounds: PipelineRound[];
  candidates: PipelineCandidateOut[];
}

export interface ProceedCandidatePayload {
  candidate_name: string;
  email?: string;
  phone?: string;
  match_score?: number | null;
  source?: string;
  source_id?: string;
}

export interface PipelineCandidateUpdatePayload {
  current_round_id?: string;
  status?: PipelineCandidateStatus;
  scheduled_at?: string;
  interviewer?: string;
  meeting_link?: string;
  notes?: string;
}

export type CandidateStageStatus = "applied" | "in_progress" | "hired" | "rejected";

export interface CandidateApplicationTracking {
  application_id: string;
  job_id: string;
  job_title: string;
  department: string;
  location: string;
  employment_type: string;
  full_name: string;
  email: string;
  resume_filename: string;
  applied_at: string;
  stage_status: CandidateStageStatus;
  rounds: PipelineRound[];
  current_round_id?: string | null;
  current_round_title?: string | null;
  scheduled_at: string;
  interviewer: string;
  meeting_link: string;
  pipeline_updated_at?: string | null;
}
