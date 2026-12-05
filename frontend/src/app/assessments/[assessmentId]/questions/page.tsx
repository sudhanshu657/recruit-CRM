"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { RoleGuard } from "@/components/RoleGuard";
import {
  fetchAssessment,
  generateAssessmentQuestions,
  updateAssessment,
} from "@/lib/api";
import type {
  AIGenerateQuestionType,
  AssessmentOut,
  AssessmentQuestion,
  QuestionType,
} from "@/types/resume";

function makeBlankDraft(): AssessmentQuestion {
  return {
    id: `q-${Date.now().toString(36)}`,
    prompt: "",
    question_type: "single_choice",
    options: ["", "", "", ""],
    correct_options: [0],
    marks: 1,
  };
}

function ManageQuestionsContent() {
  const params = useParams<{ assessmentId: string }>();
  const assessmentId = decodeURIComponent(params.assessmentId || "");

  const [assessment, setAssessment] = useState<AssessmentOut | null>(null);
  const [questions, setQuestions] = useState<AssessmentQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Add / Edit Question Popup Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [draft, setDraft] = useState<AssessmentQuestion>(makeBlankDraft);
  const [modalError, setModalError] = useState<string | null>(null);

  // AI Question Generator Modal & Temporary Yellow Highlight state
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiCount, setAiCount] = useState("5");
  const [aiType, setAiType] =
    useState<AIGenerateQuestionType>("single_choice");
  const [aiMarks, setAiMarks] = useState("1");
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [highlightedIds, setHighlightedIds] = useState<Set<string>>(
    () => new Set()
  );
  const highlightTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!assessmentId) return;
    let active = true;
    fetchAssessment(assessmentId)
      .then((data) => {
        if (!active) return;
        setAssessment(data);
        setQuestions(data.questions || []);
        setError(null);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Failed to load assessment."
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

  const maxOptionsCount = useMemo(() => {
    const counts = questions.map((q) => q.options.length);
    return Math.max(4, ...counts);
  }, [questions]);

  const totalMarks = useMemo(
    () => questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0),
    [questions]
  );

  const openAddModal = () => {
    setEditingIndex(null);
    setDraft(makeBlankDraft());
    setModalError(null);
    setBanner(null);
    setModalOpen(true);
  };

  const openEditModal = (idx: number) => {
    const target = questions[idx];
    if (!target) return;
    setEditingIndex(idx);
    setDraft({
      ...target,
      options: [...target.options],
      correct_options: [...target.correct_options],
    });
    setModalError(null);
    setBanner(null);
    setModalOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setModalOpen(false);
    setModalError(null);
  };

  const updateDraftType = (qType: QuestionType) => {
    setDraft((prev) => ({
      ...prev,
      question_type: qType,
      correct_options:
        qType === "single_choice" && prev.correct_options.length > 1
          ? [prev.correct_options[0]]
          : prev.correct_options,
    }));
  };

  const updateDraftOption = (optIdx: number, text: string) => {
    setDraft((prev) => ({
      ...prev,
      options: prev.options.map((o, i) => (i === optIdx ? text : o)),
    }));
  };

  const addDraftOption = () => {
    setDraft((prev) => ({
      ...prev,
      options: [...prev.options, ""],
    }));
  };

  const removeDraftOption = (optIdx: number) => {
    setDraft((prev) => {
      if (prev.options.length <= 2) return prev;
      const nextOpts = prev.options.filter((_, i) => i !== optIdx);
      const remapped = prev.correct_options
        .filter((ci) => ci !== optIdx)
        .map((ci) => (ci > optIdx ? ci - 1 : ci));
      return {
        ...prev,
        options: nextOpts,
        correct_options: remapped.length > 0 ? remapped : [0],
      };
    });
  };

  const toggleDraftCorrect = (optIdx: number) => {
    setDraft((prev) => {
      if (prev.question_type === "single_choice") {
        return { ...prev, correct_options: [optIdx] };
      }
      const exists = prev.correct_options.includes(optIdx);
      if (exists) {
        if (prev.correct_options.length === 1) return prev;
        return {
          ...prev,
          correct_options: prev.correct_options.filter((c) => c !== optIdx),
        };
      }
      return {
        ...prev,
        correct_options: [...prev.correct_options, optIdx].sort((a, b) => a - b),
      };
    });
  };

  const persistQuestions = async (
    nextQuestions: AssessmentQuestion[],
    successText: string
  ): Promise<boolean> => {
    if (!assessment) return false;
    setSaving(true);
    setError(null);
    try {
      const updated = await updateAssessment(assessment.id, {
        questions: nextQuestions,
      });
      setAssessment(updated);
      setQuestions(updated.questions || []);
      setBanner(successText);
      return true;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Failed to save changes.";
      if (modalOpen) {
        setModalError(msg);
      } else {
        setError(msg);
      }
      return false;
    } finally {
      setSaving(false);
    }
  };

  const handleModalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft.prompt.trim()) {
      setModalError("Please enter the question statement.");
      return;
    }

    const trimmedWithMap: { text: string; origIdx: number }[] = [];
    draft.options.forEach((opt, oi) => {
      if (opt.trim()) {
        trimmedWithMap.push({ text: opt.trim(), origIdx: oi });
      }
    });
    if (trimmedWithMap.length < 2) {
      setModalError("Please provide at least 2 non-empty options.");
      return;
    }

    const remappedCorrect: number[] = [];
    trimmedWithMap.forEach((item, newIdx) => {
      if (draft.correct_options.includes(item.origIdx)) {
        remappedCorrect.push(newIdx);
      }
    });
    if (remappedCorrect.length === 0) {
      setModalError("Please mark at least 1 non-empty option as correct.");
      return;
    }

    if ((Number(draft.marks) || 0) < 1) {
      setModalError("Marks must be at least 1.");
      return;
    }

    const cleanedQuestion: AssessmentQuestion = {
      id:
        draft.id ||
        `q-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      prompt: draft.prompt.trim(),
      question_type: draft.question_type,
      options: trimmedWithMap.map((m) => m.text),
      correct_options:
        draft.question_type === "single_choice"
          ? [remappedCorrect[0]]
          : remappedCorrect,
      marks: Math.round(Number(draft.marks)),
    };

    const nextQuestions =
      editingIndex !== null
        ? questions.map((q, i) => (i === editingIndex ? cleanedQuestion : q))
        : [...questions, cleanedQuestion];

    const successMsg =
      editingIndex !== null
        ? `Updated Question #${editingIndex + 1}.`
        : `Added Question #${nextQuestions.length} to "${assessment?.title}".`;

    const ok = await persistQuestions(nextQuestions, successMsg);
    if (ok) {
      setModalOpen(false);
      setModalError(null);
    }
  };

  const handleDeleteQuestion = async (idx: number) => {
    const remaining = questions.filter((_, i) => i !== idx);
    await persistQuestions(remaining, `Deleted Question #${idx + 1}.`);
  };

  const openAiModal = () => {
    setAiPrompt("");
    setAiCount("5");
    setAiType("single_choice");
    setAiMarks("1");
    setAiError(null);
    setBanner(null);
    setAiModalOpen(true);
  };

  const handleGenerateAiQuestions = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assessment) return;
    if (aiPrompt.trim().length < 2) {
      setAiError("Please enter a topic or prompt (e.g., SQL joins & indexing).");
      return;
    }

    const numQuestions = Math.min(
      20,
      Math.max(1, Math.round(Number(aiCount) || 5))
    );
    const marksPerQuestion = Math.max(1, Math.round(Number(aiMarks) || 1));

    setAiError(null);
    setAiGenerating(true);
    try {
      const res = await generateAssessmentQuestions(assessment.id, {
        prompt: aiPrompt.trim(),
        num_questions: numQuestions,
        question_type: aiType,
        marks_per_question: marksPerQuestion,
      });
      setAssessment(res.assessment);
      setQuestions(res.assessment.questions || []);
      setAiModalOpen(false);
      setBanner(
        `AI generated and added ${res.added_question_ids.length} question(s) to "${res.assessment.title}".`
      );

      // Highlight newly added AI rows in light yellow for 6 seconds
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
      setHighlightedIds(new Set(res.added_question_ids));
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightedIds(new Set());
        highlightTimerRef.current = null;
      }, 6000);
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : "Failed to generate AI questions."
      );
    } finally {
      setAiGenerating(false);
    }
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="flex min-h-[280px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
            Loading assessment questions...
          </div>
        </div>
      </main>
    );
  }

  if (!assessment) {
    return (
      <main className="mx-auto max-w-4xl space-y-4 px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
          <p className="font-bold">{error || "Assessment not found."}</p>
          <Link
            href="/assessments"
            className="mt-4 inline-flex rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
          >
            ← Back to Assessments
          </Link>
        </div>
      </main>
    );
  }

  const optionColumnIndices = Array.from(
    { length: maxOptionsCount },
    (_, i) => i
  );

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="mb-1 flex items-center gap-2 text-xs font-medium text-slate-500">
            <Link href="/" className="hover:text-indigo-600">
              Home
            </Link>
            <span>/</span>
            <Link href="/assessments" className="hover:text-indigo-600">
              Assessments
            </Link>
            <span>/</span>
            <span className="font-semibold text-slate-800">
              Manage Questions
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              {assessment.title} — Questions
            </h1>
            <span className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-mono text-xs font-bold text-indigo-700">
              {assessment.id}
            </span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Duration: {assessment.duration_minutes} mins · Passing Marks:{" "}
            {assessment.passing_marks} · Total Marks: {totalMarks}
            {assessment.description ? ` · ${assessment.description}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openAddModal}
            className="rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm shadow-indigo-200 transition hover:bg-indigo-700"
          >
            + Add Question
          </button>
          <button
            type="button"
            disabled={saving || aiGenerating}
            onClick={openAiModal}
            className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs font-bold text-amber-800 transition hover:bg-amber-500 hover:text-white disabled:opacity-60"
          >
            ✨ AI Question
          </button>
          <Link
            href="/assessments"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            ← Back to Assessments
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-3.5 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}
      {banner && (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-3.5 text-xs font-semibold text-emerald-700">
          {banner}
        </div>
      )}

      {/* Questions Table */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-sm font-extrabold text-slate-900">
              Questions Table ({questions.length})
            </h2>
            <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
              Total Marks: {totalMarks}
            </span>
            <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
              Pass Marks: {assessment.passing_marks}
            </span>
          </div>
          {saving && (
            <span className="text-xs font-semibold text-indigo-600">
              Saving...
            </span>
          )}
        </div>

        {questions.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-10 text-center">
            <p className="text-sm font-bold text-slate-800">
              No questions added yet
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Click &ldquo;+ Add Question&rdquo; to open the question popup and add rows to this table.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2.5">
              <button
                type="button"
                onClick={openAddModal}
                className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-700"
              >
                + Add First Question
              </button>
              <button
                type="button"
                onClick={openAiModal}
                className="rounded-xl border border-amber-300 bg-amber-50 px-5 py-2.5 text-xs font-bold text-amber-800 hover:bg-amber-500 hover:text-white"
              >
                ✨ Generate with AI
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[960px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-500">
                  <th className="px-3 py-3">S.No</th>
                  <th className="px-3 py-3">Question Type</th>
                  <th className="min-w-[220px] px-3 py-3">Question</th>
                  <th className="px-3 py-3 text-center">Marks</th>
                  {optionColumnIndices.map((oi) => (
                    <th key={oi} className="min-w-[130px] px-3 py-3">
                      Option {oi + 1}
                    </th>
                  ))}
                  <th className="min-w-[140px] px-3 py-3">Correct Option</th>
                  <th className="px-3 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {questions.map((q, idx) => {
                  const correctLabels = q.correct_options
                    .map((ci) => `Option ${ci + 1}`)
                    .join(", ");

                  const isAiHighlighted = highlightedIds.has(q.id);

                  return (
                    <tr
                      key={q.id}
                      className={`align-top transition-colors duration-500 ${
                        isAiHighlighted
                          ? "bg-yellow-100/80 ring-1 ring-inset ring-yellow-300"
                          : "hover:bg-slate-50/80"
                      }`}
                    >
                      <td className="px-3 py-3.5 font-extrabold text-slate-700">
                        <div className="flex items-center gap-1.5">
                          <span>{idx + 1}</span>
                          {isAiHighlighted && (
                            <span className="rounded bg-amber-200 px-1.5 py-0.5 text-[9px] font-extrabold uppercase text-amber-900">
                              AI
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-3.5 whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            q.question_type === "single_choice"
                              ? "bg-sky-50 text-sky-700 ring-1 ring-sky-200"
                              : "bg-violet-50 text-violet-700 ring-1 ring-violet-200"
                          }`}
                        >
                          {q.question_type === "single_choice"
                            ? "Single Choice"
                            : "Multiple Choice"}
                        </span>
                      </td>
                      <td className="px-3 py-3.5 font-semibold text-slate-900">
                        {q.prompt}
                      </td>
                      <td className="px-3 py-3.5 text-center font-extrabold text-indigo-700">
                        {q.marks}
                      </td>
                      {optionColumnIndices.map((oi) => {
                        const val = q.options[oi];
                        const isCorrect =
                          val !== undefined && q.correct_options.includes(oi);
                        return (
                          <td
                            key={oi}
                            className={`px-3 py-3.5 ${
                              isCorrect
                                ? "font-semibold text-emerald-800 bg-emerald-50/50"
                                : "text-slate-600"
                            }`}
                          >
                            {val !== undefined ? val : "—"}
                          </td>
                        );
                      })}
                      <td className="px-3 py-3.5">
                        <span className="inline-flex rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-bold text-emerald-700">
                          ✓ {correctLabels}
                        </span>
                      </td>
                      <td className="px-3 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => openEditModal(idx)}
                            title={`Edit Question #${idx + 1}`}
                            aria-label={`Edit Question #${idx + 1}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-200 bg-indigo-50 text-indigo-700 transition hover:bg-indigo-600 hover:text-white disabled:opacity-50"
                          >
                            <svg
                              className="h-4 w-4"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={2}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                              />
                            </svg>
                          </button>
                          <button
                            type="button"
                            disabled={saving}
                            onClick={() => handleDeleteQuestion(idx)}
                            title={`Delete Question #${idx + 1}`}
                            aria-label={`Delete Question #${idx + 1}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200 bg-rose-50 text-rose-600 transition hover:bg-rose-600 hover:text-white disabled:opacity-50"
                          >
                            <svg
                              className="h-4 w-4"
                              fill="none"
                              viewBox="0 0 24 24"
                              stroke="currentColor"
                              strokeWidth={2}
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                              />
                            </svg>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Add / Edit Question Popup Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  {editingIndex !== null
                    ? `Edit Question #${editingIndex + 1}`
                    : "Add New Question"}
                </h3>
                <p className="text-xs text-slate-500">
                  {editingIndex !== null
                    ? "Update this question and it will stay at the same serial number."
                    : "Fill out the question, options, marks, and correct answer(s)."}
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-sm font-bold text-slate-500 hover:bg-slate-100"
              >
                ×
              </button>
            </div>

            <form
              onSubmit={handleModalSubmit}
              className="flex-1 space-y-5 overflow-y-auto p-6"
            >
              {modalError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
                  {modalError}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Question Type *
                  </label>
                  <select
                    value={draft.question_type}
                    onChange={(e) =>
                      updateDraftType(e.target.value as QuestionType)
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-indigo-500"
                  >
                    <option value="single_choice">
                      Single Choice (1 Correct)
                    </option>
                    <option value="multiple_choice">
                      Multiple Choice (1+ Correct)
                    </option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Marks *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={draft.marks}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        marks: Number(e.target.value) || 1,
                      }))
                    }
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Question *
                </label>
                <textarea
                  rows={3}
                  value={draft.prompt}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, prompt: e.target.value }))
                  }
                  placeholder="Enter your question prompt..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    Options — click left button to mark{" "}
                    {draft.question_type === "single_choice"
                      ? "the correct option"
                      : "all correct options"}
                  </span>
                  <button
                    type="button"
                    onClick={addDraftOption}
                    className="text-xs font-bold text-indigo-600 hover:underline"
                  >
                    + Add Option
                  </button>
                </div>

                <div className="space-y-2.5">
                  {draft.options.map((opt, optIdx) => {
                    const isCorrect = draft.correct_options.includes(optIdx);
                    return (
                      <div
                        key={optIdx}
                        className={`flex items-center gap-2.5 rounded-xl border p-2.5 transition ${
                          isCorrect
                            ? "border-emerald-400 bg-emerald-50/70"
                            : "border-slate-200 bg-slate-50/50"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleDraftCorrect(optIdx)}
                          title={
                            isCorrect ? "Marked as correct" : "Mark as correct"
                          }
                          className={`flex h-7 w-7 shrink-0 items-center justify-center border text-xs font-bold transition ${
                            draft.question_type === "single_choice"
                              ? "rounded-full"
                              : "rounded-md"
                          } ${
                            isCorrect
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : "border-slate-300 bg-white text-slate-400 hover:border-emerald-400"
                          }`}
                        >
                          {isCorrect ? "✓" : optIdx + 1}
                        </button>

                        <input
                          type="text"
                          value={opt}
                          onChange={(e) =>
                            updateDraftOption(optIdx, e.target.value)
                          }
                          placeholder={`Option ${optIdx + 1}`}
                          className="min-w-0 flex-1 bg-transparent text-sm font-medium text-slate-900 outline-none"
                        />

                        {isCorrect && (
                          <span className="shrink-0 rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                            Correct
                          </span>
                        )}

                        {draft.options.length > 2 && (
                          <button
                            type="button"
                            onClick={() => removeDraftOption(optIdx)}
                            className="px-1.5 text-xs font-bold text-slate-400 hover:text-rose-600"
                            title="Remove option"
                          >
                            ×
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={closeModal}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm shadow-indigo-200 transition hover:bg-indigo-700 disabled:opacity-60"
                >
                  {saving
                    ? "Saving..."
                    : editingIndex !== null
                    ? "Update Question"
                    : "Add Question"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* AI Question Generator Popup Modal */}
      {aiModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="relative w-full max-w-lg overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            {/* UI Blocking Activity Overlay while AI generates & saves */}
            {aiGenerating && (
              <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-3 bg-white/90 px-6 text-center backdrop-blur-xs">
                <span className="h-10 w-10 animate-spin rounded-full border-4 border-indigo-600 border-t-transparent" />
                <p className="text-sm font-extrabold text-slate-900">
                  Generating Questions with AI...
                </p>
                <p className="text-xs text-slate-500">
                  Creating questions and saving them directly to your assessment table.
                </p>
              </div>
            )}

            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-lg font-extrabold text-slate-900">
                  ✨ Generate Questions with AI
                </h3>
                <p className="text-xs text-slate-500">
                  Automatically generate and add questions to{" "}
                  <span className="font-semibold text-slate-700">
                    {assessment.title}
                  </span>
                  .
                </p>
              </div>
              <button
                type="button"
                disabled={aiGenerating}
                onClick={() => setAiModalOpen(false)}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-sm font-bold text-slate-500 hover:bg-slate-100 disabled:opacity-40"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleGenerateAiQuestions} className="space-y-4 p-6">
              {aiError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
                  {aiError}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Topic / Prompt *
                </label>
                <textarea
                  rows={3}
                  disabled={aiGenerating}
                  value={aiPrompt}
                  onChange={(e) => setAiPrompt(e.target.value)}
                  placeholder="e.g., SQL joins, indexing, GROUP BY vs HAVING, and window functions"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    No. of Questions *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    disabled={aiGenerating}
                    value={aiCount}
                    onChange={(e) => setAiCount(e.target.value)}
                    placeholder="e.g., 5"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-indigo-500"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Question Type
                  </label>
                  <select
                    disabled={aiGenerating}
                    value={aiType}
                    onChange={(e) =>
                      setAiType(e.target.value as AIGenerateQuestionType)
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 outline-none focus:border-indigo-500"
                  >
                    <option value="single_choice">Single Choice</option>
                    <option value="multiple_choice">Multiple Choice</option>
                    <option value="mixed">Mixed</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Marks / Question
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    disabled={aiGenerating}
                    value={aiMarks}
                    onChange={(e) => setAiMarks(e.target.value)}
                    placeholder="1"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-indigo-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  disabled={aiGenerating}
                  onClick={() => setAiModalOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={aiGenerating}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm shadow-indigo-200 transition hover:bg-indigo-700 disabled:opacity-60"
                >
                  ✨ Generate & Add
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}

export default function ManageAssessmentQuestionsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-center text-sm text-slate-500">
          Loading question builder...
        </div>
      }
    >
      <RoleGuard allowedRole="recruiter">
        <ManageQuestionsContent />
      </RoleGuard>
    </Suspense>
  );
}
