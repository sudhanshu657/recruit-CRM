"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { RoleGuard } from "@/components/RoleGuard";
import {
  createAssessment,
  deleteAssessment,
  fetchAssessments,
  updateAssessment,
} from "@/lib/api";
import type { AssessmentOut } from "@/types/resume";

function AssessmentsContent() {
  const [assessments, setAssessments] = useState<AssessmentOut[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Simple New / Edit Assessment Metadata Form (Name, Time, Passing Marks, Description)
  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [durationMinutes, setDurationMinutes] = useState("15");
  const [passingMarks, setPassingMarks] = useState("10");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchAssessments()
      .then((list) => {
        if (!active) return;
        setAssessments(list);
        setError(null);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load assessments."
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

  const filteredAssessments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return assessments;
    return assessments.filter((a) =>
      `${a.id} ${a.title} ${a.description}`.toLowerCase().includes(q)
    );
  }, [assessments, searchQuery]);

  const openCreateForm = () => {
    setEditingId(null);
    setTitle("");
    setDurationMinutes("15");
    setPassingMarks("10");
    setDescription("");
    setFormError(null);
    setBanner(null);
    setFormOpen(true);
  };

  const openEditForm = (item: AssessmentOut) => {
    setEditingId(item.id);
    setTitle(item.title);
    setDurationMinutes(String(item.duration_minutes));
    setPassingMarks(String(item.passing_marks));
    setDescription(item.description);
    setFormError(null);
    setBanner(null);
    setFormOpen(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleCopyId = async (id: string) => {
    try {
      await navigator.clipboard.writeText(id);
      setCopiedId(id);
      setTimeout(() => {
        setCopiedId((cur) => (cur === id ? null : cur));
      }, 1500);
    } catch {
      // Clipboard may be blocked on insecure origins
    }
  };

  const handleSaveMetadata = async (e: React.FormEvent) => {
    e.preventDefault();
    if (title.trim().length < 2) {
      setFormError("Please enter an assessment name.");
      return;
    }

    const duration = Math.max(5, Math.round(Number(durationMinutes) || 15));
    const passMarks = Math.max(0, Math.round(Number(passingMarks) || 0));

    setFormError(null);
    setSaving(true);
    try {
      if (editingId) {
        const updated = await updateAssessment(editingId, {
          title: title.trim(),
          duration_minutes: duration,
          passing_marks: passMarks,
          description: description.trim(),
        });
        setAssessments((prev) =>
          prev.map((a) => (a.id === updated.id ? updated : a))
        );
        setBanner(`Updated "${updated.title}" (${updated.id}).`);
      } else {
        const created = await createAssessment({
          title: title.trim(),
          category: "Technical",
          duration_minutes: duration,
          passing_marks: passMarks,
          description: description.trim(),
          questions: [],
        });
        setAssessments((prev) => [created, ...prev]);
        setBanner(
          `Saved "${created.title}" (${created.id}). Click "Add Questions →" on the card below to build its questions.`
        );
      }
      setFormOpen(false);
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : "Failed to save assessment."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (item: AssessmentOut) => {
    setError(null);
    try {
      const copy = await createAssessment({
        title: `${item.title} (Copy)`,
        category: item.category || "Technical",
        duration_minutes: item.duration_minutes,
        passing_marks: item.passing_marks,
        description: item.description,
        questions: item.questions.map((q, idx) => ({
          ...q,
          id: `q-copy-${Date.now().toString(36)}-${idx}`,
        })),
      });
      setAssessments((prev) => [copy, ...prev]);
      setBanner(`Duplicated "${item.title}" as reusable ID ${copy.id}.`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to duplicate assessment."
      );
    }
  };

  const handleDelete = async (item: AssessmentOut) => {
    setDeletingId(item.id);
    setError(null);
    try {
      await deleteAssessment(item.id);
      setAssessments((prev) => prev.filter((a) => a.id !== item.id));
      setBanner(`Deleted assessment "${item.title}".`);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete assessment."
      );
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      {/* Header */}
      <section className="rounded-3xl border border-indigo-100 bg-gradient-to-br from-white via-indigo-50/40 to-emerald-50/30 p-7 shadow-sm sm:p-9">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <span className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-bold text-indigo-700">
              Reusable Assessment Bank · Technical Rounds
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl">
              Assessments
            </h1>
            <p className="text-sm text-slate-600">
              Create an assessment first with its name, duration, passing marks, and instructions — then click{" "}
              <strong className="text-slate-900">Add Questions</strong> on any assessment to build single- or multiple-choice questions.
            </p>
          </div>
          <button
            type="button"
            onClick={() => (formOpen ? setFormOpen(false) : openCreateForm())}
            className="rounded-xl bg-indigo-600 px-5 py-3 text-xs font-bold text-white shadow-sm shadow-indigo-200 transition hover:bg-indigo-700 sm:text-sm"
          >
            {formOpen ? "Cancel" : "+ New Assessment"}
          </button>
        </div>
      </section>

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

      {/* Simple Create / Edit Assessment Metadata Form */}
      {formOpen && (
        <section className="rounded-3xl border border-indigo-200 bg-white p-6 shadow-md sm:p-8">
          <div className="border-b border-slate-100 pb-4">
            <h2 className="text-xl font-extrabold text-slate-900">
              {editingId ? `Edit Assessment (${editingId})` : "Create New Assessment"}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Save the assessment details first, then add questions on its dedicated question builder page.
            </p>
          </div>

          <form onSubmit={handleSaveMetadata} className="mt-5 space-y-5">
            {formError && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
                {formError}
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Assessment Name *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., SQL Question"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Time / Duration (Mins) *
                </label>
                <input
                  type="number"
                  min={5}
                  max={240}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500"
                />
              </div>
              <div className="sm:col-span-3">
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Passing Marks
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000}
                  value={passingMarks}
                  onChange={(e) => setPassingMarks(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500"
                />
              </div>
              <div className="sm:col-span-12">
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Description / Candidate Instructions
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Write instructions or what this assessment tests..."
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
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
                  : editingId
                  ? "Save Details"
                  : "Save Assessment"}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Search */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search assessments by ID (e.g., asmt-...) or name..."
          className="w-full max-w-md rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:bg-white sm:text-sm"
        />
      </section>

      {/* Assessment Cards Grid */}
      {loading ? (
        <div className="flex min-h-[240px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
            Loading reusable assessments...
          </div>
        </div>
      ) : filteredAssessments.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <h3 className="text-base font-bold text-slate-800">
            {assessments.length === 0
              ? "No assessments created yet"
              : "No matching assessments"}
          </h3>
          <p className="mt-1 text-sm text-slate-500">
            {assessments.length === 0
              ? "Click '+ New Assessment' above to save your first assessment, then add questions to it."
              : "Try clearing your search query."}
          </p>
          {assessments.length === 0 && (
            <button
              type="button"
              onClick={openCreateForm}
              className="mt-5 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-700"
            >
              + Create First Assessment
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {filteredAssessments.map((item) => (
            <article
              key={item.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition hover:border-indigo-300 hover:shadow-md"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopyId(item.id)}
                    title="Copy reusable Assessment ID"
                    className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-1 font-mono text-[11px] font-bold text-indigo-700 transition hover:bg-indigo-600 hover:text-white"
                  >
                    {copiedId === item.id ? "Copied ID ✓" : `ID: ${item.id}`}
                  </button>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                    {item.duration_minutes} mins
                  </span>
                </div>

                <h2 className="mt-3 text-lg font-extrabold text-slate-900">
                  {item.title}
                </h2>
                {item.description && (
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    {item.description}
                  </p>
                )}

                <div className="mt-4 grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl bg-slate-50 p-2.5 text-center">
                    <span className="block text-[10px] font-semibold uppercase text-slate-400">
                      Questions
                    </span>
                    <span className="mt-0.5 block text-sm font-extrabold text-slate-900">
                      {item.questions.length}
                    </span>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-2.5 text-center">
                    <span className="block text-[10px] font-semibold uppercase text-slate-400">
                      Total Marks
                    </span>
                    <span className="mt-0.5 block text-sm font-extrabold text-indigo-700">
                      {item.total_marks}
                    </span>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-2.5 text-center">
                    <span className="block text-[10px] font-semibold uppercase text-slate-400">
                      Pass Marks
                    </span>
                    <span className="mt-0.5 block text-sm font-extrabold text-emerald-700">
                      {item.passing_marks}
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4 text-xs">
                <div className="flex flex-wrap gap-2">
                  <Link
                    href={`/assessments/${encodeURIComponent(item.id)}/questions`}
                    className="rounded-xl bg-indigo-600 px-4 py-2 font-bold text-white shadow-2xs transition hover:bg-indigo-700"
                  >
                    {item.questions.length > 0
                      ? `Manage Questions (${item.questions.length}) →`
                      : "Add Questions →"}
                  </Link>
                  <button
                    type="button"
                    onClick={() => openEditForm(item)}
                    className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    Edit Details
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDuplicate(item)}
                    className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-2 font-semibold text-indigo-700 hover:bg-indigo-100"
                  >
                    Duplicate
                  </button>
                </div>

                <button
                  type="button"
                  disabled={deletingId === item.id}
                  onClick={() => handleDelete(item)}
                  className="rounded-xl border border-rose-200 px-3 py-2 font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-60"
                >
                  {deletingId === item.id ? "Deleting..." : "Delete"}
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}

export default function AssessmentsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 text-center text-sm text-slate-500">
          Loading assessments...
        </div>
      }
    >
      <RoleGuard allowedRole="recruiter">
        <AssessmentsContent />
      </RoleGuard>
    </Suspense>
  );
}
