"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { RoleGuard } from "@/components/RoleGuard";
import { fetchCandidateAssessments } from "@/lib/api";
import type { CandidateAssignedAssessment } from "@/types/resume";

function CandidateAssessmentsContent() {
  const [items, setItems] = useState<CandidateAssignedAssessment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchCandidateAssessments()
      .then((list) => {
        if (!active) return;
        setItems(list);
        setError(null);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load your assigned assessments right now."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      {/* Header */}
      <section className="rounded-3xl border border-indigo-100 bg-gradient-to-br from-white via-indigo-50/40 to-emerald-50/40 p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
              Candidate Assessments
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              My Assessments
            </h1>
            <p className="text-sm text-slate-600">
              View all technical assessments assigned to your active hiring pipeline rounds. Click the green play button to review instructions and start.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/candidate-portal/applications"
              className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
            >
              ← My Applications
            </Link>
            <Link
              href="/candidate-portal"
              className="rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm shadow-indigo-200 hover:bg-indigo-700"
            >
              Open Positions
            </Link>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Assessments Table */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        {loading ? (
          <div className="flex min-h-[240px] items-center justify-center">
            <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
              Loading your assessments...
            </div>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-12 text-center">
            <h2 className="text-base font-bold text-slate-800">
              No assessments assigned yet
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Once a recruiter moves your application into an interview round that includes an assessment, it will appear here automatically.
            </p>
            <Link
              href="/candidate-portal/applications"
              className="mt-5 inline-flex rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-700"
            >
              View My Applications →
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  <th className="px-3.5 py-3">S.No</th>
                  <th className="px-3.5 py-3">Assessment</th>
                  <th className="px-3.5 py-3">Job Role</th>
                  <th className="px-3.5 py-3">Pipeline Round</th>
                  <th className="px-3.5 py-3">Duration</th>
                  <th className="px-3.5 py-3">Questions & Marks</th>
                  <th className="px-3.5 py-3">Status</th>
                  <th className="px-3.5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((item, idx) => (
                  <tr
                    key={`${item.pipeline_entry_id}-${item.assessment_id}`}
                    className="transition hover:bg-slate-50/80"
                  >
                    <td className="px-3.5 py-4 font-extrabold text-slate-700">
                      {idx + 1}
                    </td>
                    <td className="px-3.5 py-4">
                      <p className="text-sm font-bold text-slate-900">
                        {item.assessment_title}
                      </p>
                      {item.description && (
                        <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
                          {item.description}
                        </p>
                      )}
                    </td>
                    <td className="px-3.5 py-4">
                      <p className="font-bold text-slate-800">
                        {item.job_title}
                      </p>
                      {item.department && (
                        <p className="text-[11px] text-slate-500">
                          {item.department}
                        </p>
                      )}
                    </td>
                    <td className="px-3.5 py-4">
                      <span className="inline-flex rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-semibold text-indigo-700">
                        {item.round_title}
                      </span>
                    </td>
                    <td className="px-3.5 py-4 font-semibold text-slate-700">
                      {item.duration_minutes} mins
                    </td>
                    <td className="px-3.5 py-4 text-slate-700">
                      <span className="font-bold">{item.question_count}</span> Qs ·{" "}
                      <span className="font-bold text-indigo-700">
                        {item.total_marks}
                      </span>{" "}
                      marks
                    </td>
                    <td className="px-3.5 py-4">
                      {item.status === "completed" ? (
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 font-bold ${
                            item.passed
                              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "border-slate-200 bg-slate-100 text-slate-700"
                          }`}
                        >
                          Completed ({item.score_obtained ?? 0}/{item.total_marks})
                        </span>
                      ) : (
                        <span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 font-bold text-amber-800">
                          Ready to Start
                        </span>
                      )}
                    </td>
                    <td className="px-3.5 py-4 text-right">
                      {item.status === "completed" ? (
                        <span
                          title="Assessment already submitted"
                          className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-emerald-200 bg-emerald-50 text-emerald-600"
                        >
                          <svg
                            className="h-4 w-4"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth={2.5}
                            viewBox="0 0 24 24"
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M5 13l4 4L19 7"
                            />
                          </svg>
                        </span>
                      ) : (
                        <Link
                          href={`/candidate-portal/assessments/${encodeURIComponent(
                            item.assessment_id
                          )}`}
                          title={`Open ${item.assessment_title}`}
                          aria-label={`Start ${item.assessment_title}`}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-emerald-600 text-white shadow-sm shadow-emerald-200 transition hover:scale-105 hover:bg-emerald-700"
                        >
                          <svg
                            className="ml-0.5 h-4 w-4"
                            fill="currentColor"
                            viewBox="0 0 24 24"
                          >
                            <path d="M8 5v14l11-7z" />
                          </svg>
                        </Link>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

export default function CandidateAssessmentsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-12 text-center text-sm text-slate-500">
          Loading assessments...
        </div>
      }
    >
      <RoleGuard allowedRole="candidate">
        <CandidateAssessmentsContent />
      </RoleGuard>
    </Suspense>
  );
}
