"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { JobsTab } from "@/components/JobsTab";
import { RoleGuard } from "@/components/RoleGuard";
import {
  createJob,
  deleteJob,
  fetchApplicationCounts,
  fetchJobs,
  fetchTemplates,
  updateJob,
} from "@/lib/api";
import type { JobPayload, JobPost, JobTemplate } from "@/types/resume";

function JobsContent() {
  const router = useRouter();
  const [templates, setTemplates] = useState<JobTemplate[]>([]);
  const [jobs, setJobs] = useState<JobPost[]>([]);
  const [applicationCounts, setApplicationCounts] = useState<
    Record<string, number>
  >({});
  const [loading, setLoading] = useState(true);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchTemplates(),
      fetchJobs(),
      fetchApplicationCounts().catch(() => ({})),
    ])
      .then(([tplList, jobList, counts]) => {
        if (!active) return;
        setTemplates(tplList);
        setJobs(jobList);
        setApplicationCounts(counts);
        setBackendError(null);
      })
      .catch((err) => {
        if (!active) return;
        setBackendError(
          err instanceof Error
            ? err.message
            : "Unable to connect to the screening service."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reloadNonce]);

  const handleRetry = () => {
    setLoading(true);
    setBackendError(null);
    setReloadNonce((n) => n + 1);
  };

  const handleCreateJob = async (payload: JobPayload) => {
    const created = await createJob(payload);
    setJobs((prev) => [created, ...prev]);
  };

  const handleUpdateJob = async (jobId: string, payload: JobPayload) => {
    const updated = await updateJob(jobId, payload);
    setJobs((prev) => prev.map((j) => (j.id === jobId ? updated : j)));
  };

  const handleDeleteJob = async (jobId: string) => {
    await deleteJob(jobId);
    setJobs((prev) => prev.filter((j) => j.id !== jobId));
  };

  const handleSelectJobForScoring = (jobId: string) => {
    router.push(`/resume-scorer?jobId=${encodeURIComponent(jobId)}`);
  };

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="mb-1 flex items-center gap-2 text-xs font-medium text-slate-500">
            <Link href="/" className="hover:text-indigo-600">
              Home
            </Link>
            <span>/</span>
            <span className="font-semibold text-slate-800">
              Job Post Templates
            </span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Job Post Templates & Requirements
          </h1>
          <p className="text-sm text-slate-500">
            Select a role template or publish a custom job posting, then score candidate resumes against it.
          </p>
        </div>

        <Link
          href="/resume-scorer"
          className="inline-flex items-center gap-2 rounded-xl border border-indigo-200 bg-white px-4 py-2.5 text-xs font-bold text-indigo-700 shadow-2xs transition hover:bg-indigo-600 hover:text-white"
        >
          Go to Resume Uploader →
        </Link>
      </div>

      {backendError && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
          <div>
            <p className="font-bold">Screening service is temporarily unavailable</p>
            <p className="mt-0.5 text-xs">{backendError}</p>
          </div>
          <button
            type="button"
            onClick={handleRetry}
            className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-700"
          >
            Retry
          </button>
        </div>
      )}

      {loading ? (
        <div className="flex min-h-[320px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
            Loading job templates and postings...
          </div>
        </div>
      ) : (
        <JobsTab
          templates={templates}
          jobs={jobs}
          applicationCounts={applicationCounts}
          onCreateJob={handleCreateJob}
          onUpdateJob={handleUpdateJob}
          onDeleteJob={handleDeleteJob}
          onSelectJobForScoring={handleSelectJobForScoring}
        />
      )}
    </main>
  );
}

export default function JobsPage() {
  return (
    <RoleGuard allowedRole="recruiter">
      <JobsContent />
    </RoleGuard>
  );
}
