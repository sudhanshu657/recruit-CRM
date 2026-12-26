import type {
  AIInterviewConfigOut,
  AIInterviewConfigUpdatePayload,
  AIInterviewCreatePayload,
  AIInterviewListResponse,
  AIInterviewRoomOut,
  AIInterviewSessionOut,
  ApplicationOut,
  ApplicationSubmitResponse,
  AssessmentGeneratePayload,
  AssessmentGenerateResponse,
  AssessmentOut,
  AssessmentPayload,
  AssessmentSubmitPayload,
  AssessmentSubmitResult,
  AuthResponse,
  BulkReportResponse,
  CandidateApplicationTracking,
  CandidateAssessmentAttemptPaper,
  CandidateAssignedAssessment,
  DocumentGeneratePayload,
  DocumentSystemKey,
  DocumentTemplateOut,
  EmailSettingsOut,
  EmailTestResponse,
  HealthResponse,
  HiredCandidateOption,
  JobPayload,
  JobPipelineResponse,
  JobPost,
  JobTemplate,
  KaggleHealthResponse,
  LoginPayload,
  ParseAndScoreResponse,
  PipelineCandidateOut,
  PipelineCandidateUpdatePayload,
  PipelineRound,
  ProceedCandidatePayload,
  SignupPayload,
  UserOut,
} from "@/types/resume";

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000"
).replace(/\/+$/, "");

const TOKEN_STORAGE_KEY = "resumematch_auth_token";

export function getStoredToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
}

export function clearStoredToken(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(TOKEN_STORAGE_KEY);
}

function authHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra || {}) };
  const token = getStoredToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function parseError(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data?.detail === "string") return data.detail;
    return JSON.stringify(data);
  } catch {
    return `Request failed with status ${res.status}`;
  }
}

export async function fetchHealth(): Promise<HealthResponse> {
  const res = await fetch(`${API_BASE}/api/health`, { cache: "no-store" });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function signupUser(payload: SignupPayload): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE}/api/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function loginUser(payload: LoginPayload): Promise<AuthResponse> {
  const res = await fetch(`${API_BASE}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function fetchCurrentUser(): Promise<UserOut> {
  const res = await fetch(`${API_BASE}/api/auth/me`, {
    cache: "no-store",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function fetchTemplates(): Promise<JobTemplate[]> {
  const res = await fetch(`${API_BASE}/api/templates`, {
    cache: "no-store",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function fetchJobs(): Promise<JobPost[]> {
  const res = await fetch(`${API_BASE}/api/jobs`, {
    cache: "no-store",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function createJob(payload: JobPayload): Promise<JobPost> {
  const res = await fetch(`${API_BASE}/api/jobs`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function updateJob(jobId: string, payload: JobPayload): Promise<JobPost> {
  const res = await fetch(`${API_BASE}/api/jobs/${jobId}`, {
    method: "PUT",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function deleteJob(jobId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/jobs/${jobId}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseError(res));
}

export async function testKaggleEndpoint(kaggleUrl: string): Promise<KaggleHealthResponse> {
  const res = await fetch(`${API_BASE}/api/test-kaggle`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ kaggle_url: kaggleUrl }),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function fetchResults(jobId?: string): Promise<ParseAndScoreResponse[]> {
  const qs = jobId ? `?job_id=${encodeURIComponent(jobId)}` : "";
  const res = await fetch(`${API_BASE}/api/results${qs}`, {
    cache: "no-store",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function parseAndScoreResume(params: {
  jobId: string;
  file?: File | null;
  resumeText?: string;
  kaggleUrl?: string;
  engineMode?: "auto" | "local" | "kaggle";
}): Promise<ParseAndScoreResponse> {
  const formData = new FormData();
  formData.append("job_id", params.jobId);
  if (params.file) {
    formData.append("file", params.file);
  }
  if (params.resumeText && params.resumeText.trim()) {
    formData.append("resume_text", params.resumeText);
  }
  if (params.kaggleUrl && params.kaggleUrl.trim()) {
    formData.append("kaggle_url", params.kaggleUrl.trim());
  }
  formData.append("engine_mode", params.engineMode || "auto");

  const res = await fetch(`${API_BASE}/api/parse-and-score`, {
    method: "POST",
    headers: authHeaders(),
    body: formData,
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function bulkParseAndScoreResumes(params: {
  jobId: string;
  files: File[];
  kaggleUrl?: string;
  engineMode?: "auto" | "local" | "kaggle";
  topN?: number;
}): Promise<BulkReportResponse> {
  const formData = new FormData();
  formData.append("job_id", params.jobId);
  for (const file of params.files) {
    formData.append("files", file);
  }
  if (params.kaggleUrl && params.kaggleUrl.trim()) {
    formData.append("kaggle_url", params.kaggleUrl.trim());
  }
  formData.append("engine_mode", params.engineMode || "auto");
  formData.append("top_n", String(params.topN ?? 3));

  const res = await fetch(`${API_BASE}/api/bulk-parse-and-score`, {
    method: "POST",
    headers: authHeaders(),
    body: formData,
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function fetchApplicationCounts(): Promise<Record<string, number>> {
  const res = await fetch(`${API_BASE}/api/applications/counts`, {
    cache: "no-store",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function fetchJobApplications(
  jobId: string
): Promise<ApplicationOut[]> {
  const res = await fetch(
    `${API_BASE}/api/jobs/${encodeURIComponent(jobId)}/applications`,
    { cache: "no-store", headers: authHeaders() }
  );
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function applyToJob(params: {
  jobId: string;
  fullName: string;
  email: string;
  phone: string;
  location: string;
  experienceYears: number;
  portfolioUrl: string;
  coverNote: string;
  resumeFile: File;
}): Promise<ApplicationSubmitResponse> {
  const formData = new FormData();
  formData.append("full_name", params.fullName);
  formData.append("email", params.email);
  formData.append("phone", params.phone);
  formData.append("location", params.location);
  formData.append("experience_years", String(params.experienceYears));
  formData.append("portfolio_url", params.portfolioUrl);
  formData.append("cover_note", params.coverNote);
  formData.append("resume", params.resumeFile);

  const res = await fetch(
    `${API_BASE}/api/jobs/${encodeURIComponent(params.jobId)}/apply`,
    {
      method: "POST",
      headers: authHeaders(),
      body: formData,
    }
  );
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export function getApplicantResumeUrl(appId: string): string {
  return `${API_BASE}/api/applications/${encodeURIComponent(appId)}/resume`;
}

export function getDownloadAllResumesUrl(jobId: string): string {
  return `${API_BASE}/api/jobs/${encodeURIComponent(
    jobId
  )}/applications/download-all`;
}

export async function downloadAuthenticatedFile(
  url: string,
  fallbackFilename: string
): Promise<void> {
  const res = await fetch(url, { headers: authHeaders() });
  if (!res.ok) {
    throw new Error(await parseError(res));
  }
  const disposition = res.headers.get("content-disposition") || "";
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || fallbackFilename;

  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = objectUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(objectUrl);
}

export async function fetchJobPipeline(
  jobId: string
): Promise<JobPipelineResponse> {
  const res = await fetch(
    `${API_BASE}/api/jobs/${encodeURIComponent(jobId)}/pipeline`,
    { cache: "no-store", headers: authHeaders() }
  );
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function saveJobPipelineRounds(
  jobId: string,
  rounds: PipelineRound[]
): Promise<JobPipelineResponse> {
  const res = await fetch(
    `${API_BASE}/api/jobs/${encodeURIComponent(jobId)}/pipeline`,
    {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify({ rounds }),
    }
  );
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function proceedCandidateToPipeline(
  jobId: string,
  payload: ProceedCandidatePayload
): Promise<PipelineCandidateOut> {
  const res = await fetch(
    `${API_BASE}/api/jobs/${encodeURIComponent(jobId)}/pipeline/proceed`,
    {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function updatePipelineCandidate(
  entryId: string,
  payload: PipelineCandidateUpdatePayload
): Promise<PipelineCandidateOut> {
  const res = await fetch(
    `${API_BASE}/api/pipeline-candidates/${encodeURIComponent(entryId)}`,
    {
      method: "PATCH",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function removePipelineCandidate(entryId: string): Promise<void> {
  const res = await fetch(
    `${API_BASE}/api/pipeline-candidates/${encodeURIComponent(entryId)}`,
    {
      method: "DELETE",
      headers: authHeaders(),
    }
  );
  if (!res.ok) throw new Error(await parseError(res));
}

export async function fetchCandidateApplications(): Promise<
  CandidateApplicationTracking[]
> {
  const res = await fetch(`${API_BASE}/api/candidate/applications`, {
    cache: "no-store",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function fetchAssessments(): Promise<AssessmentOut[]> {
  const res = await fetch(`${API_BASE}/api/assessments`, {
    cache: "no-store",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function fetchAssessment(id: string): Promise<AssessmentOut> {
  const res = await fetch(
    `${API_BASE}/api/assessments/${encodeURIComponent(id)}`,
    {
      cache: "no-store",
      headers: authHeaders(),
    }
  );
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function createAssessment(
  payload: AssessmentPayload
): Promise<AssessmentOut> {
  const res = await fetch(`${API_BASE}/api/assessments`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function updateAssessment(
  id: string,
  payload: Partial<AssessmentPayload>
): Promise<AssessmentOut> {
  const res = await fetch(
    `${API_BASE}/api/assessments/${encodeURIComponent(id)}`,
    {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function deleteAssessment(id: string): Promise<void> {
  const res = await fetch(
    `${API_BASE}/api/assessments/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers: authHeaders(),
    }
  );
  if (!res.ok) throw new Error(await parseError(res));
}

export async function generateAssessmentQuestions(
  id: string,
  payload: AssessmentGeneratePayload
): Promise<AssessmentGenerateResponse> {
  const res = await fetch(
    `${API_BASE}/api/assessments/${encodeURIComponent(id)}/generate-questions`,
    {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function fetchCandidateAssessments(): Promise<
  CandidateAssignedAssessment[]
> {
  const res = await fetch(`${API_BASE}/api/candidate/assessments`, {
    cache: "no-store",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function fetchCandidateAssessmentDetail(
  assessmentId: string
): Promise<CandidateAssignedAssessment> {
  const res = await fetch(
    `${API_BASE}/api/candidate/assessments/${encodeURIComponent(assessmentId)}`,
    {
      cache: "no-store",
      headers: authHeaders(),
    }
  );
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function startCandidateAssessment(
  assessmentId: string
): Promise<CandidateAssessmentAttemptPaper> {
  const res = await fetch(
    `${API_BASE}/api/candidate/assessments/${encodeURIComponent(assessmentId)}/start`,
    {
      cache: "no-store",
      headers: authHeaders(),
    }
  );
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function submitCandidateAssessment(
  assessmentId: string,
  payload: AssessmentSubmitPayload
): Promise<AssessmentSubmitResult> {
  const res = await fetch(
    `${API_BASE}/api/candidate/assessments/${encodeURIComponent(assessmentId)}/submit`,
    {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function fetchEmailSettings(): Promise<EmailSettingsOut> {
  const res = await fetch(`${API_BASE}/api/settings/email`, {
    cache: "no-store",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function updateEmailSettings(
  email_enabled: boolean
): Promise<EmailSettingsOut> {
  const res = await fetch(`${API_BASE}/api/settings/email`, {
    method: "PUT",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ email_enabled }),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function sendTestEmail(
  to_email?: string
): Promise<EmailTestResponse> {
  const res = await fetch(`${API_BASE}/api/settings/email/test`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ to_email: to_email || null }),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function fetchDocumentSystemKeys(): Promise<DocumentSystemKey[]> {
  const res = await fetch(`${API_BASE}/api/document-templates/system-keys`, {
    cache: "no-store",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function fetchHiredCandidates(): Promise<HiredCandidateOption[]> {
  const res = await fetch(
    `${API_BASE}/api/document-templates/hired-candidates`,
    {
      cache: "no-store",
      headers: authHeaders(),
    }
  );
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function fetchDocumentTemplates(): Promise<DocumentTemplateOut[]> {
  const res = await fetch(`${API_BASE}/api/document-templates`, {
    cache: "no-store",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function uploadDocumentTemplate(
  formData: FormData
): Promise<DocumentTemplateOut> {
  const res = await fetch(`${API_BASE}/api/document-templates`, {
    method: "POST",
    headers: authHeaders(),
    body: formData,
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function deleteDocumentTemplate(id: string): Promise<void> {
  const res = await fetch(
    `${API_BASE}/api/document-templates/${encodeURIComponent(id)}`,
    {
      method: "DELETE",
      headers: authHeaders(),
    }
  );
  if (!res.ok) throw new Error(await parseError(res));
}

export async function generateDocumentDownload(
  templateId: string,
  payload: DocumentGeneratePayload,
  fallbackFilename: string
): Promise<void> {
  const res = await fetch(
    `${API_BASE}/api/document-templates/${encodeURIComponent(templateId)}/generate`,
    {
      method: "POST",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) throw new Error(await parseError(res));
  const blob = await res.blob();
  const disposition = res.headers.get("content-disposition") || "";
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || fallbackFilename;
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}

// ---------------------------------------------------------------------------
// AI Interviews
// ---------------------------------------------------------------------------

export async function fetchAIInterviewConfigs(): Promise<AIInterviewConfigOut[]> {
  const res = await fetch(`${API_BASE}/api/ai-interviews/configs`, {
    cache: "no-store",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function updateAIInterviewConfig(
  jobId: string,
  payload: AIInterviewConfigUpdatePayload
): Promise<AIInterviewConfigOut> {
  const res = await fetch(
    `${API_BASE}/api/ai-interviews/configs/${encodeURIComponent(jobId)}`,
    {
      method: "PUT",
      headers: authHeaders({ "Content-Type": "application/json" }),
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function fetchAIInterviews(params?: {
  job_id?: string;
  status?: string;
}): Promise<AIInterviewListResponse> {
  const qs = new URLSearchParams();
  if (params?.job_id) qs.set("job_id", params.job_id);
  if (params?.status) qs.set("status", params.status);
  const query = qs.toString() ? `?${qs.toString()}` : "";
  const res = await fetch(`${API_BASE}/api/ai-interviews${query}`, {
    cache: "no-store",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function createAIInterview(
  payload: AIInterviewCreatePayload
): Promise<AIInterviewSessionOut> {
  const res = await fetch(`${API_BASE}/api/ai-interviews`, {
    method: "POST",
    headers: authHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function resendAIInterviewLink(
  sessionId: string
): Promise<AIInterviewSessionOut> {
  const res = await fetch(
    `${API_BASE}/api/ai-interviews/${encodeURIComponent(sessionId)}/resend`,
    {
      method: "POST",
      headers: authHeaders(),
    }
  );
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function moveAIInterviewToRound2(
  sessionId: string
): Promise<AIInterviewSessionOut> {
  const res = await fetch(
    `${API_BASE}/api/ai-interviews/${encodeURIComponent(sessionId)}/move-round-2`,
    {
      method: "POST",
      headers: authHeaders(),
    }
  );
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function deleteAIInterview(sessionId: string): Promise<void> {
  const res = await fetch(
    `${API_BASE}/api/ai-interviews/${encodeURIComponent(sessionId)}`,
    {
      method: "DELETE",
      headers: authHeaders(),
    }
  );
  if (!res.ok) throw new Error(await parseError(res));
}

export async function fetchCandidateAIInterviews(): Promise<AIInterviewRoomOut[]> {
  const res = await fetch(`${API_BASE}/api/candidate/ai-interviews`, {
    cache: "no-store",
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function fetchAIInterviewRoom(
  sessionId: string
): Promise<AIInterviewRoomOut> {
  const res = await fetch(
    `${API_BASE}/api/ai-interviews/room/${encodeURIComponent(sessionId)}`,
    {
      cache: "no-store",
    }
  );
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function startAIInterviewRoom(
  sessionId: string
): Promise<AIInterviewRoomOut> {
  const res = await fetch(
    `${API_BASE}/api/ai-interviews/room/${encodeURIComponent(sessionId)}/start`,
    {
      method: "POST",
    }
  );
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


export async function submitAIInterviewAnswer(
  sessionId: string,
  answer: string
): Promise<AIInterviewRoomOut> {
  const res = await fetch(
    `${API_BASE}/api/ai-interviews/room/${encodeURIComponent(sessionId)}/answer`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ answer }),
    }
  );
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function clarifyAIInterviewQuestion(
  sessionId: string
): Promise<AIInterviewRoomOut> {
  const res = await fetch(
    `${API_BASE}/api/ai-interviews/room/${encodeURIComponent(sessionId)}/clarify`,
    { method: "POST" }
  );
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function endAIInterviewRoom(
  sessionId: string
): Promise<AIInterviewRoomOut> {
  const res = await fetch(
    `${API_BASE}/api/ai-interviews/room/${encodeURIComponent(sessionId)}/end`,
    { method: "POST" }
  );
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}


