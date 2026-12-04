"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { RoleGuard } from "@/components/RoleGuard";
import {
  downloadAuthenticatedFile,
  fetchJobApplications,
  fetchJobPipeline,
  fetchJobs,
  getApplicantResumeUrl,
  proceedCandidateToPipeline,
} from "@/lib/api";
import type {
  ApplicationOut,
  JobPost,
  PipelineCandidateOut,
  PipelineRound,
} from "@/types/resume";

interface ParsedTimelineDetails {
  address: string;
  educationItems: string[];
  experienceItems: string[];
  noticePeriod: string;
  workAuth: string;
  expectedCompensation: string;
  verifiedSkills: string[];
  candidateStatement: string;
  currentRecentRole: string;
  isStructured: boolean;
}

function parseTimelineCoverNote(raw: string): ParsedTimelineDetails {
  const details: ParsedTimelineDetails = {
    address: "",
    educationItems: [],
    experienceItems: [],
    noticePeriod: "",
    workAuth: "",
    expectedCompensation: "",
    verifiedSkills: [],
    candidateStatement: "",
    currentRecentRole: "",
    isStructured: false,
  };
  if (!raw || !raw.trim()) return details;

  const lines = raw.split(/\r?\n/);
  let section: "none" | "education" | "experience" | "statement" = "none";

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (section === "statement") {
        details.candidateStatement += "\n";
      }
      continue;
    }

    if (line.startsWith("Address:")) {
      details.address = line.slice("Address:".length).trim();
      details.isStructured = true;
      section = "none";
    } else if (line === "Education:") {
      details.isStructured = true;
      section = "education";
    } else if (line === "Work Experience:") {
      details.isStructured = true;
      section = "experience";
    } else if (line.startsWith("Current / Recent Role:")) {
      details.currentRecentRole = line
        .slice("Current / Recent Role:".length)
        .trim();
      details.isStructured = true;
      section = "none";
    } else if (line.startsWith("Notice Period / Availability:")) {
      details.noticePeriod = line
        .slice("Notice Period / Availability:".length)
        .trim();
      details.isStructured = true;
      section = "none";
    } else if (line.startsWith("Work Authorization / Location Fit:")) {
      details.workAuth = line
        .slice("Work Authorization / Location Fit:".length)
        .trim();
      details.isStructured = true;
      section = "none";
    } else if (line.startsWith("Expected Compensation:")) {
      details.expectedCompensation = line
        .slice("Expected Compensation:".length)
        .trim();
      details.isStructured = true;
      section = "none";
    } else if (line.startsWith("Verified Core Skills:")) {
      const csv = line.slice("Verified Core Skills:".length).trim();
      details.verifiedSkills = csv
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      details.isStructured = true;
      section = "none";
    } else if (line.startsWith("Candidate Statement:")) {
      details.candidateStatement = line
        .slice("Candidate Statement:".length)
        .trim();
      details.isStructured = true;
      section = "statement";
    } else if (section === "education" && line.startsWith("- ")) {
      const item = line.slice(2).trim();
      if (item && item !== "Not specified") {
        details.educationItems.push(item);
      }
    } else if (section === "experience" && line.startsWith("- ")) {
      const item = line.slice(2).trim();
      if (item && item !== "Not specified") {
        details.experienceItems.push(item);
      }
    } else if (section === "statement") {
      details.candidateStatement = details.candidateStatement
        ? `${details.candidateStatement}\n${line}`
        : line;
    }
  }

  details.candidateStatement = details.candidateStatement.trim();
  return details;
}

function scoreBadgeStyle(score: number | null | undefined): string {
  if (score === null || score === undefined) {
    return "bg-slate-100 text-slate-600";
  }
  if (score >= 80) return "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200";
  if (score >= 65) return "bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200";
  if (score >= 45) return "bg-amber-50 text-amber-800 ring-1 ring-amber-200";
  return "bg-rose-50 text-rose-700 ring-1 ring-rose-200";
}

function CandidateDetailsContent() {
  const params = useParams<{ jobId: string; applicationId: string }>();
  const router = useRouter();
  const jobId = decodeURIComponent(params.jobId || "");
  const applicationId = decodeURIComponent(params.applicationId || "");

  const [job, setJob] = useState<JobPost | null>(null);
  const [application, setApplication] = useState<ApplicationOut | null>(null);
  const [pipelineRounds, setPipelineRounds] = useState<PipelineRound[]>([]);
  const [pipelineEntry, setPipelineEntry] =
    useState<PipelineCandidateOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [proceeding, setProceeding] = useState(false);

  useEffect(() => {
    if (!jobId || !applicationId) return;
    let active = true;

    Promise.all([
      fetchJobs(),
      fetchJobApplications(jobId),
      fetchJobPipeline(jobId).catch(() => null),
    ])
      .then(([allJobs, apps, pipeData]) => {
        if (!active) return;
        const foundJob = allJobs.find((j) => j.id === jobId) || null;
        const foundApp = apps.find((a) => a.id === applicationId) || null;
        if (!foundApp) {
          setError("Candidate application not found for this job.");
        }
        setJob(foundJob);
        setApplication(foundApp);
        if (pipeData && foundApp) {
          setPipelineRounds(pipeData.rounds);
          const appEmail = foundApp.email.trim().toLowerCase();
          const matched =
            pipeData.candidates.find((c) => c.source_id === foundApp.id) ||
            pipeData.candidates.find(
              (c) => c.email.trim().toLowerCase() === appEmail
            ) ||
            null;
          setPipelineEntry(matched);
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Failed to load candidate details."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [jobId, applicationId]);

  const parsedDetails = useMemo(
    () => parseTimelineCoverNote(application?.cover_note || ""),
    [application?.cover_note]
  );

  const currentRoundTitle = useMemo(() => {
    if (!pipelineEntry) return null;
    return (
      pipelineRounds.find((r) => r.id === pipelineEntry.current_round_id)
        ?.title || pipelineEntry.current_round_id
    );
  }, [pipelineEntry, pipelineRounds]);

  const handleDownloadResume = async () => {
    if (!application) return;
    setDownloading(true);
    try {
      await downloadAuthenticatedFile(
        getApplicantResumeUrl(application.id),
        application.resume_filename
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Download failed.");
    } finally {
      setDownloading(false);
    }
  };

  const handleProceed = async () => {
    if (!application) return;
    setProceeding(true);
    setError(null);
    try {
      await proceedCandidateToPipeline(jobId, {
        candidate_name: application.full_name,
        email: application.email,
        phone: application.phone,
        match_score: application.match_score ?? null,
        source: "application",
        source_id: application.id,
      });
      router.push(`/jobs/${encodeURIComponent(jobId)}/pipeline`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Failed to move candidate to pipeline."
      );
      setProceeding(false);
    }
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="flex min-h-[280px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
            Loading candidate profile...
          </div>
        </div>
      </main>
    );
  }

  if (error || !application) {
    return (
      <main className="mx-auto max-w-4xl space-y-4 px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
          <p className="font-bold">{error || "Candidate not found."}</p>
          <Link
            href={`/jobs/${encodeURIComponent(jobId)}/responses`}
            className="mt-4 inline-flex rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
          >
            ← Back to Candidate Responses
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      {/* Breadcrumb & Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="mb-1 flex flex-wrap items-center gap-2 text-xs font-medium text-slate-500">
            <Link href="/" className="hover:text-indigo-600">
              Home
            </Link>
            <span>/</span>
            <Link href="/jobs" className="hover:text-indigo-600">
              Job Post Templates
            </Link>
            <span>/</span>
            <Link
              href={`/jobs/${encodeURIComponent(jobId)}/responses`}
              className="hover:text-indigo-600"
            >
              Responses
            </Link>
            <span>/</span>
            <span className="font-semibold text-slate-800">
              Candidate Details
            </span>
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
            {application.full_name}
          </h1>
          <p className="text-xs text-slate-500">
            Applied for{" "}
            <span className="font-semibold text-slate-700">
              {job ? job.title : application.job_title}
            </span>{" "}
            on {new Date(application.created_at).toLocaleString()} · Ref:{" "}
            <span className="font-mono">{application.id}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {pipelineEntry ? (
            <Link
              href={`/jobs/${encodeURIComponent(jobId)}/pipeline`}
              className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm shadow-emerald-200 transition hover:bg-emerald-700"
            >
              View in Pipeline →
            </Link>
          ) : (
            <button
              type="button"
              disabled={proceeding}
              onClick={handleProceed}
              className="rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm shadow-emerald-200 transition hover:bg-emerald-700 disabled:opacity-60"
            >
              {proceeding ? "Moving to Pipeline..." : "Proceed to Pipeline →"}
            </button>
          )}
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownloadResume}
            className="rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm shadow-indigo-200 transition hover:bg-indigo-700 disabled:opacity-60"
          >
            {downloading
              ? "Downloading..."
              : `Download ${application.resume_filename}`}
          </button>
          <Link
            href={`/jobs/${encodeURIComponent(jobId)}/responses`}
            className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            ← Back to Responses
          </Link>
        </div>
      </div>

      {/* Overview Strip */}
      <section className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            AI Fit Score
          </span>
          <div className="mt-1.5 flex items-center gap-2">
            {typeof application.match_score === "number" ? (
              <>
                <span
                  className={`inline-flex rounded-full px-3 py-1 text-sm font-extrabold ${scoreBadgeStyle(
                    application.match_score
                  )}`}
                >
                  {application.match_score}/100
                </span>
                {application.verdict && (
                  <span className="text-xs font-semibold text-slate-600">
                    {application.verdict}
                  </span>
                )}
              </>
            ) : (
              <span className="text-sm font-semibold text-slate-400">
                Pending
              </span>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Experience
          </span>
          <span className="mt-1.5 block text-xl font-extrabold text-slate-900">
            {application.experience_years} yrs
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Notice Period
          </span>
          <span className="mt-1.5 block text-base font-extrabold text-slate-900">
            {parsedDetails.noticePeriod || "Not specified"}
          </span>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-400">
            Pipeline Stage
          </span>
          <span className="mt-1.5 block text-sm font-extrabold text-indigo-700">
            {pipelineEntry
              ? pipelineEntry.status === "hired"
                ? "Selected / Hired ✓"
                : pipelineEntry.status === "rejected"
                ? "Rejected"
                : currentRoundTitle || "In Pipeline"
              : "Not yet in pipeline"}
          </span>
        </div>
      </section>

      {/* Main Details Grid */}
      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left Column: Candidate Timeline Info */}
        <div className="space-y-6 lg:col-span-7">
          {/* Contact & Address */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <h2 className="border-b border-slate-100 pb-3 text-base font-extrabold text-slate-900">
              Contact & Address Details
            </h2>
            <dl className="mt-4 grid gap-4 text-xs sm:grid-cols-2">
              <div>
                <dt className="font-semibold uppercase text-slate-400">
                  Full Name
                </dt>
                <dd className="mt-1 text-sm font-bold text-slate-900">
                  {application.full_name}
                </dd>
              </div>
              <div>
                <dt className="font-semibold uppercase text-slate-400">
                  Email Address
                </dt>
                <dd className="mt-1 text-sm font-medium text-slate-800">
                  <a
                    href={`mailto:${application.email}`}
                    className="text-indigo-600 hover:underline"
                  >
                    {application.email}
                  </a>
                </dd>
              </div>
              <div>
                <dt className="font-semibold uppercase text-slate-400">
                  Phone Number
                </dt>
                <dd className="mt-1 text-sm font-medium text-slate-800">
                  {application.phone}
                </dd>
              </div>
              <div>
                <dt className="font-semibold uppercase text-slate-400">
                  Portfolio / LinkedIn
                </dt>
                <dd className="mt-1 text-sm font-medium">
                  {application.portfolio_url ? (
                    <a
                      href={application.portfolio_url}
                      target="_blank"
                      rel="noreferrer"
                      className="break-all font-semibold text-indigo-600 hover:underline"
                    >
                      {application.portfolio_url} ↗
                    </a>
                  ) : (
                    <span className="text-slate-400">Not provided</span>
                  )}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="font-semibold uppercase text-slate-400">
                  Address & Location
                </dt>
                <dd className="mt-1 text-sm font-medium text-slate-800">
                  {parsedDetails.address || application.location || "Not provided"}
                </dd>
              </div>
            </dl>
          </section>

          {/* Education & Work Experience */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <h2 className="border-b border-slate-100 pb-3 text-base font-extrabold text-slate-900">
              Education & Work Experience
            </h2>

            <div className="mt-4 space-y-5">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                  Education
                </h3>
                {parsedDetails.educationItems.length > 0 ? (
                  <ul className="mt-2 space-y-2">
                    {parsedDetails.educationItems.map((item, idx) => (
                      <li
                        key={idx}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm font-semibold text-slate-800"
                      >
                        {item}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1.5 text-xs text-slate-400">
                    No separate education entries recorded (see resume below).
                  </p>
                )}
              </div>

              <div className="border-t border-slate-100 pt-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                    Work Experience
                  </h3>
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700">
                    {application.experience_years} yrs total
                  </span>
                </div>
                {parsedDetails.experienceItems.length > 0 ? (
                  <ul className="mt-2 space-y-2">
                    {parsedDetails.experienceItems.map((item, idx) => (
                      <li
                        key={idx}
                        className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-800"
                      >
                        {item}
                      </li>
                    ))}
                  </ul>
                ) : parsedDetails.currentRecentRole ? (
                  <p className="mt-2 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3 text-sm font-medium text-slate-800">
                    {parsedDetails.currentRecentRole}
                  </p>
                ) : (
                  <p className="mt-1.5 text-xs text-slate-400">
                    No separate experience timeline recorded (see resume below).
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* Application Questions */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <h2 className="border-b border-slate-100 pb-3 text-base font-extrabold text-slate-900">
              Application Questions & Statement
            </h2>

            {parsedDetails.isStructured ? (
              <div className="mt-4 space-y-4 text-xs">
                <dl className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <dt className="font-semibold uppercase text-slate-400">
                      Notice Period / Availability
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900">
                      {parsedDetails.noticePeriod || "Not specified"}
                    </dd>
                  </div>
                  <div>
                    <dt className="font-semibold uppercase text-slate-400">
                      Expected Compensation
                    </dt>
                    <dd className="mt-1 text-sm font-semibold text-slate-900">
                      {parsedDetails.expectedCompensation || "Not provided"}
                    </dd>
                  </div>
                  <div className="sm:col-span-2">
                    <dt className="font-semibold uppercase text-slate-400">
                      Work Authorization & Location Preference
                    </dt>
                    <dd className="mt-1 text-sm font-medium text-slate-800">
                      {parsedDetails.workAuth || "Not specified"}
                    </dd>
                  </div>
                </dl>

                {parsedDetails.verifiedSkills.length > 0 && (
                  <div>
                    <p className="font-semibold uppercase text-slate-400">
                      Self-Reported Hands-On Skills
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {parsedDetails.verifiedSkills.map((s) => (
                        <span
                          key={s}
                          className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200"
                        >
                          ✓ {s}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {parsedDetails.candidateStatement && (
                  <div>
                    <p className="font-semibold uppercase text-slate-400">
                      Candidate Statement
                    </p>
                    <p className="mt-1.5 whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm leading-relaxed text-slate-800">
                      {parsedDetails.candidateStatement}
                    </p>
                  </div>
                )}
              </div>
            ) : application.cover_note ? (
              <p className="mt-4 whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm leading-relaxed text-slate-800">
                {application.cover_note}
              </p>
            ) : (
              <p className="mt-4 text-xs text-slate-400">
                No additional cover note provided.
              </p>
            )}
          </section>
        </div>

        {/* Right Column: AI Evaluation & Extracted Resume */}
        <div className="space-y-6 lg:col-span-5">
          {pipelineEntry && (
            <section className="rounded-2xl border border-indigo-200 bg-indigo-50/40 p-6 shadow-2xs">
              <div className="flex items-center justify-between gap-2 border-b border-indigo-100 pb-3">
                <h2 className="text-base font-extrabold text-indigo-950">
                  Hiring Pipeline Status
                </h2>
                <Link
                  href={`/jobs/${encodeURIComponent(jobId)}/pipeline`}
                  className="text-xs font-bold text-indigo-700 hover:underline"
                >
                  Open Board →
                </Link>
              </div>
              <dl className="mt-3 space-y-2 text-xs">
                <div>
                  <dt className="text-indigo-600/80">Current Round</dt>
                  <dd className="text-sm font-extrabold text-indigo-950">
                    {pipelineEntry.status === "hired"
                      ? "Selected / Hired ✓"
                      : pipelineEntry.status === "rejected"
                      ? "Rejected"
                      : currentRoundTitle}
                  </dd>
                </div>
                {pipelineEntry.scheduled_at && (
                  <div>
                    <dt className="text-indigo-600/80">Scheduled Interview</dt>
                    <dd className="font-semibold text-slate-800">
                      {pipelineEntry.scheduled_at}
                    </dd>
                  </div>
                )}
                {pipelineEntry.interviewer && (
                  <div>
                    <dt className="text-indigo-600/80">Interviewer</dt>
                    <dd className="font-semibold text-slate-800">
                      {pipelineEntry.interviewer}
                    </dd>
                  </div>
                )}
                {pipelineEntry.notes && (
                  <div>
                    <dt className="text-indigo-600/80">Recruiter Notes</dt>
                    <dd className="italic text-slate-700">
                      &ldquo;{pipelineEntry.notes}&rdquo;
                    </dd>
                  </div>
                )}
              </dl>
            </section>
          )}

          {application.scoring_data && (
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
              <h2 className="border-b border-slate-100 pb-3 text-base font-extrabold text-slate-900">
                Resume Match Analysis
              </h2>

              <div className="mt-4 space-y-4 text-xs">
                {application.scoring_data.recommendation && (
                  <p className="rounded-xl bg-slate-50 p-3.5 text-xs leading-relaxed text-slate-700">
                    {application.scoring_data.recommendation}
                  </p>
                )}

                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-center">
                    <span className="block text-[10px] font-semibold uppercase text-slate-400">
                      Skills
                    </span>
                    <span className="mt-0.5 block text-sm font-extrabold text-slate-900">
                      {application.scoring_data.skills_score}
                    </span>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-center">
                    <span className="block text-[10px] font-semibold uppercase text-slate-400">
                      Experience
                    </span>
                    <span className="mt-0.5 block text-sm font-extrabold text-slate-900">
                      {application.scoring_data.experience_score}
                    </span>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-center">
                    <span className="block text-[10px] font-semibold uppercase text-slate-400">
                      Role Fit
                    </span>
                    <span className="mt-0.5 block text-sm font-extrabold text-slate-900">
                      {application.scoring_data.role_fit_score}
                    </span>
                  </div>
                </div>

                <div>
                  <p className="mb-2 font-bold text-emerald-800">
                    Matched Required Skills (
                    {application.scoring_data.matched_required_skills.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {application.scoring_data.matched_required_skills.map((s) => (
                      <span
                        key={s}
                        className="rounded-md bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700 ring-1 ring-emerald-200"
                      >
                        ✓ {s}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-2 font-bold text-rose-800">
                    Missing Required Skills (
                    {application.scoring_data.missing_required_skills.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {application.scoring_data.missing_required_skills.length ? (
                      application.scoring_data.missing_required_skills.map(
                        (s) => (
                          <span
                            key={s}
                            className="rounded-md bg-rose-50 px-2.5 py-1 font-semibold text-rose-700 ring-1 ring-rose-200"
                          >
                            ✕ {s}
                          </span>
                        )
                      )
                    ) : (
                      <span className="font-semibold text-emerald-700">
                        All required skills matched!
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </section>
          )}

          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <h2 className="text-base font-extrabold text-slate-900">
                Attached Resume
              </h2>
              <button
                type="button"
                disabled={downloading}
                onClick={handleDownloadResume}
                className="text-xs font-bold text-indigo-600 hover:underline disabled:opacity-60"
              >
                {downloading ? "Downloading..." : "Download File ↗"}
              </button>
            </div>
            <p className="mt-2 text-xs font-medium text-slate-500">
              File: {application.resume_filename}
            </p>
            {application.extracted_text ? (
              <pre className="mt-3 max-h-96 overflow-auto whitespace-pre-wrap rounded-xl bg-slate-900 p-4 font-mono text-[11px] leading-relaxed text-slate-100">
                {application.extracted_text}
              </pre>
            ) : (
              <p className="mt-3 rounded-xl bg-slate-50 p-4 text-xs text-slate-500">
                Click &ldquo;Download File&rdquo; above to view the uploaded resume document.
              </p>
            )}
          </section>
        </div>
      </div>
    </main>
  );
}

export default function CandidateDetailsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-12 text-center text-sm text-slate-500">
          Loading candidate profile...
        </div>
      }
    >
      <RoleGuard allowedRole="recruiter">
        <CandidateDetailsContent />
      </RoleGuard>
    </Suspense>
  );
}
