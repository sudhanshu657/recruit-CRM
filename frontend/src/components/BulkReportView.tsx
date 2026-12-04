"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  bulkParseAndScoreResumes,
  proceedCandidateToPipeline,
  testKaggleEndpoint,
} from "@/lib/api";
import type {
  BulkRankedMatch,
  BulkReportResponse,
  JobPost,
  KaggleHealthResponse,
} from "@/types/resume";
import { ScoreRing } from "./ScoreRing";

interface BulkReportViewProps {
  jobs: JobPost[];
  selectedJobId: string;
  onChangeJobId: (jobId: string) => void;
}

function formatEvaluationLabel(engineUsed: string): string {
  return engineUsed.toLowerCase().includes("kaggle")
    ? "AI Evaluation"
    : "Smart Match";
}

function rankBadgeMeta(rank: number): { label: string; style: string } {
  if (rank === 1) {
    return {
      label: "#1 Top Match",
      style: "bg-amber-100 text-amber-900 border-amber-300",
    };
  }
  if (rank === 2) {
    return {
      label: "#2 Runner-Up",
      style: "bg-slate-200 text-slate-800 border-slate-300",
    };
  }
  if (rank === 3) {
    return {
      label: "#3 Third Best",
      style: "bg-orange-100 text-orange-800 border-orange-300",
    };
  }
  return {
    label: `#${rank} Match`,
    style: "bg-indigo-50 text-indigo-700 border-indigo-200",
  };
}

function MiniBar({ label, score }: { label: string; score: number }) {
  const clamped = Math.max(0, Math.min(100, Math.round(score)));
  const color =
    clamped >= 80
      ? "bg-emerald-500"
      : clamped >= 65
      ? "bg-indigo-500"
      : clamped >= 45
      ? "bg-amber-500"
      : "bg-rose-500";
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-[11px]">
        <span className="font-medium text-slate-600">{label}</span>
        <span className="font-bold text-slate-900">{clamped}/100</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full ${color}`}
          style={{ width: `${clamped}%` }}
        />
      </div>
    </div>
  );
}

function escapeCsv(val: unknown): string {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function BulkReportView({
  jobs,
  selectedJobId,
  onChangeJobId,
}: BulkReportViewProps) {
  const router = useRouter();
  const [files, setFiles] = useState<File[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [topN, setTopN] = useState<number>(3);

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
  const [report, setReport] = useState<BulkReportResponse | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [inspectedRow, setInspectedRow] = useState<BulkRankedMatch | null>(
    null
  );
  const [proceedingId, setProceedingId] = useState<string | null>(null);

  const handleProceed = async (item: BulkRankedMatch["result"]) => {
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

  useEffect(() => {
    Promise.resolve().then(() => {
      const saved = window.localStorage.getItem("resumematch_kaggle_url");
      if (saved) setKaggleUrl(saved);
    });
  }, []);

  const appendFiles = (incoming: FileList | File[]) => {
    const nextList = Array.from(incoming);
    if (!nextList.length) return;
    setFiles((prev) => {
      const existingKeys = new Set(prev.map((f) => `${f.name}:${f.size}`));
      const merged = [...prev];
      for (const f of nextList) {
        const key = `${f.name}:${f.size}`;
        if (!existingKeys.has(key)) {
          existingKeys.add(key);
          merged.push(f);
        }
      }
      return merged;
    });
    setError(null);
  };

  const removeFile = (idx: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== idx));
  };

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

  const handleRunBulk = async () => {
    if (!selectedJob) {
      setError("Please create or select a job post first.");
      return;
    }
    if (files.length === 0) {
      setError("Please add at least one resume file (2+ recommended for ranking).");
      return;
    }

    setError(null);
    setLoading(true);
    setInspectedRow(null);
    try {
      const data = await bulkParseAndScoreResumes({
        jobId: selectedJob.id,
        files,
        kaggleUrl,
        engineMode,
        topN,
      });
      setReport(data);
      setExpandedId(data.top_matches[0]?.result.result_id || null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Bulk evaluation failed."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadCsv = () => {
    if (!report) return;
    const headers = [
      "Rank",
      "Candidate Name",
      "Filename",
      "Email",
      "Phone",
      "Experience (Yrs)",
      "Overall Score",
      "Verdict",
      "Skills Score",
      "Experience Score",
      "Role Fit Score",
      "Matched Required Skills",
      "Missing Required Skills",
      "Recommendation",
      "Evaluation Mode",
    ];
    const rows = report.all_ranked.map(({ rank, result }) => [
      rank,
      result.candidate.name,
      result.filename,
      result.candidate.email || "",
      result.candidate.phone || "",
      result.candidate.total_experience_years,
      result.scoring.overall_score,
      result.scoring.verdict,
      result.scoring.skills_score,
      result.scoring.experience_score,
      result.scoring.role_fit_score,
      result.scoring.matched_required_skills.join("; "),
      result.scoring.missing_required_skills.join("; "),
      result.scoring.recommendation,
      formatEvaluationLabel(result.scoring.engine_used),
    ]);
    const csvContent = [headers, ...rows]
      .map((row) => row.map(escapeCsv).join(","))
      .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `top-matchers-${report.job_id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      {/* LEFT PANEL: Job + Multi-File Queue + Engine */}
      <div className="space-y-5 lg:col-span-4 print:hidden">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-500">
            1. Target Job Post
          </label>
          {jobs.length === 0 ? (
            <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">
              No job posts found. Create one in Job Post Templates first.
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
                <div className="mt-3 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
                  <p className="font-semibold text-slate-800">
                    {selectedJob.required_skills.length} Required Skills · Min{" "}
                    {selectedJob.min_experience_years} yrs exp
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {selectedJob.required_skills.slice(0, 8).map((s) => (
                      <span
                        key={s}
                        className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700"
                      >
                        {s}
                      </span>
                    ))}
                    {selectedJob.required_skills.length > 8 && (
                      <span className="rounded-md bg-slate-200/70 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        +{selectedJob.required_skills.length - 8}
                      </span>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              2. Upload Multiple Resumes
            </label>
            {files.length > 0 && (
              <button
                type="button"
                onClick={() => setFiles([])}
                className="text-xs font-semibold text-rose-600 hover:underline"
              >
                Clear All ({files.length})
              </button>
            )}
          </div>

          <label
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              if (e.dataTransfer.files?.length) {
                appendFiles(e.dataTransfer.files);
              }
            }}
            className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${
              dragOver
                ? "border-indigo-500 bg-indigo-50/70"
                : files.length > 0
                ? "border-emerald-300 bg-emerald-50/40"
                : "border-slate-300 bg-slate-50/70 hover:border-indigo-400"
            }`}
          >
            <input
              type="file"
              multiple
              accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.txt,.md"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) {
                  appendFiles(e.target.files);
                  e.target.value = "";
                }
              }}
            />
            <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-full bg-white text-indigo-600 shadow-xs ring-1 ring-slate-200">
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
                  d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
                />
              </svg>
            </div>
            <p className="text-sm font-semibold text-slate-800">
              Drop multiple resumes or click to select
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Hold Ctrl / Shift to pick many PDF, PNG, JPG, DOCX, or TXT files
            </p>
          </label>

          {files.length > 0 && (
            <ul className="mt-3 max-h-52 space-y-1.5 overflow-y-auto pr-1">
              {files.map((f, idx) => (
                <li
                  key={`${f.name}-${f.size}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-800">
                      {idx + 1}. {f.name}
                    </p>
                    <p className="text-[11px] text-slate-400">
                      {(f.size / 1024).toFixed(1)} KB
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeFile(idx)}
                    className="rounded px-1.5 py-0.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    aria-label={`Remove ${f.name}`}
                  >
                    ×
                  </button>
                </li>
              ))}
            </ul>
          )}

          <div className="mt-3 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
            <span>Supported Formats:</span>
            <span className="font-semibold text-slate-700">
              PDF, Image, Word (.docx), TXT
            </span>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="mb-2 flex items-center justify-between">
            <label className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              3. Report & Scoring Settings
            </label>
            <button
              type="button"
              onClick={() => setShowAiConfig((v) => !v)}
              className="text-[11px] font-semibold text-indigo-600 hover:underline"
            >
              {showAiConfig ? "Hide AI Settings" : "AI Endpoint Settings"}
            </button>
          </div>

          <div className="mb-3">
            <label className="mb-1 block text-[11px] font-semibold text-slate-600">
              Highlight Top Matchers
            </label>
            <select
              value={topN}
              onChange={(e) => setTopN(Number(e.target.value))}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500"
            >
              <option value={3}>Top 3 Best Matches</option>
              <option value={5}>Top 5 Best Matches</option>
              <option value={10}>Top 10 Best Matches</option>
            </select>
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
            <option value="local">Instant Standard Matching (Fastest Bulk)</option>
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
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500"
                />
                <button
                  type="button"
                  onClick={handleTestKaggle}
                  disabled={testingKaggle || !kaggleUrl.trim()}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  {testingKaggle ? "..." : "Test"}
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
          onClick={handleRunBulk}
          disabled={loading || !selectedJob || files.length === 0}
          className="flex w-full items-center justify-center gap-2 rounded-2xl bg-indigo-600 px-5 py-3.5 text-sm font-bold text-white shadow-md shadow-indigo-200 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <>
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              Screening {files.length} Resume(s)...
            </>
          ) : (
            `Generate Top ${topN} Matcher Report (${files.length} file${
              files.length === 1 ? "" : "s"
            })`
          )}
        </button>
      </div>

      {/* RIGHT PANEL: Top Matchers & Full Ranked Report */}
      <div className="space-y-6 lg:col-span-8">
        {!report ? (
          <div className="flex min-h-[500px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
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
                  d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                />
              </svg>
            </div>
            <h3 className="text-lg font-bold text-slate-900">
              Top Matcher Bulk Report Will Appear Here
            </h3>
            <p className="mt-2 max-w-md text-sm text-slate-500">
              Add multiple candidate resumes on the left and click{" "}
              <span className="font-semibold text-slate-700">
                Generate Top {topN} Matcher Report
              </span>
              . We rank every candidate against the selected job and spotlight the top matches with full skill & experience breakdowns.
            </p>
          </div>
        ) : (
          <>
            {/* Executive Summary + Export */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <span className="inline-flex rounded-full bg-indigo-50 px-3 py-0.5 text-[11px] font-bold uppercase tracking-wide text-indigo-700">
                    Bulk Screening Report · {report.job_title}
                  </span>
                  <h2 className="mt-2 text-xl font-extrabold text-slate-900">
                    Top Matchers Report
                  </h2>
                  <p className="mt-1 text-sm text-slate-600">
                    {report.summary.summary_text}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 print:hidden">
                  <button
                    type="button"
                    onClick={handleDownloadCsv}
                    className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    Download CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-600"
                  >
                    Print / Save PDF
                  </button>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-xl bg-slate-50 p-3.5">
                  <span className="block text-[11px] font-semibold text-slate-500">
                    Resumes Screened
                  </span>
                  <span className="mt-1 block text-2xl font-extrabold text-slate-900">
                    {report.total_scored}
                    <span className="text-sm font-medium text-slate-400">
                      /{report.total_uploaded}
                    </span>
                  </span>
                </div>
                <div className="rounded-xl bg-emerald-50 p-3.5">
                  <span className="block text-[11px] font-semibold text-emerald-700">
                    Highest Score
                  </span>
                  <span className="mt-1 block text-2xl font-extrabold text-emerald-800">
                    {report.summary.highest_score}
                    <span className="text-sm font-medium">/100</span>
                  </span>
                </div>
                <div className="rounded-xl bg-indigo-50 p-3.5">
                  <span className="block text-[11px] font-semibold text-indigo-700">
                    Average Score
                  </span>
                  <span className="mt-1 block text-2xl font-extrabold text-indigo-800">
                    {report.summary.average_score}
                    <span className="text-sm font-medium">/100</span>
                  </span>
                </div>
                <div className="rounded-xl bg-amber-50 p-3.5">
                  <span className="block text-[11px] font-semibold text-amber-800">
                    Strong Matches (80+)
                  </span>
                  <span className="mt-1 block text-2xl font-extrabold text-amber-900">
                    {report.summary.strong_matches_count}
                  </span>
                </div>
              </div>
            </section>

            {report.failed_files.length > 0 && (
              <section className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                <p className="font-bold">
                  {report.failed_files.length} file(s) could not be processed:
                </p>
                <ul className="mt-1 space-y-0.5">
                  {report.failed_files.map((f, idx) => (
                    <li key={idx}>
                      • <span className="font-semibold">{f.filename}</span>:{" "}
                      {f.error}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {/* Top Matchers Spotlight */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-extrabold text-slate-900">
                  Top {report.top_matches.length} Best-Fitting Candidates
                </h3>
                <span className="text-xs text-slate-500">
                  Ranked by Overall Score, Skills, and Experience
                </span>
              </div>

              {report.top_matches.map(({ rank, result }) => {
                const badge = rankBadgeMeta(rank);
                const isExpanded = expandedId === result.result_id;
                return (
                  <article
                    key={result.result_id}
                    className={`rounded-2xl border bg-white p-6 shadow-sm transition ${
                      rank === 1
                        ? "border-amber-300 ring-2 ring-amber-100"
                        : "border-slate-200"
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span
                          className={`rounded-full border px-3 py-1 text-xs font-extrabold ${badge.style}`}
                        >
                          {badge.label}
                        </span>
                        <div>
                          <h4 className="text-lg font-bold text-slate-900">
                            {result.candidate.name}
                          </h4>
                          <p className="text-xs text-slate-500">
                            {result.filename} ·{" "}
                            {result.candidate.total_experience_years} yrs exp
                            {result.candidate.email
                              ? ` · ${result.candidate.email}`
                              : ""}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-full bg-indigo-50 px-3 py-0.5 text-[11px] font-semibold text-indigo-700">
                          {formatEvaluationLabel(result.scoring.engine_used)}
                        </span>
                        <button
                          type="button"
                          disabled={proceedingId === result.result_id}
                          onClick={() => handleProceed(result)}
                          className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-60 print:hidden"
                        >
                          {proceedingId === result.result_id
                            ? "Moving..."
                            : "Proceed →"}
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 grid items-center gap-6 sm:grid-cols-12">
                      <div className="flex justify-center sm:col-span-4">
                        <ScoreRing
                          score={result.scoring.overall_score}
                          verdict={result.scoring.verdict}
                        />
                      </div>

                      <div className="space-y-3 sm:col-span-8">
                        <div className="grid gap-2.5 sm:grid-cols-3">
                          <MiniBar
                            label="Skills"
                            score={result.scoring.skills_score}
                          />
                          <MiniBar
                            label="Experience"
                            score={result.scoring.experience_score}
                          />
                          <MiniBar
                            label="Role Fit"
                            score={result.scoring.role_fit_score}
                          />
                        </div>

                        <p className="text-xs leading-relaxed text-slate-600">
                          {result.scoring.recommendation}
                        </p>

                        <div className="flex flex-wrap gap-1.5">
                          {result.scoring.matched_required_skills.map((s) => (
                            <span
                              key={s}
                              className="rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200"
                            >
                              ✓ {s}
                            </span>
                          ))}
                          {result.scoring.missing_required_skills.map((s) => (
                            <span
                              key={s}
                              className="rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 ring-1 ring-rose-200"
                            >
                              ✕ {s}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 flex justify-end border-t border-slate-100 pt-3 print:hidden">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedId(isExpanded ? null : result.result_id)
                        }
                        className="text-xs font-semibold text-indigo-600 hover:underline"
                      >
                        {isExpanded
                          ? "Hide Strengths, Gaps & Resume Text"
                          : "View Strengths, Gaps & Resume Text"}
                      </button>
                    </div>

                    {isExpanded && (
                      <div className="mt-3 space-y-3 rounded-xl bg-slate-50 p-4 text-xs">
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <p className="mb-1 font-bold text-slate-700">
                              Strengths
                            </p>
                            <ul className="space-y-1 text-slate-600">
                              {result.scoring.strengths.map((s, i) => (
                                <li key={i}>• {s}</li>
                              ))}
                            </ul>
                          </div>
                          <div>
                            <p className="mb-1 font-bold text-slate-700">
                              Gaps
                            </p>
                            <ul className="space-y-1 text-slate-600">
                              {result.scoring.gaps.length ? (
                                result.scoring.gaps.map((g, i) => (
                                  <li key={i}>• {g}</li>
                                ))
                              ) : (
                                <li>• No major gaps identified.</li>
                              )}
                            </ul>
                          </div>
                        </div>
                        <div>
                          <p className="mb-1 font-bold text-slate-700">
                            Extracted Resume Text ({result.filename})
                          </p>
                          <pre className="max-h-52 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-900 p-3 font-mono text-[11px] text-slate-100">
                            {result.raw_text}
                          </pre>
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </section>

            {/* Full Leaderboard Table */}
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="mb-4 flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">
                  All Evaluated Candidates ({report.all_ranked.length})
                </h3>
                <span className="text-xs text-slate-500">
                  Click any row to inspect details
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                      <th className="py-2.5 pr-3">Rank</th>
                      <th className="py-2.5 pr-3">Candidate</th>
                      <th className="py-2.5 pr-3">Exp</th>
                      <th className="py-2.5 pr-3">Skills</th>
                      <th className="py-2.5 pr-3">Missing</th>
                      <th className="py-2.5 pr-3 text-right">Score</th>
                      <th className="py-2.5 text-right print:hidden">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.all_ranked.map((row) => (
                      <tr
                        key={row.result.result_id}
                        onClick={() => setInspectedRow(row)}
                        className="cursor-pointer transition hover:bg-indigo-50/40"
                      >
                        <td className="py-3 pr-3 font-bold text-slate-700">
                          #{row.rank}
                        </td>
                        <td className="py-3 pr-3">
                          <p className="font-bold text-slate-900">
                            {row.result.candidate.name}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {row.result.filename}
                          </p>
                        </td>
                        <td className="py-3 pr-3 text-slate-600">
                          {row.result.candidate.total_experience_years} yrs
                        </td>
                        <td className="py-3 pr-3 font-semibold text-emerald-700">
                          {row.result.scoring.matched_required_skills.length} matched
                        </td>
                        <td className="py-3 pr-3 text-rose-600">
                          {row.result.scoring.missing_required_skills.length} missing
                        </td>
                        <td className="py-3 pr-3 text-right">
                          <span className="inline-flex rounded-full bg-slate-900 px-2.5 py-0.5 font-bold text-white">
                            {row.result.scoring.overall_score}/100
                          </span>
                        </td>
                        <td className="py-3 text-right print:hidden">
                          <button
                            type="button"
                            disabled={proceedingId === row.result.result_id}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleProceed(row.result);
                            }}
                            className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                          >
                            {proceedingId === row.result.result_id
                              ? "..."
                              : "Proceed →"}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {inspectedRow && (
                <div className="mt-5 rounded-xl border border-indigo-200 bg-indigo-50/40 p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <h4 className="font-bold text-slate-900">
                      #{inspectedRow.rank} · {inspectedRow.result.candidate.name} (
                      {inspectedRow.result.scoring.overall_score}/100)
                    </h4>
                    <button
                      type="button"
                      onClick={() => setInspectedRow(null)}
                      className="font-semibold text-slate-500 hover:text-slate-800"
                    >
                      Close
                    </button>
                  </div>
                  <p className="mt-1.5 text-slate-700">
                    {inspectedRow.result.scoring.recommendation}
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1">
                    {inspectedRow.result.scoring.matched_required_skills.map(
                      (s) => (
                        <span
                          key={s}
                          className="rounded bg-emerald-100 px-2 py-0.5 font-medium text-emerald-800"
                        >
                          ✓ {s}
                        </span>
                      )
                    )}
                    {inspectedRow.result.scoring.missing_required_skills.map(
                      (s) => (
                        <span
                          key={s}
                          className="rounded bg-rose-100 px-2 py-0.5 font-medium text-rose-800"
                        >
                          ✕ {s}
                        </span>
                      )
                    )}
                  </div>
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}
