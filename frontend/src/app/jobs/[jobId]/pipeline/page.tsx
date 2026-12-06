"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { RoleGuard } from "@/components/RoleGuard";
import {
  fetchAssessments,
  fetchJobPipeline,
  removePipelineCandidate,
  saveJobPipelineRounds,
  updatePipelineCandidate,
} from "@/lib/api";
import type {
  AssessmentOut,
  JobPost,
  PipelineCandidateOut,
  PipelineRound,
} from "@/types/resume";

const ROUND_TYPES = [
  "Phone Call",
  "Technical Assessment",
  "Virtual Interview",
  "HR Round",
  "Assignment",
  "On-Site Interview",
  "Custom",
];

function roundTypeBadge(roundType: string): string {
  const low = roundType.toLowerCase();
  if (low.includes("phone")) return "bg-sky-50 text-sky-700 border-sky-200";
  if (low.includes("assessment") || low.includes("assignment"))
    return "bg-violet-50 text-violet-700 border-violet-200";
  if (low.includes("virtual") || low.includes("interview"))
    return "bg-indigo-50 text-indigo-700 border-indigo-200";
  if (low.includes("hr")) return "bg-emerald-50 text-emerald-700 border-emerald-200";
  return "bg-slate-100 text-slate-700 border-slate-200";
}

function JobPipelineContent() {
  const params = useParams<{ jobId: string }>();
  const jobId = decodeURIComponent(params.jobId || "");

  const [job, setJob] = useState<JobPost | null>(null);
  const [rounds, setRounds] = useState<PipelineRound[]>([]);
  const [candidates, setCandidates] = useState<PipelineCandidateOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  // Round Editor state
  const [editingRounds, setEditingRounds] = useState(false);
  const [draftRounds, setDraftRounds] = useState<PipelineRound[]>([]);
  const [savingRounds, setSavingRounds] = useState(false);
  const [assessments, setAssessments] = useState<AssessmentOut[]>([]);
  const [assessmentPickerOpenIds, setAssessmentPickerOpenIds] = useState<
    Record<string, boolean>
  >({});

  // Drag-and-drop state
  const [draggingCandidateId, setDraggingCandidateId] = useState<string | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);

  // Schedule & Notes modal state
  const [schedulingCandidate, setSchedulingCandidate] =
    useState<PipelineCandidateOut | null>(null);
  const [schedDate, setSchedDate] = useState("");
  const [schedTime, setSchedTime] = useState("");
  const [schedInterviewer, setSchedInterviewer] = useState("");
  const [schedLink, setSchedLink] = useState("");
  const [schedNotes, setSchedNotes] = useState("");
  const [savingSchedule, setSavingSchedule] = useState(false);

  useEffect(() => {
    if (!jobId) return;
    let active = true;
    Promise.all([
      fetchJobPipeline(jobId),
      fetchAssessments().catch(() => [] as AssessmentOut[]),
    ])
      .then(([data, asmtList]) => {
        if (!active) return;
        setJob(data.job);
        setRounds(data.rounds);
        setDraftRounds(data.rounds);
        setCandidates(data.candidates);
        setAssessments(asmtList);
        setError(null);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load hiring pipeline."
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

  const counts = useMemo(() => {
    const activeCount = candidates.filter((c) => c.status === "in_progress").length;
    const hiredCount = candidates.filter((c) => c.status === "hired").length;
    const rejectedCount = candidates.filter((c) => c.status === "rejected").length;
    return {
      total: candidates.length,
      active: activeCount,
      hired: hiredCount,
      rejected: rejectedCount,
    };
  }, [candidates]);

  const openEditor = () => {
    setDraftRounds(rounds.map((r) => ({ ...r })));
    setEditingRounds(true);
    setBannerMsg(null);
  };

  const addDraftRound = () => {
    setDraftRounds((prev) => [
      ...prev,
      {
        id: `round-${Date.now().toString(36)}`,
        title: `Round ${prev.length + 1}`,
        round_type: "Virtual Interview",
        description: "",
      },
    ]);
  };

  const moveDraftRound = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= draftRounds.length) return;
    setDraftRounds((prev) => {
      const next = [...prev];
      const [removed] = next.splice(idx, 1);
      next.splice(target, 0, removed);
      return next;
    });
  };

  const handleSaveRounds = async () => {
    if (draftRounds.length === 0) {
      setError("A pipeline must have at least 1 round.");
      return;
    }
    if (draftRounds.some((r) => !r.title.trim())) {
      setError("Please give every round a title.");
      return;
    }
    setError(null);
    setSavingRounds(true);
    try {
      const updated = await saveJobPipelineRounds(jobId, draftRounds);
      setRounds(updated.rounds);
      setDraftRounds(updated.rounds);
      setCandidates(updated.candidates);
      setEditingRounds(false);
      setBannerMsg("Pipeline rounds saved successfully.");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save pipeline rounds."
      );
    } finally {
      setSavingRounds(false);
    }
  };

  const handleMoveCandidate = async (
    entry: PipelineCandidateOut,
    nextRoundId: string,
    nextStatus: "in_progress" | "hired" | "rejected" = "in_progress",
    targetLabel?: string
  ) => {
    const sameRound =
      nextStatus === "in_progress"
        ? entry.status === "in_progress" && entry.current_round_id === nextRoundId
        : entry.status === nextStatus;
    if (sameRound) return;

    setError(null);
    setBannerMsg(null);
    const snapshot = candidates;
    const clearFields = {
      scheduled_at: "",
      interviewer: "",
      meeting_link: "",
      notes: "",
    };
    setCandidates((prev) =>
      prev.map((c) =>
        c.id === entry.id
          ? {
              ...c,
              current_round_id: nextRoundId,
              status: nextStatus,
              ...clearFields,
            }
          : c
      )
    );
    try {
      const updated = await updatePipelineCandidate(entry.id, {
        current_round_id: nextRoundId,
        status: nextStatus,
        ...clearFields,
      });
      setCandidates((prev) =>
        prev.map((c) => (c.id === entry.id ? updated : c))
      );
      if (targetLabel) {
        setBannerMsg(`Moved ${entry.candidate_name} to ${targetLabel}.`);
      }
    } catch (err) {
      setCandidates(snapshot);
      setError(
        err instanceof Error ? err.message : "Failed to update candidate."
      );
    }
  };

  const handleCardDragStart = (
    e: React.DragEvent<HTMLElement>,
    entryId: string
  ) => {
    const targetEl = e.target as HTMLElement | null;
    if (targetEl && targetEl.closest("button, select, input, a")) {
      e.preventDefault();
      return;
    }
    e.dataTransfer.setData("text/plain", entryId);
    e.dataTransfer.effectAllowed = "move";
    setDraggingCandidateId(entryId);
  };

  const handleCardDragEnd = () => {
    setDraggingCandidateId(null);
    setDragOverTarget(null);
  };

  const handleZoneDragOver = (
    e: React.DragEvent<HTMLElement>,
    zoneKey: string
  ) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverTarget !== zoneKey) {
      setDragOverTarget(zoneKey);
    }
  };

  const handleZoneDragLeave = (
    e: React.DragEvent<HTMLElement>,
    zoneKey: string
  ) => {
    const related = e.relatedTarget as Node | null;
    if (related && e.currentTarget.contains(related)) return;
    setDragOverTarget((cur) => (cur === zoneKey ? null : cur));
  };

  const handleZoneDrop = (
    e: React.DragEvent<HTMLElement>,
    nextRoundId: string,
    nextStatus: "in_progress" | "hired" | "rejected",
    targetLabel: string
  ) => {
    e.preventDefault();
    const droppedId = e.dataTransfer.getData("text/plain") || draggingCandidateId;
    setDraggingCandidateId(null);
    setDragOverTarget(null);
    if (!droppedId) return;
    const entry = candidates.find((c) => c.id === droppedId);
    if (!entry) return;
    void handleMoveCandidate(entry, nextRoundId, nextStatus, targetLabel);
  };

  const handleRemoveCandidate = async (entryId: string) => {
    setError(null);
    try {
      await removePipelineCandidate(entryId);
      setCandidates((prev) => prev.filter((c) => c.id !== entryId));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to remove candidate."
      );
    }
  };

  const handleClearSchedule = async (entry: PipelineCandidateOut) => {
    setError(null);
    setBannerMsg(null);
    const snapshot = candidates;
    const clearFields = {
      scheduled_at: "",
      interviewer: "",
      meeting_link: "",
      notes: "",
    };
    setCandidates((prev) =>
      prev.map((c) => (c.id === entry.id ? { ...c, ...clearFields } : c))
    );
    try {
      const updated = await updatePipelineCandidate(entry.id, clearFields);
      setCandidates((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );
      setBannerMsg(`Cleared schedule & notes for ${entry.candidate_name}.`);
    } catch (err) {
      setCandidates(snapshot);
      setError(
        err instanceof Error ? err.message : "Failed to clear schedule & notes."
      );
    }
  };

  const openScheduleModal = (entry: PipelineCandidateOut) => {
    setSchedulingCandidate(entry);
    const raw = (entry.scheduled_at || "").trim();
    if (raw.includes(" at ")) {
      const [datePart, ...timeParts] = raw.split(" at ");
      setSchedDate(datePart.trim());
      setSchedTime(timeParts.join(" at ").trim());
    } else {
      setSchedDate(raw);
      setSchedTime("");
    }
    setSchedInterviewer(entry.interviewer || "");
    setSchedLink(entry.meeting_link || "");
    setSchedNotes(entry.notes || "");
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!schedulingCandidate) return;
    setSavingSchedule(true);
    setError(null);
    const combinedDateTime =
      schedDate.trim() && schedTime.trim()
        ? `${schedDate.trim()} at ${schedTime.trim()}`
        : schedDate.trim() || schedTime.trim();
    try {
      const updated = await updatePipelineCandidate(schedulingCandidate.id, {
        scheduled_at: combinedDateTime,
        interviewer: schedInterviewer.trim(),
        meeting_link: schedLink.trim(),
        notes: schedNotes.trim(),
        notify_candidate: true,
      });
      setCandidates((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );
      setSchedulingCandidate(null);
      setBannerMsg(
        updated.email
          ? `Scheduled & sent interview invite to ${updated.candidate_name}.`
          : `Updated schedule & notes for ${updated.candidate_name}.`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to save schedule."
      );
    } finally {
      setSavingSchedule(false);
    }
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
            <span className="font-semibold text-slate-800">
              Hiring Pipeline
            </span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            {job ? `${job.title} — Hiring Pipeline` : "Hiring Pipeline"}
          </h1>
          {job && (
            <p className="text-sm text-slate-500">
              {job.department} · {job.location} · {rounds.length} Interview Rounds
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => (editingRounds ? setEditingRounds(false) : openEditor())}
            className="rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm shadow-indigo-200 transition hover:bg-indigo-700"
          >
            {editingRounds ? "Close Round Editor" : "Edit Pipeline Rounds"}
          </button>
          <Link
            href={`/jobs/${encodeURIComponent(jobId)}/responses`}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
          >
            See Responses
          </Link>
          <Link
            href={`/resume-scorer?jobId=${encodeURIComponent(jobId)}`}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:border-indigo-300 hover:text-indigo-700"
          >
            Score Resumes
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3.5 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}
      {bannerMsg && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3.5 text-xs font-semibold text-emerald-700">
          {bannerMsg}
        </div>
      )}

      {/* Metrics Strip */}
      <section className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Total in Pipeline
          </span>
          <span className="mt-1 block text-2xl font-extrabold text-slate-900">
            {loading ? "—" : counts.total}
          </span>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Active in Rounds
          </span>
          <span className="mt-1 block text-2xl font-extrabold text-indigo-600">
            {loading ? "—" : counts.active}
          </span>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Selected / Hired
          </span>
          <span className="mt-1 block text-2xl font-extrabold text-emerald-600">
            {loading ? "—" : counts.hired}
          </span>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Rejected
          </span>
          <span className="mt-1 block text-2xl font-extrabold text-rose-600">
            {loading ? "—" : counts.rejected}
          </span>
        </div>
      </section>

      {/* Pipeline Round Editor */}
      {editingRounds && (
        <section className="rounded-2xl border border-indigo-200 bg-white p-6 shadow-sm">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Customize Pipeline Rounds for {job?.title}
              </h2>
              <p className="text-xs text-slate-500">
                Add, edit, reorder, or remove rounds (Phone Call, Technical Assessment, Virtual Interview, HR Round, etc.).
              </p>
            </div>
            <button
              type="button"
              onClick={addDraftRound}
              className="rounded-xl border border-indigo-200 bg-indigo-50 px-3.5 py-2 text-xs font-bold text-indigo-700 hover:bg-indigo-600 hover:text-white"
            >
              + Add Round
            </button>
          </div>

          <div className="space-y-3">
            {draftRounds.map((round, idx) => {
              const showAsmtSelect =
                Boolean(round.assessment_id) ||
                Boolean(assessmentPickerOpenIds[round.id]);
              return (
              <div
                key={round.id}
                className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <div className="grid items-start gap-3 sm:grid-cols-12">
                  <div className="flex items-center gap-2 sm:col-span-4">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-xs font-bold text-white">
                      {idx + 1}
                    </span>
                    <input
                      type="text"
                      value={round.title}
                      onChange={(e) =>
                        setDraftRounds((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, title: e.target.value } : r
                          )
                        )
                      }
                      placeholder="Round title"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-900 outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <select
                      value={round.round_type}
                      onChange={(e) =>
                        setDraftRounds((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, round_type: e.target.value } : r
                          )
                        )
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-indigo-500"
                    >
                      {ROUND_TYPES.map((t) => (
                        <option key={t} value={t}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <input
                      type="text"
                      value={round.description}
                      onChange={(e) =>
                        setDraftRounds((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, description: e.target.value } : r
                          )
                        )
                      }
                      placeholder="What happens in this round..."
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-500"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-1.5 sm:col-span-2">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveDraftRound(idx, -1)}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                      title="Move up"
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      disabled={idx === draftRounds.length - 1}
                      onClick={() => moveDraftRound(idx, 1)}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-bold text-slate-600 hover:bg-slate-100 disabled:opacity-40"
                      title="Move down"
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      disabled={draftRounds.length <= 1}
                      onClick={() =>
                        setDraftRounds((prev) =>
                          prev.filter((_, i) => i !== idx)
                        )
                      }
                      className="rounded-lg border border-rose-200 bg-white px-2 py-1 text-xs font-bold text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                      title="Remove round"
                    >
                      ×
                    </button>
                  </div>
                </div>

                {/* Optional Linked Assessment Row */}
                <div className="flex flex-wrap items-center gap-2 pl-9">
                  {showAsmtSelect ? (
                    <>
                      <span className="text-[11px] font-bold text-indigo-700">
                        Assessment:
                      </span>
                      <select
                        value={round.assessment_id || ""}
                        onChange={(e) => {
                          const chosenId = e.target.value;
                          const chosen = assessments.find(
                            (a) => a.id === chosenId
                          );
                          setDraftRounds((prev) =>
                            prev.map((r, i) =>
                              i === idx
                                ? {
                                    ...r,
                                    assessment_id: chosenId,
                                    assessment_title: chosen
                                      ? chosen.title
                                      : "",
                                  }
                                : r
                            )
                          );
                        }}
                        className="min-w-[240px] rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500"
                      >
                        <option value="">-- Select Assessment --</option>
                        {assessments.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.title} ({a.questions.length} Qs ·{" "}
                            {a.duration_minutes} mins · {a.id})
                          </option>
                        ))}
                      </select>
                      {round.assessment_id && (
                        <button
                          type="button"
                          onClick={() => {
                            setDraftRounds((prev) =>
                              prev.map((r, i) =>
                                i === idx
                                  ? {
                                      ...r,
                                      assessment_id: "",
                                      assessment_title: "",
                                    }
                                  : r
                              )
                            );
                            setAssessmentPickerOpenIds((prev) => ({
                              ...prev,
                              [round.id]: false,
                            }));
                          }}
                          className="rounded-lg border border-rose-200 bg-white px-2 py-1 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
                        >
                          Remove Assessment
                        </button>
                      )}
                      {assessments.length === 0 && (
                        <Link
                          href="/assessments"
                          className="text-[11px] font-bold text-indigo-600 hover:underline"
                        >
                          Create an assessment first →
                        </Link>
                      )}
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        setAssessmentPickerOpenIds((prev) => ({
                          ...prev,
                          [round.id]: true,
                        }))
                      }
                      className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-white px-3 py-1 text-[11px] font-bold text-indigo-700 transition hover:bg-indigo-50"
                    >
                      + Add Assessment
                    </button>
                  )}
                </div>
              </div>
              );
            })}
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingRounds(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={savingRounds}
              onClick={handleSaveRounds}
              className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
            >
              {savingRounds ? "Saving..." : "Save Pipeline Rounds"}
            </button>
          </div>
        </section>
      )}

      {/* Pipeline Board */}
      {loading ? (
        <div className="flex min-h-[280px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
            Loading hiring pipeline...
          </div>
        </div>
      ) : (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-100 bg-indigo-50/50 px-4 py-2 text-xs text-indigo-800">
            <span className="font-medium">
              Tip: Drag and drop any candidate card between rounds,{" "}
              <strong className="font-bold">Selected / Hired</strong>, or{" "}
              <strong className="font-bold">Rejected</strong> to move them automatically.
            </span>
            {draggingCandidateId && (
              <span className="font-bold text-indigo-700 animate-pulse">
                Drop onto a target stage...
              </span>
            )}
          </div>

          <div className="flex gap-4 overflow-x-auto pb-4">
            {rounds.map((round, roundIdx) => {
              const roundCandidates = candidates.filter(
                (c) => c.status === "in_progress" && c.current_round_id === round.id
              );
              const zoneKey = `round:${round.id}`;
              const isDropActive = dragOverTarget === zoneKey;

              return (
                <div
                  key={round.id}
                  onDragOver={(e) => handleZoneDragOver(e, zoneKey)}
                  onDragLeave={(e) => handleZoneDragLeave(e, zoneKey)}
                  onDrop={(e) =>
                    handleZoneDrop(
                      e,
                      round.id,
                      "in_progress",
                      `Round ${roundIdx + 1}: ${round.title}`
                    )
                  }
                  className={`flex min-w-[300px] max-w-[320px] flex-1 flex-col rounded-2xl border p-4 transition-all ${
                    isDropActive
                      ? "border-indigo-500 bg-indigo-50/80 ring-2 ring-indigo-400/60"
                      : draggingCandidateId
                      ? "border-indigo-200 bg-slate-100/80"
                      : "border-slate-200 bg-slate-100/70"
                  }`}
                >
                  <div className="mb-3 border-b border-slate-200 pb-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold uppercase tracking-wide text-indigo-700">
                        Round {roundIdx + 1}
                      </span>
                      <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700 ring-1 ring-slate-200">
                        {roundCandidates.length}
                      </span>
                    </div>
                    <h3 className="mt-1 text-sm font-extrabold text-slate-900">
                      {round.title}
                    </h3>
                    <span
                      className={`mt-1.5 inline-flex rounded-md border px-2 py-0.5 text-[10px] font-semibold ${roundTypeBadge(
                        round.round_type
                      )}`}
                    >
                      {round.round_type}
                    </span>
                    {round.description && (
                      <p className="mt-1.5 text-[11px] leading-relaxed text-slate-500">
                        {round.description}
                      </p>
                    )}
                    {round.assessment_id && (
                      <Link
                        href={`/assessments/${encodeURIComponent(
                          round.assessment_id
                        )}/questions`}
                        className="mt-2 inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 text-[11px] font-bold text-indigo-700 transition hover:bg-indigo-600 hover:text-white"
                      >
                        Assessment: {round.assessment_title || round.assessment_id} ↗
                      </Link>
                    )}
                  </div>

                  <div className="flex-1 space-y-3">
                    {roundCandidates.length === 0 ? (
                      <div
                        className={`rounded-xl border border-dashed p-5 text-center text-xs transition-colors ${
                          isDropActive
                            ? "border-indigo-400 bg-white font-semibold text-indigo-700"
                            : "border-slate-300 bg-white/60 text-slate-400"
                        }`}
                      >
                        {isDropActive
                          ? `Drop candidate into ${round.title}`
                          : "No candidates in this round"}
                      </div>
                    ) : (
                      roundCandidates.map((entry) => (
                        <article
                          key={entry.id}
                          draggable
                          onDragStart={(e) => handleCardDragStart(e, entry.id)}
                          onDragEnd={handleCardDragEnd}
                          className={`space-y-2.5 rounded-xl border bg-white p-3.5 shadow-2xs transition cursor-grab active:cursor-grabbing ${
                            draggingCandidateId === entry.id
                              ? "scale-[0.98] border-indigo-400 opacity-50 ring-2 ring-indigo-300"
                              : "border-slate-200 hover:border-indigo-300 hover:shadow-sm"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-start gap-2">
                              <span
                                className="mt-0.5 select-none text-xs leading-none text-slate-300"
                                title="Drag to move candidate"
                                aria-hidden="true"
                              >
                                ⋮⋮
                              </span>
                              <div>
                                {entry.source === "application" &&
                                entry.source_id ? (
                                  <Link
                                    href={`/jobs/${encodeURIComponent(
                                      jobId
                                    )}/responses/${encodeURIComponent(
                                      entry.source_id
                                    )}`}
                                    className="text-sm font-bold text-slate-900 transition hover:text-indigo-600 hover:underline"
                                  >
                                    {entry.candidate_name}
                                  </Link>
                                ) : (
                                  <h4 className="text-sm font-bold text-slate-900">
                                    {entry.candidate_name}
                                  </h4>
                                )}
                                {entry.email && (
                                  <p className="text-[11px] text-slate-500">
                                    {entry.email}
                                  </p>
                                )}
                                {entry.phone && (
                                  <p className="text-[11px] text-slate-400">
                                    {entry.phone}
                                  </p>
                                )}
                              </div>
                            </div>
                            {typeof entry.match_score === "number" && (
                              <span className="shrink-0 rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-700">
                                {entry.match_score}/100
                              </span>
                            )}
                          </div>

                          {(entry.scheduled_at ||
                            entry.interviewer ||
                            entry.meeting_link ||
                            entry.notes) && (
                            <div className="relative space-y-1 rounded-lg bg-slate-50 p-2.5 pr-7 text-[11px] text-slate-600">
                              <button
                                type="button"
                                onClick={() => void handleClearSchedule(entry)}
                                title="Clear schedule & notes"
                                aria-label="Clear schedule and notes"
                                className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-md text-xs font-bold text-slate-400 transition hover:bg-slate-200 hover:text-rose-600"
                              >
                                ×
                              </button>
                              {entry.scheduled_at && (
                                <p className="font-semibold text-slate-800">
                                  Scheduled: {entry.scheduled_at}
                                </p>
                              )}
                              {entry.interviewer && (
                                <p>Interviewer: {entry.interviewer}</p>
                              )}
                              {entry.meeting_link && (
                                <a
                                  href={entry.meeting_link}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="block truncate font-semibold text-indigo-600 hover:underline"
                                >
                                  Join / Call Link ↗
                                </a>
                              )}
                              {entry.notes && (
                                <p className="italic text-slate-500">
                                  &ldquo;{entry.notes}&rdquo;
                                </p>
                              )}
                            </div>
                          )}

                          <div className="flex items-center gap-1.5 border-t border-slate-100 pt-2.5">
                            <button
                              type="button"
                              onClick={() => openScheduleModal(entry)}
                              className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              Schedule / Notes
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handleMoveCandidate(
                                  entry,
                                  round.id,
                                  "rejected",
                                  "Rejected"
                                )
                              }
                              className="rounded-lg border border-rose-200 px-2.5 py-1.5 text-[11px] font-semibold text-rose-600 hover:bg-rose-50"
                            >
                              Reject
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveCandidate(entry.id)}
                              className="rounded-lg px-2 py-1.5 text-[11px] font-bold text-slate-400 hover:bg-slate-100 hover:text-rose-600"
                              title="Remove from pipeline"
                            >
                              ×
                            </button>
                          </div>
                        </article>
                      ))
                    )}
                  </div>
                </div>
              );
            })}

            {/* Hired Column */}
            <div
              onDragOver={(e) => handleZoneDragOver(e, "hired")}
              onDragLeave={(e) => handleZoneDragLeave(e, "hired")}
              onDrop={(e) =>
                handleZoneDrop(
                  e,
                  rounds[rounds.length - 1]?.id || "round-4",
                  "hired",
                  "Selected / Hired"
                )
              }
              className={`flex min-w-[280px] max-w-[300px] flex-1 flex-col rounded-2xl border p-4 transition-all ${
                dragOverTarget === "hired"
                  ? "border-emerald-500 bg-emerald-100/70 ring-2 ring-emerald-400/60"
                  : "border-emerald-200 bg-emerald-50/50"
              }`}
            >
              <div className="mb-3 border-b border-emerald-200 pb-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase tracking-wide text-emerald-700">
                    Final Outcome
                  </span>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                    {counts.hired}
                  </span>
                </div>
                <h3 className="mt-1 text-sm font-extrabold text-emerald-900">
                  Selected / Hired
                </h3>
              </div>

              <div className="flex-1 space-y-2.5">
                {counts.hired === 0 && (
                  <div
                    className={`rounded-xl border border-dashed p-5 text-center text-xs transition-colors ${
                      dragOverTarget === "hired"
                        ? "border-emerald-500 bg-white font-semibold text-emerald-700"
                        : "border-emerald-200 bg-white/50 text-emerald-600/70"
                    }`}
                  >
                    {dragOverTarget === "hired"
                      ? "Drop candidate to mark Hired"
                      : "Drag candidate here to mark Hired"}
                  </div>
                )}
                {candidates
                  .filter((c) => c.status === "hired")
                  .map((entry) => (
                    <div
                      key={entry.id}
                      draggable
                      onDragStart={(e) => handleCardDragStart(e, entry.id)}
                      onDragEnd={handleCardDragEnd}
                      className={`rounded-xl border bg-white p-3.5 text-xs shadow-2xs transition cursor-grab active:cursor-grabbing ${
                        draggingCandidateId === entry.id
                          ? "scale-[0.98] border-emerald-400 opacity-50 ring-2 ring-emerald-300"
                          : "border-emerald-200 hover:border-emerald-400"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="select-none text-xs leading-none text-slate-300"
                            aria-hidden="true"
                          >
                            ⋮⋮
                          </span>
                          <p className="font-bold text-slate-900">
                            {entry.candidate_name}
                          </p>
                        </div>
                        {typeof entry.match_score === "number" && (
                          <span className="rounded-full bg-emerald-100 px-2 py-0.5 font-bold text-emerald-800">
                            {entry.match_score}/100
                          </span>
                        )}
                      </div>
                      {entry.email && (
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {entry.email}
                        </p>
                      )}
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => openScheduleModal(entry)}
                          className="text-[11px] font-semibold text-indigo-600 hover:underline"
                        >
                          Notes
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleMoveCandidate(
                              entry,
                              rounds[rounds.length - 1]?.id || entry.current_round_id,
                              "in_progress"
                            )
                          }
                          className="text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                        >
                          Reopen
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          </div>

          {/* Rejected Candidates Drop Zone & Strip */}
          {(counts.rejected > 0 || draggingCandidateId !== null) && (
            <div
              onDragOver={(e) => handleZoneDragOver(e, "rejected")}
              onDragLeave={(e) => handleZoneDragLeave(e, "rejected")}
              onDrop={(e) =>
                handleZoneDrop(
                  e,
                  rounds[0]?.id || "round-1",
                  "rejected",
                  "Rejected"
                )
              }
              className={`rounded-2xl border p-5 transition-all ${
                dragOverTarget === "rejected"
                  ? "border-rose-500 bg-rose-50 ring-2 ring-rose-400/60"
                  : draggingCandidateId
                  ? "border-dashed border-rose-300 bg-rose-50/30"
                  : "border-slate-200 bg-white"
              }`}
            >
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Rejected Candidates ({counts.rejected})
                </h3>
                {dragOverTarget === "rejected" && (
                  <span className="text-xs font-bold text-rose-600">
                    Drop candidate here to Reject
                  </span>
                )}
              </div>
              {counts.rejected === 0 ? (
                <div className="rounded-xl border border-dashed border-rose-200 bg-white/70 p-4 text-center text-xs text-rose-500">
                  Drop candidate card here to move to Rejected
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {candidates
                    .filter((c) => c.status === "rejected")
                    .map((entry) => (
                      <div
                        key={entry.id}
                        draggable
                        onDragStart={(e) => handleCardDragStart(e, entry.id)}
                        onDragEnd={handleCardDragEnd}
                        className={`flex items-center justify-between rounded-xl border bg-rose-50/40 px-3.5 py-2.5 text-xs transition cursor-grab active:cursor-grabbing ${
                          draggingCandidateId === entry.id
                            ? "border-rose-400 opacity-50 ring-2 ring-rose-300"
                            : "border-rose-100 hover:border-rose-300"
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="select-none text-xs leading-none text-rose-300"
                            aria-hidden="true"
                          >
                            ⋮⋮
                          </span>
                          <div>
                            <p className="font-bold text-slate-800">
                              {entry.candidate_name}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {entry.email || "No email"}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleMoveCandidate(
                              entry,
                              rounds[0]?.id || entry.current_round_id,
                              "in_progress"
                            )
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          Restore to R1
                        </button>
                      </div>
                    ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Schedule & Notes Modal */}
      {schedulingCandidate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  Schedule & Interview Notes
                </h3>
                <p className="text-xs text-slate-500">
                  {schedulingCandidate.candidate_name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSchedulingCandidate(null)}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-sm font-bold text-slate-500 hover:bg-slate-100"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleSaveSchedule} className="mt-4 space-y-3.5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Date
                  </label>
                  <input
                    type="text"
                    value={schedDate}
                    onChange={(e) => setSchedDate(e.target.value)}
                    placeholder="e.g., Dec 10, 2026"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Time
                  </label>
                  <input
                    type="text"
                    value={schedTime}
                    onChange={(e) => setSchedTime(e.target.value)}
                    placeholder="e.g., 11:00 AM IST"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
                  />
                </div>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Interviewer Name
                </label>
                <input
                  type="text"
                  value={schedInterviewer}
                  onChange={(e) => setSchedInterviewer(e.target.value)}
                  placeholder="e.g., Rahul Verma"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Meeting / Assessment Link
                </label>
                <input
                  type="url"
                  value={schedLink}
                  onChange={(e) => setSchedLink(e.target.value)}
                  placeholder="https://meet.google.com/..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Round Notes / Feedback
                </label>
                <textarea
                  rows={3}
                  value={schedNotes}
                  onChange={(e) => setSchedNotes(e.target.value)}
                  placeholder="Add feedback or instructions for this round..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSchedulingCandidate(null)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSchedule}
                  className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-60"
                >
                  {savingSchedule ? "Scheduling & Sending..." : "Schedule & Send"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}

export default function JobPipelinePage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-center text-sm text-slate-500">
          Loading pipeline...
        </div>
      }
    >
      <RoleGuard allowedRole="recruiter">
        <JobPipelineContent />
      </RoleGuard>
    </Suspense>
  );
}
