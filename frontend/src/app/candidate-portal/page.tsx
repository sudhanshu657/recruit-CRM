"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { CandidateChatBot } from "@/components/CandidateChatBot";
import { RoleGuard } from "@/components/RoleGuard";
import { fetchJobs } from "@/lib/api";
import type { JobPost } from "@/types/resume";

function CandidatePortalContent() {
  const [jobs, setJobs] = useState<JobPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("All");
  const [typeFilter, setTypeFilter] = useState("All");

  useEffect(() => {
    let active = true;
    fetchJobs()
      .then((list) => {
        if (active) {
          setJobs(list);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load open positions right now."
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

  const departments = useMemo(() => {
    const unique = Array.from(new Set(jobs.map((j) => j.department).filter(Boolean)));
    return ["All", ...unique];
  }, [jobs]);

  const employmentTypes = useMemo(() => {
    const unique = Array.from(
      new Set(jobs.map((j) => j.employment_type).filter(Boolean))
    );
    return ["All", ...unique];
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return jobs.filter((job) => {
      if (departmentFilter !== "All" && job.department !== departmentFilter) {
        return false;
      }
      if (typeFilter !== "All" && job.employment_type !== typeFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = `${job.title} ${job.department} ${job.location} ${job.description} ${job.required_skills.join(" ")} ${job.preferred_skills.join(" ")}`.toLowerCase();
      return haystack.includes(q);
    });
  }, [jobs, searchQuery, departmentFilter, typeFilter]);

  return (
    <main className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6">
      {/* Careers Hero */}
      <section className="rounded-3xl border border-indigo-100 bg-gradient-to-br from-white via-indigo-50/40 to-emerald-50/40 p-7 shadow-sm sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-2xl space-y-2.5">
            <span className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              Candidate Portal · Open Positions
            </span>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Explore Open Roles & Apply Directly
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
              Browse all active roles posted by our hiring team. Select a position that fits your background and submit your application with your resume in under a minute.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Link
              href="/candidate-portal/applications"
              className="inline-flex items-center gap-2 rounded-2xl border border-indigo-200 bg-white px-5 py-3.5 text-xs font-bold text-indigo-700 shadow-2xs transition hover:bg-indigo-600 hover:text-white sm:text-sm"
            >
              My Applications & Live Status →
            </Link>
            <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4 text-center shadow-2xs">
              <span className="block text-xs font-semibold uppercase tracking-wide text-slate-400">
                Open Roles
              </span>
              <span className="mt-1 block text-3xl font-extrabold text-indigo-600">
                {loading ? "—" : jobs.length}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Search & Filter Bar */}
      <section className="grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:grid-cols-12">
        <div className="sm:col-span-6">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by job title, skill (e.g. React, Java, Python), or location..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-100"
          />
        </div>
        <div className="sm:col-span-3">
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-indigo-500"
          >
            {departments.map((dept) => (
              <option key={dept} value={dept}>
                {dept === "All" ? "All Departments" : dept}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-3">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800 outline-none focus:border-indigo-500"
          >
            {employmentTypes.map((t) => (
              <option key={t} value={t}>
                {t === "All" ? "All Employment Types" : t}
              </option>
            ))}
          </select>
        </div>
      </section>

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-5 py-4 text-sm text-rose-800">
          {error}
        </div>
      )}

      {/* Jobs Grid */}
      {loading ? (
        <div className="flex min-h-[260px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
            Loading open positions...
          </div>
        </div>
      ) : filteredJobs.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-base font-bold text-slate-800">
            No matching jobs found
          </p>
          <p className="mt-1 text-sm text-slate-500">
            Try clearing your search or filters to see all available roles.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {filteredJobs.map((job) => (
            <article
              key={job.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs transition hover:border-indigo-300 hover:shadow-md"
            >
              <div>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-extrabold text-slate-900">
                      {job.title}
                    </h2>
                    <p className="mt-0.5 text-xs font-medium text-slate-500">
                      {job.department} · {job.location} ·{" "}
                      <span className="font-semibold text-slate-700">
                        {job.min_experience_years}+ yrs experience
                      </span>
                    </p>
                  </div>
                  <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                    {job.employment_type}
                  </span>
                </div>

                {job.education && (
                  <p className="mt-2.5 text-xs text-slate-500">
                    <span className="font-semibold text-slate-700">
                      Education:
                    </span>{" "}
                    {job.education}
                  </p>
                )}

                <p className="mt-3 text-sm leading-relaxed text-slate-600">
                  {job.description}
                </p>

                {job.required_skills.length > 0 && (
                  <div className="mt-4">
                    <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-400">
                      Required Skills
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {job.required_skills.map((skill) => (
                        <span
                          key={skill}
                          className="rounded-md bg-indigo-50 px-2.5 py-0.5 text-xs font-medium text-indigo-700"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {job.preferred_skills.length > 0 && (
                  <div className="mt-3">
                    <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-400">
                      Good to Have
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {job.preferred_skills.map((skill) => (
                        <span
                          key={skill}
                          className="rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="mt-6 border-t border-slate-100 pt-4">
                <Link
                  href={`/candidate-portal/apply/${encodeURIComponent(job.id)}`}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm shadow-indigo-200 transition hover:bg-indigo-700"
                >
                  Apply Now →
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}

      <CandidateChatBot jobs={jobs} />
    </main>
  );
}

export default function CandidatePortalPage() {
  return (
    <RoleGuard allowedRole="candidate">
      <CandidatePortalContent />
    </RoleGuard>
  );
}
