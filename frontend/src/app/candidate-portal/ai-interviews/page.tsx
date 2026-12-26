"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { RoleGuard } from "@/components/RoleGuard";
import { fetchCandidateAIInterviews } from "@/lib/api";
import type { AIInterviewRoomOut } from "@/types/resume";

function CandidateAIInterviewsContent() {
  const [items, setItems] = useState<AIInterviewRoomOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchCandidateAIInterviews()
      .then((list) => {
        if (active) {
          setItems(list);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load your AI interviews."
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
      <section className="rounded-3xl border border-indigo-100 bg-gradient-to-br from-white via-indigo-50/40 to-violet-50/40 p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
              AI Bot Screening
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              My AI Interviews
            </h1>
            <p className="text-sm text-slate-600">
              Complete your first-round AI bot interviews at your convenience. Each session is tailored to the role and your resume.
            </p>
          </div>
          <Link
            href="/candidate-portal/applications"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
          >
            ← My Applications
          </Link>
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        {loading ? (
          <div className="flex min-h-[220px] items-center justify-center">
            <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
              Loading your AI interviews...
            </div>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-12 text-center">
            <h2 className="text-base font-bold text-slate-800">
              No AI interviews assigned yet
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              When a recruiter invites you to an AI bot screening interview, it will appear here.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 p-5 transition hover:border-indigo-200 hover:shadow-xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                      {item.bot_persona}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                        item.status === "completed"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : item.status === "in_progress"
                          ? "border-sky-200 bg-sky-50 text-sky-700"
                          : "border-amber-200 bg-amber-50 text-amber-700"
                      }`}
                    >
                      {item.status === "completed"
                        ? "Completed"
                        : item.status === "in_progress"
                        ? "In Progress"
                        : "Invited"}
                    </span>
                  </div>
                  <h3 className="mt-2 text-lg font-extrabold text-slate-900">
                    {item.job_title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {item.total_questions} questions · {item.duration_minutes} mins · {item.difficulty}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-4">
                  {item.status === "completed" ? (
                    <span className="text-xs font-bold text-emerald-700">
                      Score: {item.ai_interview_score ?? "—"}/100
                    </span>
                  ) : (
                    <span className="text-xs text-slate-500">
                      Ready when you are
                    </span>
                  )}
                  <Link
                    href={`/ai-interview-room/${item.id}`}
                    className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
                  >
                    {item.status === "completed"
                      ? "View Summary →"
                      : item.status === "in_progress"
                      ? "Resume Interview →"
                      : "Start AI Interview →"}
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}

export default function CandidateAIInterviewsPage() {
  return (
    <RoleGuard allowedRole="candidate">
      <Suspense
        fallback={
          <div className="mx-auto flex min-h-[320px] max-w-6xl items-center justify-center">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
          </div>
        }
      >
        <CandidateAIInterviewsContent />
      </Suspense>
    </RoleGuard>
  );
}
