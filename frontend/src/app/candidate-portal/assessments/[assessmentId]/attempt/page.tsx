"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RoleGuard } from "@/components/RoleGuard";
import { startCandidateAssessment, submitCandidateAssessment } from "@/lib/api";
import type {
  AssessmentSubmitResult,
  CandidateAssessmentAttemptPaper,
} from "@/types/resume";

function formatDuration(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  if (hrs > 0) {
    return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(
      2,
      "0"
    )}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function TestRunnerContent() {
  const params = useParams<{ assessmentId: string }>();
  const assessmentId = decodeURIComponent(params.assessmentId || "");

  const [paper, setPaper] = useState<CandidateAssessmentAttemptPaper | null>(
    null
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number[]>>({});
  const [visitedIds, setVisitedIds] = useState<Record<string, boolean>>({});
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<AssessmentSubmitResult | null>(null);

  const startEpochRef = useRef<number>(0);
  const autoSubmittedRef = useRef<boolean>(false);

  useEffect(() => {
    if (!assessmentId) return;
    let active = true;
    startCandidateAssessment(assessmentId)
      .then((data) => {
        if (!active) return;
        setPaper(data);
        setSecondsLeft(Math.max(1, data.duration_minutes) * 60);
        startEpochRef.current = Date.now();
        if (data.questions.length > 0) {
          setVisitedIds({ [data.questions[0].id]: true });
        }
        setError(null);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Could not start the assessment."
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

  useEffect(() => {
    if (typeof document === "undefined") return;
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    onFsChange();
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const handleSubmitTest = useCallback(async () => {
    if (!paper || submitting || result) return;
    setSubmitting(true);
    setSubmitError(null);
    setConfirmOpen(false);

    const elapsedSeconds = Math.max(
      1,
      Math.round((Date.now() - startEpochRef.current) / 1000)
    );
    const payload = {
      answers: paper.questions.map((q) => ({
        question_id: q.id,
        selected_options: answers[q.id] || [],
      })),
      time_taken_seconds: elapsedSeconds,
    };

    try {
      const res = await submitCandidateAssessment(paper.assessment_id, payload);
      setResult(res);
      if (
        typeof document !== "undefined" &&
        document.fullscreenElement &&
        document.exitFullscreen
      ) {
        document.exitFullscreen().catch(() => undefined);
      }
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Failed to submit assessment."
      );
      autoSubmittedRef.current = false;
    } finally {
      setSubmitting(false);
    }
  }, [answers, paper, result, submitting]);

  // Live 1-second countdown timer + auto-submit when expired
  useEffect(() => {
    if (!paper || result || error) return;
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            void handleSubmitTest();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [paper, result, error, handleSubmitTest]);

  const toggleFullscreen = () => {
    if (typeof document === "undefined") return;
    if (document.fullscreenElement) {
      document.exitFullscreen?.().catch(() => undefined);
    } else {
      document.documentElement.requestFullscreen?.().catch(() => undefined);
    }
  };

  const goToQuestion = (index: number) => {
    if (!paper) return;
    if (index < 0 || index >= paper.questions.length) return;
    const targetQ = paper.questions[index];
    setVisitedIds((prev) => ({ ...prev, [targetQ.id]: true }));
    setCurrentIdx(index);
  };

  const toggleOption = (questionId: string, optIdx: number, isMulti: boolean) => {
    setAnswers((prev) => {
      const current = prev[questionId] || [];
      if (!isMulti) {
        return { ...prev, [questionId]: [optIdx] };
      }
      if (current.includes(optIdx)) {
        return {
          ...prev,
          [questionId]: current.filter((i) => i !== optIdx),
        };
      }
      return {
        ...prev,
        [questionId]: [...current, optIdx].sort((a, b) => a - b),
      };
    });
  };

  const clearCurrentSelection = (questionId: string) => {
    setAnswers((prev) => {
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
  };

  const statusCounts = useMemo(() => {
    if (!paper) return { answered: 0, notAnswered: 0, notVisited: 0 };
    let answered = 0;
    let notAnswered = 0;
    let notVisited = 0;
    for (const q of paper.questions) {
      const hasAnswer = (answers[q.id]?.length ?? 0) > 0;
      const visited = Boolean(visitedIds[q.id]);
      if (hasAnswer) answered += 1;
      else if (visited) notAnswered += 1;
      else notVisited += 1;
    }
    return { answered, notAnswered, notVisited };
  }, [paper, answers, visitedIds]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="rounded-2xl border border-slate-200 bg-white px-8 py-6 text-sm font-semibold text-slate-600 shadow-sm">
          Preparing your timed assessment...
        </div>
      </div>
    );
  }

  if (error || !paper) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
        <div className="w-full max-w-lg rounded-3xl border border-rose-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-lg font-extrabold text-slate-900">
            Unable to Launch Assessment
          </h1>
          <p className="mt-2 text-sm text-rose-700">
            {error || "Assessment paper unavailable."}
          </p>
          <Link
            href="/candidate-portal/assessments"
            className="mt-6 inline-flex rounded-xl bg-slate-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-slate-800"
          >
            ← Back to My Assessments
          </Link>
        </div>
      </div>
    );
  }

  if (result) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
        <div className="w-full max-w-2xl rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
          <div className="text-center">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-bold ${
                result.passed
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-amber-200 bg-amber-50 text-amber-800"
              }`}
            >
              {result.passed ? "Assessment Passed" : "Assessment Submitted"}
            </span>
            <h1 className="mt-3 text-2xl font-extrabold text-slate-900">
              {result.assessment_title}
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Your responses have been recorded and shared with the hiring team.
            </p>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-center">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Score
              </p>
              <p className="mt-1 text-xl font-extrabold text-indigo-700">
                {result.score_obtained} / {result.total_marks}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-center">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Passing Marks
              </p>
              <p className="mt-1 text-xl font-extrabold text-slate-800">
                {result.passing_marks}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-center">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Correct
              </p>
              <p className="mt-1 text-xl font-extrabold text-emerald-700">
                {result.correct_count} / {result.total_questions}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-center">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Time Taken
              </p>
              <p className="mt-1 text-xl font-extrabold text-slate-800">
                {formatDuration(result.time_taken_seconds)}
              </p>
            </div>
          </div>

          <div className="mt-7 flex justify-center">
            <Link
              href="/candidate-portal/assessments"
              className="rounded-xl bg-indigo-600 px-6 py-3 text-sm font-bold text-white shadow-sm shadow-indigo-200 transition hover:bg-indigo-700"
            >
              Return to My Assessments →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const activeQuestion = paper.questions[currentIdx];
  const activeSelected = answers[activeQuestion.id] || [];
  const isMulti = activeQuestion.question_type === "multiple_choice";
  const isLastQuestion = currentIdx === paper.questions.length - 1;
  const timerUrgent = secondsLeft <= 60;
  const timerWarn = secondsLeft > 60 && secondsLeft <= 300;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      {/* Minimal Full-Screen Test Header (No App Navbar / No Footer) */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base font-extrabold text-slate-900 sm:text-lg">
                {paper.assessment_title}
              </h1>
              <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                {paper.job_title} · {paper.round_title}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div
              className={`rounded-xl border px-3.5 py-1.5 font-mono text-sm font-extrabold ${
                timerUrgent
                  ? "border-rose-300 bg-rose-50 text-rose-700"
                  : timerWarn
                    ? "border-amber-300 bg-amber-50 text-amber-800"
                    : "border-slate-200 bg-slate-50 text-slate-800"
              }`}
            >
              ⏱ {formatDuration(secondsLeft)}
            </div>

            <button
              type="button"
              onClick={toggleFullscreen}
              className="hidden rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 sm:inline-flex"
            >
              {isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
            </button>

            <button
              type="button"
              disabled={submitting}
              onClick={() => setConfirmOpen(true)}
              className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm shadow-emerald-200 transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {submitting ? "Submitting..." : "Submit Test ✓"}
            </button>
          </div>
        </div>
      </header>

      {submitError && (
        <div className="mx-auto mt-4 w-full max-w-7xl px-4 sm:px-6">
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-semibold text-rose-700">
            {submitError}
          </div>
        </div>
      )}

      {/* Main 2-Column Workspace: Active Question (Left) + Question Palette (Right) */}
      <main className="mx-auto grid w-full max-w-7xl flex-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[1fr_320px]">
        {/* Left: Single Question Card */}
        <section className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-extrabold text-white">
                  Question {currentIdx + 1} of {paper.questions.length}
                </span>
                <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700">
                  {isMulti
                    ? "Multiple Choice (Select all that apply)"
                    : "Single Choice (Select 1 option)"}
                </span>
              </div>
              <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                {activeQuestion.marks}{" "}
                {activeQuestion.marks === 1 ? "Mark" : "Marks"}
              </span>
            </div>

            <h2 className="mt-6 whitespace-pre-wrap text-base font-bold leading-relaxed text-slate-900 sm:text-lg">
              {activeQuestion.prompt}
            </h2>

            <div className="mt-6 space-y-3">
              {activeQuestion.options.map((opt, optIdx) => {
                const selected = activeSelected.includes(optIdx);
                const letter = String.fromCharCode(65 + optIdx);
                return (
                  <button
                    key={optIdx}
                    type="button"
                    onClick={() =>
                      toggleOption(activeQuestion.id, optIdx, isMulti)
                    }
                    className={`flex w-full items-center gap-3.5 rounded-2xl border px-4 py-3.5 text-left transition ${
                      selected
                        ? "border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-500/15"
                        : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center text-xs font-extrabold ${
                        isMulti ? "rounded-md" : "rounded-full"
                      } ${
                        selected
                          ? "bg-indigo-600 text-white"
                          : "border border-slate-300 bg-slate-50 text-slate-600"
                      }`}
                    >
                      {letter}
                    </span>
                    <span className="text-sm font-medium text-slate-800">
                      {opt}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Question Navigation Footer */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5">
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => goToQuestion(currentIdx - 1)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                ← Previous
              </button>
              {activeSelected.length > 0 && (
                <button
                  type="button"
                  onClick={() => clearCurrentSelection(activeQuestion.id)}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Clear Response
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {!isLastQuestion ? (
                <button
                  type="button"
                  onClick={() => goToQuestion(currentIdx + 1)}
                  className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm shadow-indigo-200 transition hover:bg-indigo-700"
                >
                  Save & Next →
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setConfirmOpen(true)}
                  className="rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm shadow-emerald-200 transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  Submit Test ✓
                </button>
              )}
            </div>
          </div>
        </section>

        {/* Right: Question Status Palette */}
        <aside className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
          <div>
            <h3 className="text-sm font-extrabold text-slate-900">
              Question Navigator
            </h3>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Click any question number to jump directly.
            </p>

            {/* Status Legend */}
            <div className="mt-4 grid grid-cols-1 gap-2 rounded-2xl border border-slate-100 bg-slate-50/70 p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 font-semibold text-slate-700">
                  <span className="h-3 w-3 rounded-full bg-emerald-500" />
                  Answered
                </span>
                <span className="font-extrabold text-emerald-700">
                  {statusCounts.answered}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 font-semibold text-slate-700">
                  <span className="h-3 w-3 rounded-full bg-amber-500" />
                  Not Answered (Viewed)
                </span>
                <span className="font-extrabold text-amber-700">
                  {statusCounts.notAnswered}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-2 font-semibold text-slate-700">
                  <span className="h-3 w-3 rounded-full bg-slate-300" />
                  Not Visited
                </span>
                <span className="font-extrabold text-slate-600">
                  {statusCounts.notVisited}
                </span>
              </div>
            </div>

            {/* Numbered Question Grid */}
            <div className="mt-5 grid grid-cols-5 gap-2">
              {paper.questions.map((q, idx) => {
                const isAnswered = (answers[q.id]?.length ?? 0) > 0;
                const isVisited = Boolean(visitedIds[q.id]);
                const isCurrent = idx === currentIdx;

                let colorClass =
                  "border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200";
                if (isAnswered) {
                  colorClass =
                    "border-emerald-500 bg-emerald-500 text-white hover:bg-emerald-600";
                } else if (isVisited) {
                  colorClass =
                    "border-amber-400 bg-amber-100 text-amber-900 hover:bg-amber-200";
                }

                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => goToQuestion(idx)}
                    className={`flex h-10 items-center justify-center rounded-xl border text-xs font-extrabold transition ${colorClass} ${
                      isCurrent ? "ring-2 ring-indigo-600 ring-offset-2" : ""
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6 border-t border-slate-100 pt-4">
            <button
              type="button"
              disabled={submitting}
              onClick={() => setConfirmOpen(true)}
              className="w-full rounded-xl bg-emerald-600 px-4 py-3 text-xs font-bold text-white shadow-sm shadow-emerald-200 transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {submitting ? "Submitting..." : "Finish & Submit Test ✓"}
            </button>
          </div>
        </aside>
      </main>

      {/* Final Submit Confirmation Modal */}
      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl">
            <h2 className="text-lg font-extrabold text-slate-900">
              Submit Assessment?
            </h2>
            <p className="mt-2 text-xs leading-relaxed text-slate-600">
              You have answered{" "}
              <strong className="text-emerald-700">
                {statusCounts.answered}
              </strong>{" "}
              out of <strong>{paper.questions.length}</strong> questions.
              {statusCounts.notAnswered + statusCounts.notVisited > 0 && (
                <>
                  {" "}
                  There are still{" "}
                  <strong className="text-amber-700">
                    {statusCounts.notAnswered + statusCounts.notVisited}
                  </strong>{" "}
                  unanswered question(s).
                </>
              )}{" "}
              Once submitted, you cannot change your answers.
            </p>
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Review Answers
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmitTest()}
                className="rounded-xl bg-emerald-600 px-5 py-2 text-xs font-bold text-white shadow-sm shadow-emerald-200 hover:bg-emerald-700 disabled:opacity-50"
              >
                {submitting ? "Submitting..." : "Confirm Submit ✓"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function CandidateAssessmentAttemptPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
          Loading test interface...
        </div>
      }
    >
      <RoleGuard allowedRole="candidate">
        <TestRunnerContent />
      </RoleGuard>
    </Suspense>
  );
}
