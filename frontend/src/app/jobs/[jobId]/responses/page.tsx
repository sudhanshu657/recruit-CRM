"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { RoleGuard } from "@/components/RoleGuard";
import {
  downloadAuthenticatedFile,
  fetchJobApplications,
  fetchJobs,
  getApplicantResumeUrl,
  getDownloadAllResumesUrl,
  proceedCandidateToPipeline,
} from "@/lib/api";
import type { ApplicationOut, JobPost } from "@/types/resume";

function escapeCsv(val: unknown): string {
  const s = String(val ?? "");
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function scoreBadgeStyle(score: number | null | undefined): string {
  if (score === null || score === undefined) {
    return "bg-slate-100 text-slate-600";
  }
  if (score >= 80) return "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200";
  if (score >= 65) return "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200";
  if (score >= 45) return "bg-amber-50 text-amber-800 ring-1 ring-amber-200";
  return "bg-rose-50 text-rose-700 ring-1 ring-rose-200";
}

function JobResponsesContent() {
  const params = useParams<{ jobId: string }>();
  const router = useRouter();
  const jobId = decodeURIComponent(params.jobId || "");

  const [job, setJob] = useState<JobPost | null>(null);
  const [applications, setApplications] = useState<ApplicationOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<"newest" | "score">("score");
  const [selectedApp, setSelectedApp] = useState<ApplicationOut | null>(null);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [proceedingId, setProceedingId] = useState<string | null>(null);

  const handleProceed = async (app: ApplicationOut) => {
    setProceedingId(app.id);
    setError(null);
    try {
      await proceedCandidateToPipeline(jobId, {
        candidate_name: app.full_name,
        email: app.email,
        phone: app.phone,
        match_score: app.match_score ?? null,
        source: "application",
        source_id: app.id,
      });
      router.push(`/jobs/${encodeURIComponent(jobId)}/pipeline`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to move candidate to pipeline."
      );
      setProceedingId(null);
    }
  };

  const handleDownload = async (url: string, fallbackName: string, key: string) => {
    setDownloadingId(key);
    try {
      await downloadAuthenticatedFile(url, fallbackName);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Download failed.");
    } finally {
      setDownloadingId(null);
    }
  };

  useEffect(() => {
    if (!jobId) return;
    let active = true;
    Promise.all([fetchJobs(), fetchJobApplications(jobId)])
      .then(([allJobs, apps]) => {
        if (!active) return;
        const foundJob = allJobs.find((j) => j.id === jobId) || null;
        setJob(foundJob);
        setApplications(apps);
        setError(null);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load responses for this job."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [jobId]);

  const filteredApps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = applications.filter((app) => {
      if (!q) return true;
      const hay = `${app.full_name} ${app.email} ${app.phone} ${app.location} ${app.resume_filename}`.toLowerCase();
      return hay.includes(q);
    });
    return [...filtered].sort((a, b) => {
      if (sortBy === "score") {
        return (b.match_score ?? -1) - (a.match_score ?? -1);
      }
      return b.created_at.localeCompare(a.created_at);
    });
  }, [applications, searchQuery, sortBy]);

  const stats = useMemo(() => {
    const scored = applications
      .map((a) => a.match_score)
      .filter((s): s is number => typeof s === "number");
    const avg = scored.length
      ? Math.round((scored.reduce((acc, s) => acc + s, 0) / scored.length) * 10) / 10
      : 0;
    const strong = scored.filter((s) => s >= 80).length;
    return { total: applications.length, avg, strong };
  }, [applications]);

  const handleExportCsv = () => {
    if (!applications.length) return;
    const headers = [
      "Candidate Name",
      "Email",
      "Phone",
      "Location",
      "Experience (Years)",
      "Match Score",
      "Verdict",
      "Resume Filename",
      "Portfolio URL",
      "Cover Note",
      "Applied At",
    ];
    const rows = filteredApps.map((app) => [
      app.full_name,
      app.email,
      app.phone,
      app.location,
      app.experience_years,
      app.match_score ?? "",
      app.verdict ?? "",
      app.resume_filename,
      app.portfolio_url,
      app.cover_note,
      app.created_at,
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map(escapeCsv).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `applicants-${jobId}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="mb-1 flex items-center gap-2 text-xs font-medium text-slate-500">
            <Link href="/" className="hover:text-indigo-600">
              Home
            </Link>
            <span>/</span>
            <Link href="/jobs" className="hover:text-indigo-600">
              Job Post Templates
            </Link>
            <span>/</span>
            <span className="font-semibold text-slate-800">Responses</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            {job ? `${job.title} — Candidate Responses` : "Candidate Responses"}
          </h1>
          {job && (
            <p className="text-sm text-slate-500">
              {job.department} · {job.location} · {job.employment_type} · Min{" "}
              {job.min_experience_years}+ yrs exp
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {applications.length > 0 && (
            <>
              <button
                type="button"
                disabled={downloadingId === "all"}
                onClick={() =>
                  handleDownload(
                    getDownloadAllResumesUrl(jobId),
                    `${jobId}_resumes.zip`,
                    "all"
                  )
                }
                className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm shadow-indigo-200 transition hover:bg-indigo-700 disabled:opacity-60"
              >
                {downloadingId === "all"
                  ? "Preparing ZIP..."
                  : "Download All Resumes (.zip)"}
              </button>
              <button
                type="button"
                onClick={handleExportCsv}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Export CSV
              </button>
            </>
          )}
          <Link
            href={`/jobs/${encodeURIComponent(jobId)}/pipeline`}
            className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-bold text-emerald-700 hover:bg-emerald-600 hover:text-white"
          >
            View Pipeline →
          </Link>
          <Link
            href="/jobs"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
          >
            ← Back to Jobs
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Metrics Strip */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <span className="block text-xs font-semibold uppercase tracking-wide text-slate-400">
            Total Applicants
          </span>
          <span className="mt-1.5 block text-3xl font-extrabold text-slate-900">
            {loading ? "—" : stats.total}
          </span>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <span className="block text-xs font-semibold uppercase tracking-wide text-slate-400">
            Average Fit Score
          </span>
          <span className="mt-1.5 block text-3xl font-extrabold text-indigo-600">
            {loading ? "—" : `${stats.avg}/100`}
          </span>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
          <span className="block text-xs font-semibold uppercase tracking-wide text-slate-400">
            Strong Matches (80+)
          </span>
          <span className="mt-1.5 block text-3xl font-extrabold text-emerald-600">
            {loading ? "—" : stats.strong}
          </span>
        </div>
      </section>

      {loading ? (
        <div className="flex min-h-[260px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
            Loading candidate applications...
          </div>
        </div>
      ) : applications.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <h2 className="text-lg font-bold text-slate-900">
            No candidates have applied yet
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">
            Candidates can browse and apply to this role from the{" "}
            <Link
              href="/candidate-portal"
              className="font-semibold text-indigo-600 hover:underline"
            >
              Candidate Portal
            </Link>
            .
          </p>
        </div>
      ) : (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search applicants by name, email, phone, or city..."
              className="w-full max-w-md rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
            />
            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-slate-500">Sort by:</span>
              <select
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as "newest" | "score")
                }
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-semibold text-slate-800 outline-none focus:border-indigo-500"
              >
                <option value="score">Highest Match Score</option>
                <option value="newest">Newest Application</option>
              </select>
            </div>
          </div>

          {/* Applicants Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-500">
                  <th className="py-3 pr-4">Candidate</th>
                  <th className="py-3 pr-4">Contact</th>
                  <th className="py-3 pr-4">Experience</th>
                  <th className="py-3 pr-4">Match Score</th>
                  <th className="py-3 pr-4">Applied</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredApps.map((app) => (
                  <tr
                    key={app.id}
                    className={`transition hover:bg-slate-50 ${
                      selectedApp?.id === app.id ? "bg-indigo-50/50" : ""
                    }`}
                  >
                    <td className="py-3.5 pr-4">
                      <p className="font-bold text-slate-900">
                        {app.full_name}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {app.resume_filename}
                      </p>
                      {app.portfolio_url && (
                        <a
                          href={app.portfolio_url}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] font-medium text-indigo-600 hover:underline"
                        >
                          Portfolio / LinkedIn ↗
                        </a>
                      )}
                    </td>
                    <td className="py-3.5 pr-4 text-slate-700">
                      <p>{app.email}</p>
                      <p className="text-[11px] text-slate-500">{app.phone}</p>
                      {app.location && (
                        <p className="text-[11px] text-slate-400">
                          {app.location}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 pr-4 font-semibold text-slate-700">
                      {app.experience_years} yrs
                    </td>
                    <td className="py-3.5 pr-4">
                      {typeof app.match_score === "number" ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 font-bold ${scoreBadgeStyle(
                              app.match_score
                            )}`}
                          >
                            {app.match_score}/100
                          </span>
                          {app.verdict && (
                            <span className="text-[11px] text-slate-500">
                              {app.verdict}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">Pending</span>
                      )}
                    </td>
                    <td className="py-3.5 pr-4 text-slate-500">
                      {new Date(app.created_at).toLocaleDateString()}
                    </td>
                    <td className="py-3.5 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-2">
                        <button
                          type="button"
                          disabled={proceedingId === app.id}
                          onClick={() => handleProceed(app)}
                          className="rounded-lg bg-emerald-600 px-2.5 py-1.5 font-bold text-white transition hover:bg-emerald-700 disabled:opacity-60"
                        >
                          {proceedingId === app.id ? "Moving..." : "Proceed →"}
                        </button>
                        <button
                          type="button"
                          disabled={downloadingId === app.id}
                          onClick={() =>
                            handleDownload(
                              getApplicantResumeUrl(app.id),
                              app.resume_filename,
                              app.id
                            )
                          }
                          className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1.5 font-semibold text-indigo-700 transition hover:bg-indigo-600 hover:text-white disabled:opacity-60"
                        >
                          {downloadingId === app.id
                            ? "Downloading..."
                            : "Download Resume"}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedApp(
                              selectedApp?.id === app.id ? null : app
                            )
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          {selectedApp?.id === app.id ? "Hide" : "Details"}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Selected Applicant Inspector */}
          {selectedApp && (
            <div className="mt-4 space-y-4 rounded-2xl border border-indigo-200 bg-indigo-50/30 p-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-indigo-100 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {selectedApp.full_name}
                  </h3>
                  <p className="text-slate-600">
                    {selectedApp.email} · {selectedApp.phone}
                    {selectedApp.location ? ` · ${selectedApp.location}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={proceedingId === selectedApp.id}
                    onClick={() => handleProceed(selectedApp)}
                    className="rounded-lg bg-emerald-600 px-3 py-1.5 font-bold text-white hover:bg-emerald-700 disabled:opacity-60"
                  >
                    {proceedingId === selectedApp.id
                      ? "Moving..."
                      : "Proceed to Pipeline →"}
                  </button>
                  <button
                    type="button"
                    disabled={downloadingId === selectedApp.id}
                    onClick={() =>
                      handleDownload(
                        getApplicantResumeUrl(selectedApp.id),
                        selectedApp.resume_filename,
                        selectedApp.id
                      )
                    }
                    className="rounded-lg bg-indigo-600 px-3 py-1.5 font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
                  >
                    Download {selectedApp.resume_filename}
                  </button>
                </div>
              </div>

              {selectedApp.cover_note && (
                <div>
                  <p className="mb-1 font-bold text-slate-700">Cover Note</p>
                  <p className="rounded-xl bg-white p-3 leading-relaxed text-slate-700 ring-1 ring-slate-200">
                    {selectedApp.cover_note}
                  </p>
                </div>
              )}

              {selectedApp.scoring_data && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-xl bg-white p-3.5 ring-1 ring-slate-200">
                    <p className="mb-2 font-bold text-emerald-800">
                      Matched Required Skills (
                      {selectedApp.scoring_data.matched_required_skills.length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedApp.scoring_data.matched_required_skills.map(
                        (s) => (
                          <span
                            key={s}
                            className="rounded bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 ring-1 ring-emerald-200"
                          >
                            ✓ {s}
                          </span>
                        )
                      )}
                    </div>
                  </div>
                  <div className="rounded-xl bg-white p-3.5 ring-1 ring-slate-200">
                    <p className="mb-2 font-bold text-rose-800">
                      Missing Required Skills (
                      {selectedApp.scoring_data.missing_required_skills.length})
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedApp.scoring_data.missing_required_skills.length ? (
                        selectedApp.scoring_data.missing_required_skills.map(
                          (s) => (
                            <span
                              key={s}
                              className="rounded bg-rose-50 px-2 py-0.5 font-semibold text-rose-700 ring-1 ring-rose-200"
                            >
                              ✕ {s}
                            </span>
                          )
                        )
                      ) : (
                        <span className="text-emerald-700">
                          All required skills matched!
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {selectedApp.extracted_text && (
                <div>
                  <p className="mb-1 font-bold text-slate-700">
                    Extracted Resume Text
                  </p>
                  <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded-xl bg-slate-900 p-3 font-mono text-[11px] text-slate-100">
                    {selectedApp.extracted_text}
                  </pre>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </main>
  );
}

export default function JobResponsesPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-center text-sm text-slate-500">
          Loading responses...
        </div>
      }
    >
      <RoleGuard allowedRole="recruiter">
        <JobResponsesContent />
      </RoleGuard>
    </Suspense>
  );
}
