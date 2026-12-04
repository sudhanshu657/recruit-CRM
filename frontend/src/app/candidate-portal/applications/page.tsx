"use client";

import Link from "next/link";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { RoleGuard } from "@/components/RoleGuard";
import { fetchCandidateApplications } from "@/lib/api";
import type {
  CandidateApplicationTracking,
  CandidateStageStatus,
} from "@/types/resume";

type StatusFilter = "all" | CandidateStageStatus;

function statusBadge(item: CandidateApplicationTracking): {
  label: string;
  classes: string;
  pulse?: boolean;
} {
  if (item.stage_status === "hired") {
    return {
      label: "Selected ✓",
      classes: "border-emerald-300 bg-emerald-50 text-emerald-800",
    };
  }
  if (item.stage_status === "in_progress") {
    return {
      label: item.current_round_title
        ? `In Pipeline · ${item.current_round_title}`
        : "In Hiring Pipeline",
      classes: "border-indigo-300 bg-indigo-50 text-indigo-800",
      pulse: true,
    };
  }
  if (item.stage_status === "rejected") {
    return {
      label: "Not Selected",
      classes: "border-rose-200 bg-rose-50 text-rose-700",
    };
  }
  return {
    label: "Applied · Under Review",
    classes: "border-amber-200 bg-amber-50 text-amber-800",
  };
}

function ApplicationsHistoryContent() {
  const [applications, setApplications] = useState<CandidateApplicationTracking[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>("");

  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const syncApplications = useCallback(async (isInitial: boolean) => {
    if (!isInitial) setRefreshing(true);
    try {
      const list = await fetchCandidateApplications();
      setApplications(list);
      setError(null);
      setLastSyncedAt(
        new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
        })
      );
    } catch (err) {
      if (isInitial) {
        setError(
          err instanceof Error
            ? err.message
            : "Unable to load your application history right now."
        );
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchCandidateApplications()
      .then((list) => {
        if (!active) return;
        setApplications(list);
        setError(null);
        setLastSyncedAt(
          new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })
        );
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load your application history right now."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    // Real-time background sync every 5 seconds while tab is visible
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void syncApplications(false);
      }
    }, 5000);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [syncApplications]);

  const counts = useMemo(() => {
    return {
      total: applications.length,
      in_progress: applications.filter((a) => a.stage_status === "in_progress")
        .length,
      hired: applications.filter((a) => a.stage_status === "hired").length,
      applied: applications.filter((a) => a.stage_status === "applied").length,
      rejected: applications.filter((a) => a.stage_status === "rejected").length,
    };
  }, [applications]);

  const filteredApplications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return applications.filter((item) => {
      if (statusFilter !== "all" && item.stage_status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return `${item.job_title} ${item.department} ${item.location} ${item.current_round_title || ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [applications, statusFilter, searchQuery]);

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      {/* Header */}
      <section className="rounded-3xl border border-indigo-100 bg-gradient-to-br from-white via-indigo-50/40 to-emerald-50/40 p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
              <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
              Live Pipeline Tracking{lastSyncedAt ? ` · Synced ${lastSyncedAt}` : ""}
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              My Application History & Live Status
            </h1>
            <p className="text-sm text-slate-600">
              Track every role you applied for and see real-time updates whenever the hiring team moves you across interview rounds or marks you Selected.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={refreshing}
              onClick={() => syncApplications(false)}
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 shadow-2xs transition hover:border-indigo-300 hover:text-indigo-700 disabled:opacity-60"
            >
              <span className={refreshing ? "animate-spin" : ""}>↻</span>
              {refreshing ? "Syncing..." : "Refresh Now"}
            </button>
            <Link
              href="/candidate-portal"
              className="rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm shadow-indigo-200 transition hover:bg-indigo-700"
            >
              Browse Open Roles →
            </Link>
          </div>
        </div>
      </section>

      {/* Metrics Strip */}
      <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Total Applied
          </span>
          <span className="mt-1 block text-2xl font-extrabold text-slate-900">
            {loading ? "—" : counts.total}
          </span>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            In Pipeline
          </span>
          <span className="mt-1 block text-2xl font-extrabold text-indigo-600">
            {loading ? "—" : counts.in_progress}
          </span>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Selected
          </span>
          <span className="mt-1 block text-2xl font-extrabold text-emerald-600">
            {loading ? "—" : counts.hired}
          </span>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Under Review
          </span>
          <span className="mt-1 block text-2xl font-extrabold text-amber-600">
            {loading ? "—" : counts.applied}
          </span>
        </div>
      </section>

      {/* Filters & Search */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "all", label: `All (${counts.total})` },
              { id: "in_progress", label: `In Pipeline (${counts.in_progress})` },
              { id: "hired", label: `Selected (${counts.hired})` },
              { id: "applied", label: `Under Review (${counts.applied})` },
              { id: "rejected", label: `Not Selected (${counts.rejected})` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                statusFilter === tab.id
                  ? "bg-indigo-600 text-white shadow-2xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search role, department, or round..."
          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:bg-white sm:w-64"
        />
      </section>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Applications List */}
      {loading ? (
        <div className="flex min-h-[260px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
            Loading your applications...
          </div>
        </div>
      ) : filteredApplications.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-base font-bold text-slate-800">
            {applications.length === 0
              ? "You haven't applied to any roles yet"
              : "No applications match your filter"}
          </p>
          <p className="mt-1 text-sm text-slate-500">
            {applications.length === 0
              ? "Explore open roles and submit your application to track your progress in real time."
              : "Try clearing the search query or selecting All above."}
          </p>
          {applications.length === 0 && (
            <Link
              href="/candidate-portal"
              className="mt-5 inline-flex rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-700"
            >
              Explore Open Roles →
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {filteredApplications.map((item) => {
            const badge = statusBadge(item);
            const currentRoundIdx = item.current_round_id
              ? item.rounds.findIndex((r) => r.id === item.current_round_id)
              : -1;

            return (
              <article
                key={item.application_id}
                className={`rounded-2xl border bg-white p-6 shadow-xs transition ${
                  item.stage_status === "hired"
                    ? "border-emerald-300 ring-1 ring-emerald-200/70"
                    : item.stage_status === "in_progress"
                    ? "border-indigo-200"
                    : "border-slate-200"
                }`}
              >
                {/* Card Header */}
                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-extrabold text-slate-900">
                        {item.job_title}
                      </h2>
                      {item.employment_type && (
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                          {item.employment_type}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      {[item.department, item.location].filter(Boolean).join(" · ") ||
                        "Open Position"}{" "}
                      · Applied{" "}
                      {new Date(item.applied_at).toLocaleDateString()} · Resume:{" "}
                      <span className="font-medium text-slate-700">
                        {item.resume_filename}
                      </span>
                    </p>
                  </div>

                  <span
                    className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-bold ${badge.classes}`}
                  >
                    {badge.pulse && (
                      <span className="h-2 w-2 animate-pulse rounded-full bg-indigo-600" />
                    )}
                    {badge.label}
                  </span>
                </div>

                {/* Live Congratulations Banner if Selected */}
                {item.stage_status === "hired" && (
                  <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
                    Congratulations! You have been marked Selected for{" "}
                    <span className="font-extrabold">{item.job_title}</span>.
                    The recruiting team will reach out with final onboarding details.
                  </div>
                )}

                {/* Scheduled Interview Callout */}
                {(item.scheduled_at || item.interviewer || item.meeting_link) &&
                  item.stage_status === "in_progress" && (
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs">
                      <div className="space-y-0.5 text-indigo-950">
                        <p className="font-extrabold">
                          Upcoming Stage: {item.current_round_title || "Interview Round"}
                        </p>
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-indigo-800">
                          {item.scheduled_at && (
                            <span>
                              <strong className="font-semibold">Scheduled:</strong>{" "}
                              {item.scheduled_at}
                            </span>
                          )}
                          {item.interviewer && (
                            <span>
                              <strong className="font-semibold">Interviewer:</strong>{" "}
                              {item.interviewer}
                            </span>
                          )}
                        </div>
                      </div>
                      {item.meeting_link && (
                        <a
                          href={item.meeting_link}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow-2xs transition hover:bg-indigo-700"
                        >
                          Join Interview / Link ↗
                        </a>
                      )}
                    </div>
                  )}

                {/* Show Pipeline Stages ONLY after recruiter moves candidate into the pipeline */}
                {item.stage_status === "applied" || item.rounds.length === 0 ? (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-xs text-slate-600">
                    <span>
                      Your application has been submitted and is currently under review by the hiring team.
                    </span>
                    <span className="font-mono text-[11px] font-semibold text-slate-400">
                      Ref: {item.application_id}
                    </span>
                  </div>
                ) : (
                <div className="mt-5">
                  <div className="mb-3 flex items-center justify-between text-[11px] font-bold uppercase tracking-wide text-slate-400">
                    <span>Hiring Pipeline Stages</span>
                    <span>Ref: {item.application_id}</span>
                  </div>

                  <div className="flex flex-wrap items-stretch gap-2.5">
                    {/* Stage 0: Applied */}
                    <div className="flex min-w-[130px] flex-1 flex-col justify-between rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-bold uppercase text-emerald-700">
                          Submitted
                        </span>
                        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-bold text-white">
                          ✓
                        </span>
                      </div>
                      <p className="mt-1.5 text-xs font-bold text-slate-900">
                        Applied
                      </p>
                    </div>

                    {/* Rounds 1..N */}
                    {item.rounds.map((round, rIdx) => {
                      const isCompleted =
                        item.stage_status === "hired" ||
                        (item.stage_status === "in_progress" &&
                          currentRoundIdx > rIdx) ||
                        (item.stage_status === "rejected" &&
                          currentRoundIdx > rIdx);
                      const isCurrent =
                        item.stage_status === "in_progress" &&
                        currentRoundIdx === rIdx;
                      const isRejectedHere =
                        item.stage_status === "rejected" &&
                        currentRoundIdx === rIdx;

                      return (
                        <div
                          key={round.id}
                          className={`flex min-w-[155px] flex-1 flex-col justify-between rounded-xl border p-3 transition ${
                            isCurrent
                              ? "border-indigo-500 bg-indigo-50/90 ring-2 ring-indigo-300/60"
                              : isCompleted
                              ? "border-emerald-200 bg-emerald-50/70"
                              : isRejectedHere
                              ? "border-rose-300 bg-rose-50"
                              : "border-slate-200 bg-slate-50/60"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-[10px] font-bold uppercase ${
                                isCurrent
                                  ? "text-indigo-700"
                                  : isCompleted
                                  ? "text-emerald-700"
                                  : isRejectedHere
                                  ? "text-rose-700"
                                  : "text-slate-400"
                              }`}
                            >
                              Round {rIdx + 1}
                            </span>
                            {isCompleted ? (
                              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-bold text-white">
                                ✓
                              </span>
                            ) : isCurrent ? (
                              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-600">
                                <span className="h-2 w-2 animate-ping rounded-full bg-white" />
                              </span>
                            ) : isRejectedHere ? (
                              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
                                ×
                              </span>
                            ) : (
                              <span className="h-4 w-4 rounded-full border-2 border-slate-300 bg-white" />
                            )}
                          </div>
                          <p
                            className={`mt-1.5 text-xs font-bold ${
                              isCurrent
                                ? "text-indigo-900"
                                : isCompleted
                                ? "text-slate-900"
                                : "text-slate-500"
                            }`}
                          >
                            {round.title}
                          </p>
                          <p className="mt-0.5 text-[10px] text-slate-400">
                            {isCurrent
                              ? "Current Stage"
                              : isCompleted
                              ? "Completed"
                              : round.round_type}
                          </p>
                        </div>
                      );
                    })}

                    {/* Final Decision Node */}
                    <div
                      className={`flex min-w-[135px] flex-1 flex-col justify-between rounded-xl border p-3 ${
                        item.stage_status === "hired"
                          ? "border-emerald-400 bg-emerald-100/70 ring-2 ring-emerald-300/60"
                          : item.stage_status === "rejected"
                          ? "border-rose-300 bg-rose-50"
                          : "border-slate-200 bg-slate-50/60"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span
                          className={`text-[10px] font-bold uppercase ${
                            item.stage_status === "hired"
                              ? "text-emerald-800"
                              : item.stage_status === "rejected"
                              ? "text-rose-700"
                              : "text-slate-400"
                          }`}
                        >
                          Decision
                        </span>
                        {item.stage_status === "hired" ? (
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-[10px] font-bold text-white">
                            ✓
                          </span>
                        ) : item.stage_status === "rejected" ? (
                          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-[10px] font-bold text-white">
                            ×
                          </span>
                        ) : (
                          <span className="h-4 w-4 rounded-full border-2 border-slate-300 bg-white" />
                        )}
                      </div>
                      <p
                        className={`mt-1.5 text-xs font-bold ${
                          item.stage_status === "hired"
                            ? "text-emerald-900"
                            : item.stage_status === "rejected"
                            ? "text-rose-800"
                            : "text-slate-500"
                        }`}
                      >
                        {item.stage_status === "hired"
                          ? "Selected"
                          : item.stage_status === "rejected"
                          ? "Not Selected"
                          : "Final Offer"}
                      </p>
                    </div>
                  </div>
                </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}

export default function CandidateApplicationsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-12 text-center text-sm text-slate-500">
          Loading application history...
        </div>
      }
    >
      <RoleGuard allowedRole="candidate">
        <ApplicationsHistoryContent />
      </RoleGuard>
    </Suspense>
  );
}
