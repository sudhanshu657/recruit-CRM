import type {
  BulkReportResponse,
  HealthResponse,
  JobPayload,
  JobPost,
  JobTemplate,
  KaggleHealthResponse,
  ParseAndScoreResponse,
} from "@/types/resume";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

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

export async function fetchTemplates(): Promise<JobTemplate[]> {
  const res = await fetch(`${API_BASE}/api/templates`, { cache: "no-store" });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function fetchJobs(): Promise<JobPost[]> {
  const res = await fetch(`${API_BASE}/api/jobs`, { cache: "no-store" });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function createJob(payload: JobPayload): Promise<JobPost> {
  const res = await fetch(`${API_BASE}/api/jobs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function updateJob(jobId: string, payload: JobPayload): Promise<JobPost> {
  const res = await fetch(`${API_BASE}/api/jobs/${jobId}`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function deleteJob(jobId: string): Promise<void> {
  const res = await fetch(`${API_BASE}/api/jobs/${jobId}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error(await parseError(res));
}

export async function testKaggleEndpoint(kaggleUrl: string): Promise<KaggleHealthResponse> {
  const res = await fetch(`${API_BASE}/api/test-kaggle`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kaggle_url: kaggleUrl }),
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}

export async function fetchResults(jobId?: string): Promise<ParseAndScoreResponse[]> {
  const qs = jobId ? `?job_id=${encodeURIComponent(jobId)}` : "";
  const res = await fetch(`${API_BASE}/api/results${qs}`, { cache: "no-store" });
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
    body: formData,
  });
  if (!res.ok) throw new Error(await parseError(res));
  return res.json();
}
