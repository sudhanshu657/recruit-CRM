"use client";

import { useEffect, useMemo, useState } from "react";
import { CandidateChatBot } from "@/components/CandidateChatBot";
import { RoleGuard } from "@/components/RoleGuard";
import { useAuth } from "@/context/AuthContext";
import { applyToJob, fetchJobs } from "@/lib/api";
import type { ApplicationOut, JobPost } from "@/types/resume";

function CandidatePortalContent() {
  const { user } = useAuth();
  const [jobs, setJobs] = useState<JobPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [departmentFilter, setDepartmentFilter] = useState("All");
  const [typeFilter, setTypeFilter] = useState("All");

  // Application Modal State
  const [applyingJob, setApplyingJob] = useState<JobPost | null>(null);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [location, setLocation] = useState("");
  const [experienceYears, setExperienceYears] = useState<string>("1");
  const [portfolioUrl, setPortfolioUrl] = useState("");
  const [coverNote, setCoverNote] = useState("");
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedApp, setSubmittedApp] = useState<ApplicationOut | null>(null);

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

  const openApplyModal = (job: JobPost) => {
    setApplyingJob(job);
    setSubmittedApp(null);
    setSubmitError(null);
    setResumeFile(null);
    if (user) {
      setFullName((prev) => prev || user.full_name);
      setEmail((prev) => prev || user.email);
      setPhone((prev) => prev || user.phone);
    }
  };

  const closeModal = () => {
    if (submitting) return;
    setApplyingJob(null);
    setSubmitError(null);
  };

  const resetFormFields = () => {
    setFullName("");
    setEmail("");
    setPhone("");
    setLocation("");
    setExperienceYears("1");
    setPortfolioUrl("");
    setCoverNote("");
    setResumeFile(null);
  };

  const handleSubmitApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!applyingJob) return;

    if (!fullName.trim() || !email.trim() || !phone.trim()) {
      setSubmitError("Please fill in your full name, email, and phone number.");
      return;
    }
    if (!resumeFile) {
      setSubmitError("Please attach your resume file before submitting.");
      return;
    }

    setSubmitError(null);
    setSubmitting(true);
    try {
      const res = await applyToJob({
        jobId: applyingJob.id,
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        location: location.trim(),
        experienceYears: Number(experienceYears) || 0,
        portfolioUrl: portfolioUrl.trim(),
        coverNote: coverNote.trim(),
        resumeFile,
      });
      setSubmittedApp(res.application);
      resetFormFields();
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : "Failed to submit application. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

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
          <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4 text-center shadow-2xs">
            <span className="block text-xs font-semibold uppercase tracking-wide text-slate-400">
              Open Roles
            </span>
            <span className="mt-1 block text-3xl font-extrabold text-indigo-600">
              {loading ? "—" : jobs.length}
            </span>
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
                <button
                  type="button"
                  onClick={() => openApplyModal(job)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm shadow-indigo-200 transition hover:bg-indigo-700"
                >
                  Apply Now →
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Application Modal */}
      {applyingJob && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="apply-modal-title"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl sm:p-8">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                  {applyingJob.department} · {applyingJob.employment_type}
                </span>
                <h2
                  id="apply-modal-title"
                  className="mt-1.5 text-xl font-extrabold text-slate-900"
                >
                  Apply for {applyingJob.title}
                </h2>
                <p className="text-xs text-slate-500">
                  {applyingJob.location} · Min {applyingJob.min_experience_years}{" "}
                  yrs experience
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-sm font-bold text-slate-500 hover:bg-slate-100"
                aria-label="Close application form"
              >
                ×
              </button>
            </div>

            {submittedApp ? (
              <div className="space-y-4 py-8 text-center">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-2xl font-bold text-emerald-700">
                  ✓
                </div>
                <h3 className="text-xl font-extrabold text-slate-900">
                  Application Submitted!
                </h3>
                <p className="mx-auto max-w-md text-sm text-slate-600">
                  Thank you,{" "}
                  <span className="font-semibold text-slate-900">
                    {submittedApp.full_name}
                  </span>
                  . Your resume ({submittedApp.resume_filename}) has been sent to
                  the hiring team for{" "}
                  <span className="font-semibold text-slate-900">
                    {submittedApp.job_title}
                  </span>
                  .
                </p>
                <p className="text-xs text-slate-400">
                  Reference ID: {submittedApp.id}
                </p>
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-bold text-white hover:bg-indigo-700"
                  >
                    Back to Open Roles
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitApplication} className="mt-5 space-y-4">
                {submitError && (
                  <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
                    {submitError}
                  </div>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="e.g., Priya Sharma"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Phone Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+91 98765 43210"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Total Experience (Years)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={50}
                      step={0.5}
                      value={experienceYears}
                      onChange={(e) => setExperienceYears(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Current City / Location
                    </label>
                    <input
                      type="text"
                      value={location}
                      onChange={(e) => setLocation(e.target.value)}
                      placeholder="e.g., Bengaluru, India"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                      LinkedIn / GitHub / Portfolio URL
                    </label>
                    <input
                      type="url"
                      value={portfolioUrl}
                      onChange={(e) => setPortfolioUrl(e.target.value)}
                      placeholder="https://linkedin.com/in/..."
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                    />
                  </div>
                </div>

                {/* Resume Dropzone */}
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Upload Resume *
                  </label>
                  <label
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOver(true);
                    }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOver(false);
                      const dropped = e.dataTransfer.files?.[0];
                      if (dropped) {
                        setResumeFile(dropped);
                        setSubmitError(null);
                      }
                    }}
                    className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-6 text-center transition ${
                      dragOver
                        ? "border-indigo-500 bg-indigo-50/70"
                        : resumeFile
                        ? "border-emerald-300 bg-emerald-50/50"
                        : "border-slate-300 bg-slate-50 hover:border-indigo-400"
                    }`}
                  >
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.txt,.md"
                      className="hidden"
                      onChange={(e) => {
                        const chosen = e.target.files?.[0] || null;
                        setResumeFile(chosen);
                        setSubmitError(null);
                      }}
                    />
                    {resumeFile ? (
                      <>
                        <p className="text-sm font-bold text-slate-900">
                          {resumeFile.name}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {(resumeFile.size / 1024).toFixed(1)} KB · Click or
                          drop to replace
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-sm font-semibold text-slate-800">
                          Drop your resume here or click to browse
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Supports PDF, PNG, JPG, Word (.docx), or TXT
                        </p>
                      </>
                    )}
                  </label>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Cover Note (Optional)
                  </label>
                  <textarea
                    rows={3}
                    value={coverNote}
                    onChange={(e) => setCoverNote(e.target.value)}
                    placeholder="Briefly highlight relevant projects or why you're interested in this role..."
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                </div>

                <div className="flex items-center justify-end gap-3 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={closeModal}
                    className="rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm shadow-indigo-200 transition hover:bg-indigo-700 disabled:opacity-60"
                  >
                    {submitting ? (
                      <>
                        <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                        Submitting...
                      </>
                    ) : (
                      "Submit Application"
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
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
