"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import type { JobPayload, JobPost, JobTemplate } from "@/types/resume";

interface JobsTabProps {
  templates: JobTemplate[];
  jobs: JobPost[];
  applicationCounts?: Record<string, number>;
  onCreateJob: (payload: JobPayload) => Promise<void>;
  onUpdateJob: (jobId: string, payload: JobPayload) => Promise<void>;
  onDeleteJob: (jobId: string) => Promise<void>;
  onSelectJobForScoring: (jobId: string) => void;
}

const EMPTY_FORM: JobPayload = {
  title: "",
  department: "Engineering",
  employment_type: "Full-time",
  location: "Remote / Hybrid",
  min_experience_years: 2,
  education: "Bachelor's degree or equivalent practical experience",
  required_skills: [],
  preferred_skills: [],
  description: "",
  template_used: null,
};

function SkillTagInput({
  label,
  placeholder,
  skills,
  onChange,
  chipTone,
}: {
  label: string;
  placeholder: string;
  skills: string[];
  onChange: (next: string[]) => void;
  chipTone: "indigo" | "slate";
}) {
  const [draft, setDraft] = useState("");

  const addSkill = (raw: string) => {
    const parts = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!parts.length) return;
    const existingLower = new Set(skills.map((s) => s.toLowerCase()));
    const merged = [...skills];
    for (const part of parts) {
      if (!existingLower.has(part.toLowerCase())) {
        existingLower.add(part.toLowerCase());
        merged.push(part);
      }
    }
    onChange(merged);
    setDraft("");
  };

  const chipStyle =
    chipTone === "indigo"
      ? "bg-indigo-50 text-indigo-700 border-indigo-200"
      : "bg-slate-100 text-slate-700 border-slate-200";

  return (
    <div>
      <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
        {label}
      </label>
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-2 focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-100">
        {skills.map((skill) => (
          <span
            key={skill}
            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium ${chipStyle}`}
          >
            {skill}
            <button
              type="button"
              onClick={() => onChange(skills.filter((s) => s !== skill))}
              className="ml-0.5 text-slate-400 hover:text-slate-700"
              aria-label={`Remove ${skill}`}
            >
              ×
            </button>
          </span>
        ))}
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              addSkill(draft);
            }
          }}
          onBlur={() => addSkill(draft)}
          placeholder={placeholder}
          className="min-w-[160px] flex-1 bg-transparent px-1.5 py-1 text-sm text-slate-800 outline-none placeholder:text-slate-400"
        />
      </div>
      <p className="mt-1 text-[11px] text-slate-400">
        Press Enter or comma to add a skill tag.
      </p>
    </div>
  );
}

export function JobsTab({
  templates,
  jobs,
  applicationCounts = {},
  onCreateJob,
  onUpdateJob,
  onDeleteJob,
  onSelectJobForScoring,
}: JobsTabProps) {
  const formRef = useRef<HTMLFormElement | null>(null);
  const [form, setForm] = useState<JobPayload>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const applyTemplate = (tpl: JobTemplate) => {
    setEditingId(null);
    setError(null);
    setSuccessMsg(`Loaded template: ${tpl.name}`);
    setForm({
      title: tpl.title,
      department: tpl.department,
      employment_type: tpl.employment_type,
      location: tpl.location,
      min_experience_years: tpl.min_experience_years,
      education: tpl.education,
      required_skills: [...tpl.required_skills],
      preferred_skills: [...tpl.preferred_skills],
      description: tpl.description,
      template_used: tpl.template_id,
    });
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const startEdit = (job: JobPost) => {
    setEditingId(job.id);
    setError(null);
    setSuccessMsg(null);
    setForm({
      title: job.title,
      department: job.department,
      employment_type: job.employment_type,
      location: job.location,
      min_experience_years: job.min_experience_years,
      education: job.education,
      required_skills: [...job.required_skills],
      preferred_skills: [...job.preferred_skills],
      description: job.description,
      template_used: job.template_used ?? null,
    });
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const resetForm = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError(null);
    setSuccessMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (form.title.trim().length < 2) {
      setError("Please enter a job title.");
      return;
    }
    if (form.description.trim().length < 10) {
      setError("Please enter a job description (at least 10 characters).");
      return;
    }

    setSaving(true);
    try {
      if (editingId) {
        await onUpdateJob(editingId, form);
        setSuccessMsg("Job post updated successfully.");
      } else {
        await onCreateJob(form);
        setSuccessMsg("Job post published! You can now score resumes against it.");
      }
      setEditingId(null);
      setForm(EMPTY_FORM);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save job post.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* Templates Gallery */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Quick-Start Job Templates
            </h2>
            <p className="text-sm text-slate-500">
              Pick a role template to pre-fill required skills, experience, and description, then customize as needed.
            </p>
          </div>
          <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
            {templates.length} Templates Available
          </span>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {templates.map((tpl) => (
            <div
              key={tpl.template_id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition hover:border-indigo-300 hover:bg-white hover:shadow-sm"
            >
              <div>
                <div className="mb-2 flex items-center justify-between gap-2">
                  <span className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
                    {tpl.category}
                  </span>
                  <span className="text-xs font-medium text-slate-500">
                    {tpl.min_experience_years}+ yrs exp
                  </span>
                </div>
                <h3 className="text-sm font-bold text-slate-900">{tpl.name}</h3>
                <p className="mt-1 line-clamp-2 text-xs text-slate-600">
                  {tpl.description}
                </p>
                <div className="mt-3 flex flex-wrap gap-1">
                  {tpl.required_skills.slice(0, 5).map((skill) => (
                    <span
                      key={skill}
                      className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700"
                    >
                      {skill}
                    </span>
                  ))}
                  {tpl.required_skills.length > 5 && (
                    <span className="rounded-md bg-slate-200/70 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                      +{tpl.required_skills.length - 5}
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => applyTemplate(tpl)}
                className="mt-4 w-full rounded-lg border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-600 hover:text-white"
              >
                Use Template
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Builder + Saved Jobs */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Form */}
        <form
          ref={formRef}
          onSubmit={handleSubmit}
          className="scroll-mt-24 space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm lg:col-span-7"
        >
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                {editingId ? "Edit Job Post" : "Create Job Post"}
              </h2>
              <p className="text-xs text-slate-500">
                Define the role requirements used to score candidate resumes out of 100.
              </p>
            </div>
            {(editingId || form.title || form.description) && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Clear Form
              </button>
            )}
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {error}
            </div>
          )}
          {successMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700">
              {successMsg}
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Job Title *
              </label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="e.g., Full-Stack Engineer (Next.js + Python)"
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Department
              </label>
              <input
                type="text"
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Min Experience (Years)
              </label>
              <input
                type="number"
                min={0}
                max={40}
                step={0.5}
                value={form.min_experience_years}
                onChange={(e) =>
                  setForm({
                    ...form,
                    min_experience_years: Number(e.target.value) || 0,
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Location
              </label>
              <input
                type="text"
                value={form.location}
                onChange={(e) => setForm({ ...form, location: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                Employment Type
              </label>
              <select
                value={form.employment_type}
                onChange={(e) =>
                  setForm({ ...form, employment_type: e.target.value })
                }
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
              >
                <option value="Full-time">Full-time</option>
                <option value="Part-time">Part-time</option>
                <option value="Contract">Contract</option>
                <option value="Internship">Internship</option>
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Education Requirement
            </label>
            <input
              type="text"
              value={form.education}
              onChange={(e) => setForm({ ...form, education: e.target.value })}
              placeholder="e.g., B.S. in Computer Science or equivalent"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <SkillTagInput
            label="Required Skills (Core Weight)"
            placeholder="Type skill (e.g., Python, React, SQL)..."
            skills={form.required_skills}
            onChange={(required_skills) => setForm({ ...form, required_skills })}
            chipTone="indigo"
          />

          <SkillTagInput
            label="Preferred / Bonus Skills"
            placeholder="Type bonus skill (e.g., Docker, AWS)..."
            skills={form.preferred_skills}
            onChange={(preferred_skills) =>
              setForm({ ...form, preferred_skills })
            }
            chipTone="slate"
          />

          <div>
            <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
              Job Description & Responsibilities *
            </label>
            <textarea
              required
              rows={4}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Describe the day-to-day responsibilities, project ownership, and expectations..."
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {saving
              ? "Saving..."
              : editingId
              ? "Save Job Changes"
              : "Publish Job Post"}
          </button>
        </form>

        {/* Active Job Posts */}
        <div className="space-y-4 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">
              Active Job Posts ({jobs.length})
            </h2>
          </div>

          {jobs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              No job posts yet. Pick a template or create one on the left!
            </div>
          ) : (
            <div className="space-y-3">
              {jobs.map((job) => (
                <div
                  key={job.id}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:border-slate-300"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        {job.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {job.department} · {job.location} ·{" "}
                        <span className="font-semibold text-slate-700">
                          {job.min_experience_years}+ yrs exp
                        </span>
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-600">
                      {job.employment_type}
                    </span>
                  </div>

                  <p className="mt-2.5 line-clamp-2 text-xs text-slate-600">
                    {job.description}
                  </p>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {job.required_skills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => startEdit(job)}
                        className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteJob(job.id)}
                        className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-medium text-rose-600 hover:bg-rose-50"
                      >
                        Delete
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/jobs/${encodeURIComponent(job.id)}/responses`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-600 hover:text-white"
                      >
                        See Responses
                        <span className="rounded-full bg-white px-1.5 py-0.2 text-[10px] font-bold text-indigo-700">
                          {applicationCounts[job.id] ?? 0}
                        </span>
                      </Link>
                      <Link
                        href={`/jobs/${encodeURIComponent(job.id)}/pipeline`}
                        className="inline-flex items-center rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 transition hover:bg-emerald-600 hover:text-white"
                      >
                        Pipeline
                      </Link>
                      <button
                        type="button"
                        onClick={() => onSelectJobForScoring(job.id)}
                        className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-indigo-600"
                      >
                        Score Resumes →
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
