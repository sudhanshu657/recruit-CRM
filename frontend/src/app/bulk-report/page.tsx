"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { BulkReportView } from "@/components/BulkReportView";
import { RoleGuard } from "@/components/RoleGuard";
import { fetchJobs } from "@/lib/api";
import type { JobPost } from "@/types/resume";

function BulkReportContent() {
  const searchParams = useSearchParams();
  const initialJobParam = searchParams.get("jobId") || "";

  const [jobs, setJobs] = useState<JobPost[]>([]);
  const [selectedJobId, setSelectedJobId] = useState(initialJobParam);
  const [loading, setLoading] = useState(true);
  const [backendError, setBackendError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let active = true;
    fetchJobs()
      .then((jobList) => {
        if (!active) return;
        setJobs(jobList);
        setBackendError(null);
        setSelectedJobId((prev) => {
          if (prev && jobList.some((j) => j.id === prev)) return prev;
          if (initialJobParam && jobList.some((j) => j.id === initialJobParam)) {
            return initialJobParam;
          }
          return jobList[0]?.id || "";
        });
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
  }, [reloadNonce, initialJobParam]);

  const handleRetry = () => {
    setLoading(true);
    setBackendError(null);
    setReloadNonce((n) => n + 1);
  };

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <div className="mb-1 flex items-center gap-2 text-xs font-medium text-slate-500">
            <Link href="/" className="hover:text-indigo-600">
              Home
            </Link>
            <span>/</span>
            <Link href="/resume-scorer" className="hover:text-indigo-600">
              Resume Uploader
            </Link>
            <span>/</span>
            <span className="font-semibold text-slate-800">Bulk Report</span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            Bulk Resume Screening & Top Matchers Report
          </h1>
          <p className="text-sm text-slate-500">
            Upload multiple candidate resumes to automatically rank everyone and spotlight the Top 3 best matches.
          </p>
        </div>

        <Link
          href={
            selectedJobId
              ? `/resume-scorer?jobId=${encodeURIComponent(selectedJobId)}`
              : "/resume-scorer"
          }
          className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 shadow-2xs transition hover:border-indigo-300 hover:text-indigo-700"
        >
          ← Single Resume Scorer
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
            Loading job postings...
          </div>
        </div>
      ) : (
        <BulkReportView
          jobs={jobs}
          selectedJobId={selectedJobId}
          onChangeJobId={setSelectedJobId}
        />
      )}
    </main>
  );
}

export default function BulkReportPage() {
  return (
    <RoleGuard allowedRole="recruiter">
      <Suspense
        fallback={
          <div className="mx-auto max-w-7xl px-4 py-12 text-center text-sm text-slate-500">
            Loading Bulk Report...
          </div>
        }
      >
        <BulkReportContent />
      </Suspense>
    </RoleGuard>
  );
}
