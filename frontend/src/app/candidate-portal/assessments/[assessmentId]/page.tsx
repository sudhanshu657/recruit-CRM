"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { RoleGuard } from "@/components/RoleGuard";
import { fetchCandidateAssessmentDetail } from "@/lib/api";
import type { CandidateAssignedAssessment } from "@/types/resume";

function AssessmentOverviewContent() {
  const params = useParams<{ assessmentId: string }>();
  const router = useRouter();
  const assessmentId = decodeURIComponent(params.assessmentId || "");

  const [detail, setDetail] = useState<CandidateAssignedAssessment | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [agreed, setAgreed] = useState(false);
  const [launching, setLaunching] = useState(false);

  useEffect(() => {
    if (!assessmentId) return;
    let active = true;
    fetchCandidateAssessmentDetail(assessmentId)
      .then((data) => {
        if (!active) return;
        setDetail(data);
        setError(null);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Assessment details could not be loaded."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [assessmentId]);

  if (loading) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <div className="flex min-h-[280px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
            Loading assessment details...
          </div>
        </div>
      </main>
    );
  }

  if (error || !detail) {
    return (
      <main className="mx-auto max-w-4xl space-y-4 px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
          <p className="font-bold">{error || "Assessment not found."}</p>
          <Link
            href="/candidate-portal/assessments"
            className="mt-4 inline-flex rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
          >
            ← Back to My Assessments
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/candidate-portal/assessments"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-indigo-600"
        >
          ← Back to My Assessments
        </Link>
        <span className="rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
          {detail.job_title} · {detail.round_title}
        </span>
      </div>

      {/* Main Assessment Overview Card */}
      <section className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9">
        <div className="border-b border-slate-100 pb-5">
          <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
            Pre-Test Instructions & Overview
          </span>
          <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
            {detail.assessment_title}
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Assigned for <strong className="text-slate-700">{detail.job_title}</strong>
            {detail.department ? ` (${detail.department})` : ""} · Pipeline Stage:{" "}
            <strong className="text-indigo-700">{detail.round_title}</strong>
          </p>
        </div>

        {/* Description */}
        {detail.description && (
          <div className="mt-5 rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
            <h2 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Assessment Description
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-800">
              {detail.description}
            </p>
          </div>
        )}

        {/* Key Details Grid */}
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 text-center">
            <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Duration
            </span>
            <span className="mt-1 block text-xl font-extrabold text-slate-900">
              {detail.duration_minutes} mins
            </span>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 text-center">
            <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Questions
            </span>
            <span className="mt-1 block text-xl font-extrabold text-indigo-600">
              {detail.question_count}
            </span>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 text-center">
            <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Total Marks
            </span>
            <span className="mt-1 block text-xl font-extrabold text-slate-900">
              {detail.total_marks}
            </span>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 text-center">
            <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
              Passing Marks
            </span>
            <span className="mt-1 block text-xl font-extrabold text-emerald-600">
              {detail.passing_marks}
            </span>
          </div>
        </div>

        {/* Important Conditions & Rules */}
        <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50/60 p-5">
          <h2 className="text-sm font-extrabold text-amber-950">
            Important Instructions & Test Conditions
          </h2>
          <ul className="mt-3 space-y-2 text-xs leading-relaxed text-amber-900">
            <li className="flex items-start gap-2">
              <span className="mt-0.5 font-bold text-amber-700">1.</span>
              <span>
                You will have <strong>{detail.duration_minutes} minutes</strong>{" "}
                to complete all <strong>{detail.question_count}</strong>{" "}
                questions. The countdown timer starts immediately once you begin.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-0.5 font-bold text-amber-700">2.</span>
              <span>
                Questions include <strong>Single Choice</strong> (1 correct
                option) and <strong>Multiple Choice</strong> (select all correct
                options). Marks are displayed next to each question.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-0.5 font-bold text-amber-700">3.</span>
              <span>
                Do <strong>not</strong> refresh, close the browser tab, or
                navigate away during an active attempt.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-0.5 font-bold text-amber-700">4.</span>
              <span>
                Ensure a stable internet connection and a quiet environment
                before clicking <strong>Ready to Begin Test</strong>.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="mt-0.5 font-bold text-amber-700">5.</span>
              <span>
                Your assessment will be submitted automatically when the timer
                expires or when you click Submit.
              </span>
            </li>
          </ul>
        </div>

        {/* Readiness Checkbox & Start Button */}
        <div className="mt-6 space-y-4 border-t border-slate-100 pt-5">
          {detail.status === "completed" ? (
            <div className="space-y-4">
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
                You have already completed &ldquo;{detail.assessment_title}&rdquo; with a score of{" "}
                <span className="font-extrabold">
                  {detail.score_obtained ?? 0} / {detail.total_marks}
                </span>
                .
              </div>
              <Link
                href="/candidate-portal/assessments"
                className="inline-flex rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                ← Back to My Assessments
              </Link>
            </div>
          ) : (
            <>
              <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs font-semibold text-slate-800">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                I have read all the instructions and conditions above and am ready to take this assessment.
              </label>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <Link
                  href="/candidate-portal/assessments"
                  className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  ← Back
                </Link>
                <button
                  type="button"
                  disabled={!agreed || launching}
                  onClick={() => {
                    setLaunching(true);
                    if (
                      typeof document !== "undefined" &&
                      document.documentElement.requestFullscreen
                    ) {
                      document.documentElement
                        .requestFullscreen()
                        .catch(() => undefined);
                    }
                    router.push(
                      `/candidate-portal/assessments/${encodeURIComponent(
                        assessmentId
                      )}/attempt`
                    );
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white shadow-sm shadow-emerald-200 transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {launching ? "Launching Test..." : "Ready to Begin Test →"}
                </button>
              </div>
            </>
          )}
        </div>
      </section>
    </main>
  );
}

export default function CandidateAssessmentDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-4 py-12 text-center text-sm text-slate-500">
          Loading assessment instructions...
        </div>
      }
    >
      <RoleGuard allowedRole="candidate">
        <AssessmentOverviewContent />
      </RoleGuard>
    </Suspense>
  );
}
