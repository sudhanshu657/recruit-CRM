"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { fetchJobs, fetchResults, fetchTemplates } from "@/lib/api";
import type { JobPost, JobTemplate, ParseAndScoreResponse } from "@/types/resume";

export default function HomePage() {
  const [jobs, setJobs] = useState<JobPost[]>([]);
  const [templates, setTemplates] = useState<JobTemplate[]>([]);
  const [results, setResults] = useState<ParseAndScoreResponse[]>([]);
  const [offline, setOffline] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.all([fetchJobs(), fetchTemplates(), fetchResults()])
      .then(([jobList, tplList, resList]) => {
        if (!active) return;
        setJobs(jobList);
        setTemplates(tplList);
        setResults(resList);
        setOffline(false);
      })
      .catch(() => {
        if (active) setOffline(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <main className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6 sm:py-10">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl border border-indigo-100 bg-gradient-to-br from-white via-indigo-50/50 to-violet-50/70 p-8 shadow-sm sm:p-12">
        <div className="max-w-3xl space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200 bg-white/90 px-3.5 py-1 text-xs font-semibold text-indigo-700 shadow-2xs">
            <span className="h-2 w-2 rounded-full bg-indigo-600" />
            Smart Hiring · Automated Resume Screening & 0–100 Fit Scoring
          </div>

          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
            Screen Resumes Against Job Templates in Seconds
          </h1>

          <p className="text-base leading-relaxed text-slate-600 sm:text-lg">
            Build structured job postings from reusable role templates, upload candidate resumes to extract skills and experience automatically, and get an instant fit score out of{" "}
            <span className="font-bold text-slate-900">100</span>.
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              href="/jobs"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white shadow-md shadow-indigo-200 transition hover:bg-indigo-700"
            >
              <span>Create Job Post & Templates</span>
              <span aria-hidden="true">→</span>
            </Link>
            <Link
              href="/resume-scorer"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-bold text-slate-800 shadow-2xs transition hover:border-indigo-300 hover:text-indigo-700"
            >
              <span>Go to Resume Uploader</span>
              <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </section>

      {offline && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-sm text-amber-900">
          <p className="font-bold">Screening service is currently offline</p>
          <p className="mt-1 text-xs text-amber-800">
            Please ensure the application service is running, then refresh this page to load your job posts and resume evaluations.
          </p>
        </div>
      )}

      {/* Workspace Snapshot Metrics */}
      <section className="grid gap-4 sm:grid-cols-3">
        <Link
          href="/jobs"
          className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition hover:border-indigo-300 hover:shadow-md"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Active Job Posts
          </p>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">
            {loading ? "—" : jobs.length}
          </p>
          <p className="mt-2 text-xs font-semibold text-indigo-600 group-hover:underline">
            Manage or create job posts →
          </p>
        </Link>

        <Link
          href="/jobs"
          className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition hover:border-indigo-300 hover:shadow-md"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Ready-Made Templates
          </p>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">
            {loading ? "—" : templates.length}
          </p>
          <p className="mt-2 text-xs font-semibold text-indigo-600 group-hover:underline">
            Browse engineering, AI & PM templates →
          </p>
        </Link>

        <Link
          href="/resume-scorer"
          className="group rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition hover:border-indigo-300 hover:shadow-md"
        >
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Resumes Evaluated
          </p>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">
            {loading ? "—" : results.length}
          </p>
          <p className="mt-2 text-xs font-semibold text-indigo-600 group-hover:underline">
            Upload & score a resume →
          </p>
        </Link>
      </section>

      {/* Two Core Modules */}
      <section className="grid gap-6 md:grid-cols-2">
        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-7 shadow-xs">
          <div>
            <span className="inline-flex rounded-lg bg-indigo-50 px-2.5 py-1 text-xs font-bold text-indigo-700">
              Step 1 · Job Setup
            </span>
            <h2 className="mt-3 text-xl font-bold text-slate-900">
              Job Post Templates & Requirements
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Pick from curated role templates (Frontend, Backend, Full-Stack, AI/ML, Data Analyst, PM) or customize required skills, bonus skills, minimum experience years, and education criteria.
            </p>
          </div>
          <div className="mt-6">
            <Link
              href="/jobs"
              className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-indigo-600"
            >
              Open Job Post Templates →
            </Link>
          </div>
        </div>

        <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-7 shadow-xs">
          <div>
            <span className="inline-flex rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
              Step 2 · Resume Scoring
            </span>
            <h2 className="mt-3 text-xl font-bold text-slate-900">
              Split-View Resume Uploader & 0–100 Scorer
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Select a target job and upload a PDF, image, DOCX, or TXT resume on the left. View the extracted candidate profile, matched vs. missing skills, and a 0–100 fit score on the right.
            </p>
          </div>
          <div className="mt-6">
            <Link
              href="/resume-scorer"
              className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white transition hover:bg-indigo-700"
            >
              Open Resume Uploader →
            </Link>
          </div>
        </div>
      </section>

      {/* Active Jobs Quick Jump */}
      {jobs.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-900">
              Jump Straight Into Scoring a Job
            </h2>
            <Link
              href="/jobs"
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              View all jobs →
            </Link>
          </div>
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {jobs.slice(0, 3).map((job) => (
              <div
                key={job.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                      {job.department}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      {job.min_experience_years}+ yrs
                    </span>
                  </div>
                  <h3 className="mt-2 text-base font-bold text-slate-900">
                    {job.title}
                  </h3>
                  <div className="mt-3 flex flex-wrap gap-1">
                    {job.required_skills.slice(0, 5).map((s) => (
                      <span
                        key={s}
                        className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
                <Link
                  href={`/resume-scorer?jobId=${encodeURIComponent(job.id)}`}
                  className="mt-4 inline-flex w-full items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50/50 px-3 py-2 text-xs font-bold text-indigo-700 transition hover:bg-indigo-600 hover:text-white"
                >
                  Score Resumes for This Job →
                </Link>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
