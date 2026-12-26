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
  assessment_id?: string;
  assessment_title?: string;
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
  notify_candidate?: boolean;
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

export type QuestionType = "single_choice" | "multiple_choice";

export interface AssessmentQuestion {
  id: string;
  prompt: string;
  question_type: QuestionType;
  options: string[];
  correct_options: number[];
  marks: number;
}

export interface AssessmentPayload {
  title: string;
  category: string;
  description: string;
  duration_minutes: number;
  passing_marks: number;
  questions: AssessmentQuestion[];
}

export interface AssessmentOut extends AssessmentPayload {
  id: string;
  total_marks: number;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export type AIGenerateQuestionType =
  | "single_choice"
  | "multiple_choice"
  | "mixed";

export interface AssessmentGeneratePayload {
  prompt: string;
  num_questions: number;
  question_type: AIGenerateQuestionType;
  marks_per_question: number;
}

export interface AssessmentGenerateResponse {
  assessment: AssessmentOut;
  added_question_ids: string[];
  generator_used: string;
}

export interface CandidateAssignedAssessment {
  assessment_id: string;
  assessment_title: string;
  description: string;
  duration_minutes: number;
  passing_marks: number;
  total_marks: number;
  question_count: number;
  job_id: string;
  job_title: string;
  department: string;
  round_id: string;
  round_title: string;
  round_type: string;
  pipeline_entry_id: string;
  scheduled_at: string;
  status: string;
  score_obtained?: number | null;
  passed?: boolean | null;
}

export interface CandidateQuestion {
  id: string;
  prompt: string;
  question_type: QuestionType;
  options: string[];
  marks: number;
}

export interface CandidateAssessmentAttemptPaper {
  assessment_id: string;
  assessment_title: string;
  description: string;
  duration_minutes: number;
  passing_marks: number;
  total_marks: number;
  job_id: string;
  job_title: string;
  round_id: string;
  round_title: string;
  pipeline_entry_id: string;
  questions: CandidateQuestion[];
}

export interface AssessmentAnswerSubmission {
  question_id: string;
  selected_options: number[];
}

export interface AssessmentSubmitPayload {
  answers: AssessmentAnswerSubmission[];
  time_taken_seconds: number;
}

export interface AssessmentSubmitResult {
  submission_id: string;
  assessment_id: string;
  assessment_title: string;
  score_obtained: number;
  total_marks: number;
  passing_marks: number;
  passed: boolean;
  correct_count: number;
  total_questions: number;
  time_taken_seconds: number;
  submitted_at: string;
}

export interface EmailSettingsOut {
  email_enabled: boolean;
  smtp_configured: boolean;
  smtp_host: string;
  smtp_port: number;
  from_email: string;
  updated_at?: string | null;
}

export interface EmailTestResponse {
  sent: boolean;
  detail: string;
}

export interface DocumentSystemKey {
  key: string;
  token: string;
  label: string;
  source: string;
}

export interface HiredCandidateOption {
  pipeline_entry_id: string;
  candidate_name: string;
  email: string;
  phone: string;
  job_id: string;
  job_title: string;
  department: string;
  location: string;
  employment_type: string;
  updated_at: string;
}

export interface DocumentTemplateOut {
  id: string;
  name: string;
  category: string;
  filename: string;
  file_type: string;
  detected_keys: string[];
  extracted_text: string;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface DocumentGeneratePayload {
  pipeline_entry_id?: string | null;
  values: Record<string, string>;
}

export type AIInterviewDifficulty = "Junior" | "Mid-Level" | "Senior";
export type AIInterviewStatus = "invited" | "in_progress" | "completed";

export interface AIInterviewConfigOut {
  job_id: string;
  job_title: string;
  department: string;
  required_skills: string[];
  enabled: boolean;
  bot_persona: string;
  difficulty: AIInterviewDifficulty;
  num_questions: number;
  duration_minutes: number;
  passing_score: number;
  focus_areas: string[];
  custom_instructions: string;
  updated_at: string;
}

export interface AIInterviewConfigUpdatePayload {
  enabled: boolean;
  bot_persona: string;
  difficulty: AIInterviewDifficulty;
  num_questions: number;
  duration_minutes: number;
  passing_score: number;
  focus_areas: string[];
  custom_instructions: string;
}

export interface AIInterviewQuestion {
  id: string;
  prompt: string;
  topic: string;
  expected_points: string[];
}

export interface AIInterviewMessage {
  id: string;
  sender: "bot" | "candidate";
  content: string;
  question_id?: string | null;
  created_at: string;
}

export interface AIInterviewEvaluation {
  overall_score: number;
  technical_score: number;
  communication_score: number;
  problem_solving_score: number;
  recommendation: string;
  strengths: string[];
  gaps: string[];
  summary: string;
  engine_used: string;
}

export interface AIInterviewSessionOut {
  id: string;
  job_id: string;
  job_title: string;
  candidate_name: string;
  candidate_email: string;
  application_id?: string | null;
  resume_score?: number | null;
  status: AIInterviewStatus;
  ai_interview_score?: number | null;
  recommendation: string;
  moved_to_round_2: boolean;
  bot_persona: string;
  difficulty: AIInterviewDifficulty;
  duration_minutes: number;
  passing_score: number;
  focus_areas: string[];
  questions: AIInterviewQuestion[];
  messages: AIInterviewMessage[];
  current_question_index: number;
  evaluation?: AIInterviewEvaluation | null;
  invited_at: string;
  started_at?: string | null;
  completed_at?: string | null;
  updated_at: string;
}

export interface AIInterviewListResponse {
  invited_count: number;
  in_progress_count: number;
  completed_count: number;
  total_count: number;
  sessions: AIInterviewSessionOut[];
}

export interface AIInterviewCreatePayload {
  job_id: string;
  candidate_name: string;
  candidate_email: string;
  application_id?: string | null;
  resume_score?: number | null;
  resume_text?: string;
  custom_focus_areas?: string[];
  num_questions?: number;
  difficulty?: AIInterviewDifficulty;
}

export interface AIInterviewRoomOut {
  id: string;
  job_id: string;
  job_title: string;
  candidate_name: string;
  candidate_email: string;
  status: AIInterviewStatus;
  bot_persona: string;
  difficulty: AIInterviewDifficulty;
  duration_minutes: number;
  total_questions: number;
  current_question_index: number;
  current_question_prompt?: string | null;
  current_question_topic?: string | null;
  messages: AIInterviewMessage[];
  ai_interview_score?: number | null;
  recommendation?: string | null;
  evaluation?: AIInterviewEvaluation | null;
  started_at?: string | null;
  completed_at?: string | null;
}

