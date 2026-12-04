"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  fetchResults,
  parseAndScoreResume,
  proceedCandidateToPipeline,
  testKaggleEndpoint,
} from "@/lib/api";
import type {
  JobPost,
  KaggleHealthResponse,
  ParseAndScoreResponse,
} from "@/types/resume";
import { ScoreRing } from "./ScoreRing";

interface ScorerTabProps {
  jobs: JobPost[];
  selectedJobId: string;
  onChangeJobId: (jobId: string) => void;
}

function formatEvaluationLabel(engineUsed: string): string {
  return engineUsed.toLowerCase().includes("kaggle")
    ? "AI Evaluation"
    : "Smart Match";
}

const SAMPLE_RESUME = `Jordan Patel
jordan.patel@example.com | +1 (415) 555-0192 | San Francisco, CA

SUMMARY
Full-Stack Software Engineer with 3.5+ years of experience building scalable web apps with Next.js, React, TypeScript, Python, and FastAPI. Passionate about document AI, clean APIs, and responsive interfaces.

EXPERIENCE
Full-Stack Engineer | NovaCloud Systems | 2023 - Present
- Architected customer-facing analytics dashboards in Next.js, React, TypeScript, and Tailwind CSS.
- Built Python FastAPI microservices backed by PostgreSQL and SQL queries handling 50k+ daily requests.
- Containerized inference pipelines with Docker and integrated Hugging Face transformer models.

Software Developer | PixelForge Labs | 2021 - 2023
- Developed REST APIs in Python and Node.js and automated CI/CD checks in GitHub Actions.
- Reduced frontend bundle latency by 34% across core React workflows.

SKILLS
Next.js, React, TypeScript, JavaScript, Python, FastAPI, SQL, PostgreSQL, Tailwind CSS, Docker, Git, REST APIs, Hugging Face, ONNX

EDUCATION
B.S. in Computer Science, University of California, 2021`;

function SubScoreBar({ label, score }: { label: string; score: number }) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const barColor =
    clamped >= 80
      ? "bg-emerald-500"
      : clamped >= 65
      ? "bg-indigo-500"
      : clamped >= 45
      ? "bg-amber-500"
      : "bg-rose-500";

  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="font-medium text-slate-600">{label}</span>
        <span className="font-bold text-slate-900">{clamped}/100</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full transition-all duration-500 ${barColor}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

export function ScorerTab({
  jobs,
  selectedJobId,
  onChangeJobId,
}: ScorerTabProps) {
  const router = useRouter();
  const [inputMode, setInputMode] = useState<"file" | "text">("file");
  const [file, setFile] = useState<File | null>(null);
  const [resumeText, setResumeText] = useState("");
  const [dragOver, setDragOver] = useState(false);

  const [kaggleUrl, setKaggleUrl] = useState("");
  const [engineMode, setEngineMode] = useState<"auto" | "local" | "kaggle">(
    "auto"
  );
  const [kaggleStatus, setKaggleStatus] = useState<KaggleHealthResponse | null>(
    null
  );
  const [testingKaggle, setTestingKaggle] = useState(false);
  const [showAiConfig, setShowAiConfig] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ParseAndScoreResponse | null>(null);
  const [history, setHistory] = useState<ParseAndScoreResponse[]>([]);
  const [showRawText, setShowRawText] = useState(false);
  const [proceedingId, setProceedingId] = useState<string | null>(null);

  const handleProceed = async (item: ParseAndScoreResponse) => {
    setProceedingId(item.result_id);
    setError(null);
    try {
      await proceedCandidateToPipeline(item.job_id, {
        candidate_name: item.candidate.name,
        email: item.candidate.email || "",
        phone: item.candidate.phone || "",
        match_score: item.scoring.overall_score,
        source: "screener",
        source_id: item.result_id,
      });
      router.push(`/jobs/${encodeURIComponent(item.job_id)}/pipeline`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to move candidate to pipeline."
      );
      setProceedingId(null);
    }
  };

  const selectedJob = jobs.find((j) => j.id === selectedJobId) || jobs[0];
  const activeJobId = selectedJob?.id;

  useEffect(() => {
    Promise.resolve().then(() => {
      const saved = window.localStorage.getItem("resumematch_kaggle_url");
      if (saved) setKaggleUrl(saved);
    });
  }, []);

  useEffect(() => {
    if (!activeJobId) return;
    let active = true;
    fetchResults(activeJobId)
      .then((items) => {
        if (active) setHistory(items);
      })
      .catch(() => {
        if (active) setHistory([]);
      });
    return () => {
      active = false;
    };
  }, [activeJobId]);

  const handleSaveKaggleUrl = (val: string) => {
    setKaggleUrl(val);
    setKaggleStatus(null);
    window.localStorage.setItem("resumematch_kaggle_url", val);
  };

  const handleTestKaggle = async () => {
    if (!kaggleUrl.trim()) return;
    setTestingKaggle(true);
    setKaggleStatus(null);
    try {
      const status = await testKaggleEndpoint(kaggleUrl);
      setKaggleStatus(status);
    } catch (err) {
      setKaggleStatus({
        reachable: false,
        detail: err instanceof Error ? err.message : "Connection failed",
      });
    } finally {
      setTestingKaggle(false);
    }
  };

  const handleScore = async () => {
    if (!selectedJob) {
      setError("Please create or select a job post first.");
      return;
    }
    if (inputMode === "file" && !file) {
      setError("Please choose a resume file (PDF, PNG, JPG, DOCX, or TXT).");
      return;
    }
    if (inputMode === "text" && resumeText.trim().length < 20) {
      setError("Please paste at least a short resume (20+ characters).");
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const res = await parseAndScoreResume({
        jobId: selectedJob.id,
        file: inputMode === "file" ? file : null,
        resumeText: inputMode === "text" ? resumeText : undefined,
        kaggleUrl,
        engineMode,
      });
      setResult(res);
      setShowRawText(false);
      setHistory((prev) => [
        res,
        ...prev.filter((item) => item.result_id !== res.result_id),
      ]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to parse & score resume."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) {
      setInputMode("file");
      setFile(dropped);
      setError(null);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* LEFT PANEL: Job Selection, Kaggle Qwen Config, Resume Uploader */}
      <div className="space-y-5 lg:col-span-5">
        {/* Target Job Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500">
            1. Select Target Job Post
          </label>
          {jobs.length === 0 ? (
            <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
              No job posts found. Switch to the Job Posts tab to create one first.
            </p>
          ) : (
            <>
              <select
                value={selectedJob?.id || ""}
                onChange={(e) => onChangeJobId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
              >
                {jobs.map((job) => (
                  <option key={job.id} value={job.id}>
                    {job.title} ({job.min_experience_years}+ yrs)
                  </option>
                ))}
              </select>

              {selectedJob && (
                <div className="mt-3 rounded-xl bg-slate-50 p-3.5 text-xs text-slate-600">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="font-semibold text-slate-800">
                      {selectedJob.department} · {selectedJob.location}
                    </span>
                    <span className="rounded-md bg-white px-2 py-0.5 font-semibold text-indigo-700 ring-1 ring-indigo-100">
                      Min {selectedJob.min_experience_years} yrs exp
                    </span>
                  </div>
                  {selectedJob.required_skills.length > 0 && (
                    <div className="mt-2.5 flex flex-wrap gap-1">
                      {selectedJob.required_skills.map((skill) => (
                        <span
                          key={skill}
                          className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </section>

        {/* Resume Uploader Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              2. Upload Resume
            </label>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setInputMode("file")}
                className={`rounded-md px-2.5 py-1 transition ${
                  inputMode === "file"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                File Upload
              </button>
              <button
                type="button"
                onClick={() => setInputMode("text")}
                className={`rounded-md px-2.5 py-1 transition ${
                  inputMode === "text"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Paste Text
              </button>
            </div>
          </div>

          {inputMode === "file" ? (
            <label
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition ${
                dragOver
                  ? "border-indigo-500 bg-indigo-50/70"
                  : file
                  ? "border-emerald-300 bg-emerald-50/50"
                  : "border-slate-300 bg-slate-50/70 hover:border-indigo-400 hover:bg-slate-50"
              }`}
            >
              <input
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.txt,.md"
                className="hidden"
                onChange={(e) => {
                  const chosen = e.target.files?.[0] || null;
                  setFile(chosen);
                  setError(null);
                }}
              />
              <div className="mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-white text-indigo-600 shadow-xs ring-1 ring-slate-200">
                <svg
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5-5m0 0l5 5m-5-5v12"
                  />
                </svg>
              </div>
              {file ? (
                <>
                  <p className="text-sm font-semibold text-slate-900">
                    {file.name}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {(file.size / 1024).toFixed(1)} KB · Click or drop to replace
                  </p>
                </>
              ) : (
                <>
                  <p className="text-sm font-semibold text-slate-800">
                    Drop resume here or click to browse
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    PDF, PNG, JPG, DOCX, or TXT
                  </p>
                </>
              )}
            </label>
          ) : (
            <div>
              <div className="mb-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    setResumeText(SAMPLE_RESUME);
                    setError(null);
                  }}
                  className="text-xs font-semibold text-indigo-600 hover:text-indigo-800"
                >
                  Load Sample Resume
                </button>
              </div>
              <textarea
                rows={9}
                value={resumeText}
                onChange={(e) => setResumeText(e.target.value)}
                placeholder="Paste full resume text here..."
                className="w-full rounded-xl border border-slate-200 p-3 text-xs leading-relaxed text-slate-800 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </div>
          )}

          <div className="mt-3 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
            <span>Supported Formats:</span>
            <span className="font-semibold text-slate-700">
              PDF, Image, Word (.docx), TXT
            </span>
          </div>
        </section>

        {/* Scoring Preferences Card */}
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-2 flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              3. Scoring Mode
            </label>
            <button
              type="button"
              onClick={() => setShowAiConfig((v) => !v)}
              className="text-[11px] font-semibold text-indigo-600 hover:underline"
            >
              {showAiConfig ? "Hide AI Settings" : "AI Endpoint Settings"}
            </button>
          </div>

          <select
            value={engineMode}
            onChange={(e) =>
              setEngineMode(e.target.value as "auto" | "local" | "kaggle")
            }
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500"
          >
            <option value="auto">
              Smart AI + Instant Matching (Recommended)
            </option>
            <option value="local">Instant Standard Matching</option>
            <option value="kaggle">Deep Cloud AI Evaluation</option>
          </select>

          {showAiConfig && (
            <div className="mt-3 space-y-2 border-t border-slate-100 pt-3">
              <label className="block text-[11px] font-semibold text-slate-600">
                Cloud AI Service URL (Optional)
              </label>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={kaggleUrl}
                  onChange={(e) => handleSaveKaggleUrl(e.target.value)}
                  placeholder="https://your-ai-service-url"
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
                <button
                  type="button"
                  onClick={handleTestKaggle}
                  disabled={testingKaggle || !kaggleUrl.trim()}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  {testingKaggle ? "Testing..." : "Test"}
                </button>
              </div>

              {kaggleStatus && (
                <p
                  className={`text-xs font-medium ${
                    kaggleStatus.reachable ? "text-emerald-700" : "text-rose-600"
                  }`}
                >
                  {kaggleStatus.reachable
                    ? "Connected to Cloud AI Service"
                    : "Unable to reach the Cloud AI URL. Check that it is active."}
                </p>
              )}
            </div>
          )}
        </section>

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}

        <button
          type="button"
          onClick={handleScore}
          disabled={loading || !selectedJob}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3.5 text-sm font-bold text-white shadow-md shadow-indigo-200 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              Analyzing Resume & Calculating Score...
            </>
          ) : (
            "Analyze & Score Resume (out of 100)"
          )}
        </button>
      </div>

      {/* RIGHT PANEL: Parsed Resume + Score out of 100 */}
      <div className="space-y-5 lg:col-span-7">
        {!result ? (
          <div className="flex min-h-[480px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <svg
                className="h-7 w-7"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.8}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                />
              </svg>
            </div>
            <h3 className="text-lg font-bold text-slate-900">
              Candidate Profile & Match Score Will Appear Here
            </h3>
            <p className="mt-2 max-w-md text-sm text-slate-500">
              Select a job posting and upload a resume on the left. We automatically extract key qualifications and score skills, experience, and role fit out of{" "}
              <span className="font-semibold text-slate-700">100</span>.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Score Overview Card */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    Evaluation Result · {result.job_title}
                  </p>
                  <h2 className="text-xl font-bold text-slate-900">
                    {result.candidate.name}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-indigo-50 px-3 py-1 text-[11px] font-semibold text-indigo-700">
                    {formatEvaluationLabel(result.scoring.engine_used)}
                  </span>
                  <button
                    type="button"
                    disabled={proceedingId === result.result_id}
                    onClick={() => handleProceed(result)}
                    className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {proceedingId === result.result_id
                      ? "Moving..."
                      : "Proceed to Pipeline →"}
                  </button>
                </div>
              </div>

              <div className="grid items-center gap-6 sm:grid-cols-12">
                <div className="flex justify-center sm:col-span-4">
                  <ScoreRing
                    score={result.scoring.overall_score}
                    verdict={result.scoring.verdict}
                  />
                </div>
                <div className="space-y-3 sm:col-span-8">
                  <SubScoreBar
                    label="Skills Match"
                    score={result.scoring.skills_score}
                  />
                  <SubScoreBar
                    label="Experience Match"
                    score={result.scoring.experience_score}
                  />
                  <SubScoreBar
                    label="Role & Education Fit"
                    score={result.scoring.role_fit_score}
                  />
                  <p className="pt-1 text-xs leading-relaxed text-slate-600">
                    {result.scoring.recommendation}
                  </p>
                </div>
              </div>
            </section>

            {/* Skills Breakdown Card */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h3 className="mb-4 text-sm font-bold uppercase tracking-wide text-slate-800">
                Skills & Requirement Matching
              </h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3.5">
                  <p className="mb-2 text-xs font-bold text-emerald-800">
                    Matched Required Skills (
                    {result.scoring.matched_required_skills.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {result.scoring.matched_required_skills.length ? (
                      result.scoring.matched_required_skills.map((s) => (
                        <span
                          key={s}
                          className="rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200"
                        >
                          ✓ {s}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-slate-500">None matched</span>
                    )}
                  </div>
                </div>

                <div className="rounded-xl border border-rose-100 bg-rose-50/50 p-3.5">
                  <p className="mb-2 text-xs font-bold text-rose-800">
                    Missing Required Skills (
                    {result.scoring.missing_required_skills.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {result.scoring.missing_required_skills.length ? (
                      result.scoring.missing_required_skills.map((s) => (
                        <span
                          key={s}
                          className="rounded-md bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 ring-1 ring-rose-200"
                        >
                          ✕ {s}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs font-medium text-emerald-700">
                        All required skills covered!
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {(result.scoring.matched_preferred_skills.length > 0 ||
                result.scoring.extra_skills.length > 0) && (
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <p className="mb-1.5 text-xs font-semibold text-slate-600">
                      Matched Preferred Skills
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {result.scoring.matched_preferred_skills.length ? (
                        result.scoring.matched_preferred_skills.map((s) => (
                          <span
                            key={s}
                            className="rounded-md bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700"
                          >
                            ★ {s}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-slate-400">None</span>
                      )}
                    </div>
                  </div>
                  <div>
                    <p className="mb-1.5 text-xs font-semibold text-slate-600">
                      Additional Candidate Skills
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {result.scoring.extra_skills.map((s) => (
                        <span
                          key={s}
                          className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700"
                        >
                          {s}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Strengths & Gaps */}
              <div className="mt-5 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
                <div>
                  <p className="mb-1.5 text-xs font-bold text-slate-700">
                    Key Strengths
                  </p>
                  <ul className="space-y-1 text-xs text-slate-600">
                    {result.scoring.strengths.map((item, idx) => (
                      <li key={idx}>• {item}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="mb-1.5 text-xs font-bold text-slate-700">
                    Gaps to Probe in Interview
                  </p>
                  <ul className="space-y-1 text-xs text-slate-600">
                    {result.scoring.gaps.length ? (
                      result.scoring.gaps.map((item, idx) => (
                        <li key={idx}>• {item}</li>
                      ))
                    ) : (
                      <li>• No major requirement gaps detected.</li>
                    )}
                  </ul>
                </div>
              </div>
            </section>

            {/* Parsed Resume Details */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold uppercase tracking-wide text-slate-800">
                  Parsed Resume Profile
                </h3>
                <button
                  type="button"
                  onClick={() => setShowRawText((v) => !v)}
                  className="rounded-lg border border-slate-200 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {showRawText
                    ? "Hide Resume Text"
                    : "View Extracted Resume Text"}
                </button>
              </div>

              <div className="grid gap-3 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-3">
                <div>
                  <span className="block text-slate-400">Email</span>
                  <span className="font-semibold text-slate-800">
                    {result.candidate.email || "Not detected"}
                  </span>
                </div>
                <div>
                  <span className="block text-slate-400">Phone</span>
                  <span className="font-semibold text-slate-800">
                    {result.candidate.phone || "Not detected"}
                  </span>
                </div>
                <div>
                  <span className="block text-slate-400">
                    Estimated Experience
                  </span>
                  <span className="font-semibold text-slate-800">
                    {result.candidate.total_experience_years} years
                  </span>
                </div>
              </div>

              {result.candidate.experience_entries.length > 0 && (
                <div className="mt-4">
                  <p className="mb-2 text-xs font-bold text-slate-700">
                    Detected Experience Entries
                  </p>
                  <div className="space-y-2">
                    {result.candidate.experience_entries.map((exp, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                      >
                        <p className="font-semibold text-slate-900">
                          {exp.role}
                          {exp.company ? ` · ${exp.company}` : ""}
                        </p>
                        {exp.duration && (
                          <p className="text-slate-500">{exp.duration}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {result.candidate.education_entries.length > 0 && (
                <div className="mt-4">
                  <p className="mb-2 text-xs font-bold text-slate-700">
                    Detected Education
                  </p>
                  <div className="space-y-1.5">
                    {result.candidate.education_entries.map((edu, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-slate-100 bg-slate-50/70 px-3.5 py-2 text-xs text-slate-800"
                      >
                        {edu.degree}
                        {edu.institution ? ` — ${edu.institution}` : ""}
                        {edu.year ? ` (${edu.year})` : ""}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {showRawText && (
                <div className="mt-4">
                    <p className="mb-1.5 text-xs font-bold text-slate-700">
                    Extracted Resume Text ({result.filename})
                  </p>
                  <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-slate-100">
                    {result.raw_text}
                  </pre>
                </div>
              )}
            </section>
          </div>
        )}

        {/* Recent Evaluations for Selected Job */}
        {history.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-500">
              Recent Candidates Scored for This Job ({history.length})
            </h3>
            <div className="space-y-2">
              {history.slice(0, 6).map((item) => (
                <div
                  key={item.result_id}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs transition ${
                    result?.result_id === item.result_id
                      ? "border-indigo-400 bg-indigo-50/60"
                      : "border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setResult(item)}
                    className="min-w-0 flex-1 text-left"
                  >
                    <span className="font-bold text-slate-900">
                      {item.candidate.name}
                    </span>
                    <span className="ml-2 text-slate-500">{item.filename}</span>
                  </button>
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-500">
                      {formatEvaluationLabel(item.scoring.engine_used)}
                    </span>
                    <span className="rounded-full bg-slate-900 px-2.5 py-0.5 font-bold text-white">
                      {item.scoring.overall_score}/100
                    </span>
                    <button
                      type="button"
                      disabled={proceedingId === item.result_id}
                      onClick={() => handleProceed(item)}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {proceedingId === item.result_id ? "..." : "Proceed →"}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
