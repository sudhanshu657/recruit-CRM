"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { RoleGuard } from "@/components/RoleGuard";
import { useAuth } from "@/context/AuthContext";
import { applyToJob, fetchJobs } from "@/lib/api";
import type { ApplicationOut, JobPost } from "@/types/resume";

type TimelineStepId =
  | "resume"
  | "contact"
  | "address"
  | "education_experience"
  | "questions"
  | "review";

interface TimelineStep {
  id: TimelineStepId;
  label: string;
  subtitle: string;
}

interface EducationEntry {
  id: string;
  institution: string;
  degree: string;
  fieldOfStudy: string;
  graduationYear: string;
}

interface ExperienceEntry {
  id: string;
  jobTitle: string;
  company: string;
  fromDate: string;
  toDate: string;
  currentlyWorking: boolean;
  highlights: string;
}

function formatExperienceDuration(exp: ExperienceEntry): string {
  const from = exp.fromDate.trim();
  const to = exp.currentlyWorking ? "Present" : exp.toDate.trim();
  if (from && to) return `${from} – ${to}`;
  if (from) return exp.currentlyWorking ? `${from} – Present` : `From ${from}`;
  if (exp.currentlyWorking) return "Currently working";
  if (to) return `Until ${to}`;
  return "";
}

const TIMELINE_STEPS: TimelineStep[] = [
  { id: "resume", label: "Resume", subtitle: "Upload your resume" },
  {
    id: "contact",
    label: "Contact Information",
    subtitle: "Email, phone & links",
  },
  {
    id: "address",
    label: "Address",
    subtitle: "Street, city, state & postal code",
  },
  {
    id: "education_experience",
    label: "Education & Experience",
    subtitle: "Academic & work history",
  },
  {
    id: "questions",
    label: "Application Questions",
    subtitle: "Role fit & availability",
  },
  { id: "review", label: "Review & Submit", subtitle: "Confirm your details" },
];

const NOTICE_PERIOD_OPTIONS = [
  "Immediate",
  "15 Days",
  "30 Days",
  "60 Days",
  "90+ Days",
];

const WORK_AUTH_OPTIONS = [
  "Authorized to work & ready for this location/mode",
  "Open to relocate if required",
  "Remote preferred",
  "Requires work visa / sponsorship",
];

function ApplyPageContent() {
  const params = useParams<{ jobId: string }>();
  const jobId = decodeURIComponent(params.jobId || "");
  const { user } = useAuth();

  const [job, setJob] = useState<JobPost | null>(null);
  const [loadingJob, setLoadingJob] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeStepIndex, setActiveStepIndex] = useState(0);
  const [stepError, setStepError] = useState<string | null>(null);

  // Step 1: Resume Upload
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewText, setPreviewText] = useState<string | null>(null);

  // Step 2: Contact Information (fall back to signed-in user without effect setState)
  const [fullNameInput, setFullNameInput] = useState<string | null>(null);
  const [emailInput, setEmailInput] = useState<string | null>(null);
  const [phoneInput, setPhoneInput] = useState<string | null>(null);
  const fullName = fullNameInput ?? user?.full_name ?? "";
  const email = emailInput ?? user?.email ?? "";
  const phone = phoneInput ?? user?.phone ?? "";
  const [portfolioUrl, setPortfolioUrl] = useState("");

  // Step 3: Address
  const [streetAddress, setStreetAddress] = useState("");
  const [city, setCity] = useState("");
  const [stateRegion, setStateRegion] = useState("");
  const [country, setCountry] = useState("");
  const [postalCode, setPostalCode] = useState("");

  // Step 4: Education & Experience
  const [educationList, setEducationList] = useState<EducationEntry[]>([
    {
      id: "edu-1",
      institution: "",
      degree: "",
      fieldOfStudy: "",
      graduationYear: "",
    },
  ]);
  const [experienceYears, setExperienceYears] = useState("1");
  const [isFresher, setIsFresher] = useState(false);
  const [experienceList, setExperienceList] = useState<ExperienceEntry[]>([
    {
      id: "exp-1",
      jobTitle: "",
      company: "",
      fromDate: "",
      toDate: "",
      currentlyWorking: false,
      highlights: "",
    },
  ]);

  // Step 5: Application Questions
  const [noticePeriod, setNoticePeriod] = useState("Immediate");
  const [workAuth, setWorkAuth] = useState(WORK_AUTH_OPTIONS[0]);
  const [expectedCompensation, setExpectedCompensation] = useState("");
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [coverNote, setCoverNote] = useState("");

  // Submission state
  const [submitting, setSubmitting] = useState(false);
  const [submittedApp, setSubmittedApp] = useState<ApplicationOut | null>(null);

  useEffect(() => {
    let active = true;
    fetchJobs()
      .then((list) => {
        if (!active) return;
        const found = list.find((j) => j.id === jobId) || null;
        if (!found) {
          setLoadError("The selected job position could not be found.");
        }
        setJob(found);
      })
      .catch((err) => {
        if (active) {
          setLoadError(
            err instanceof Error
              ? err.message
              : "Unable to load job details right now."
          );
        }
      })
      .finally(() => {
        if (active) setLoadingJob(false);
      });
    return () => {
      active = false;
    };
  }, [jobId]);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  const handleResumeSelect = (chosen: File | null) => {
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
    }
    setResumeFile(chosen);
    setStepError(null);

    if (!chosen) {
      setPreviewUrl(null);
      setPreviewText(null);
      setPreviewOpen(false);
      return;
    }

    const lower = chosen.name.toLowerCase();
    if (lower.endsWith(".txt") || lower.endsWith(".md")) {
      setPreviewUrl(null);
      chosen.text().then((txt) => {
        setPreviewText(txt.slice(0, 8000));
      });
    } else {
      setPreviewText(null);
      setPreviewUrl(URL.createObjectURL(chosen));
    }
  };

  const activeStep = TIMELINE_STEPS[activeStepIndex];

  const isResumeImageOrPdf = useMemo(() => {
    if (!resumeFile) return false;
    const low = resumeFile.name.toLowerCase();
    return (
      low.endsWith(".pdf") ||
      low.endsWith(".png") ||
      low.endsWith(".jpg") ||
      low.endsWith(".jpeg") ||
      low.endsWith(".webp")
    );
  }, [resumeFile]);

  const toggleSkill = (skill: string) => {
    setSelectedSkills((prev) =>
      prev.includes(skill) ? prev.filter((s) => s !== skill) : [...prev, skill]
    );
  };

  const addEducationRow = () => {
    setEducationList((prev) => [
      ...prev,
      {
        id: `edu-${Date.now().toString(36)}`,
        institution: "",
        degree: "",
        fieldOfStudy: "",
        graduationYear: "",
      },
    ]);
  };

  const updateEducationRow = (
    id: string,
    field: keyof Omit<EducationEntry, "id">,
    value: string
  ) => {
    setEducationList((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const removeEducationRow = (id: string) => {
    setEducationList((prev) =>
      prev.length > 1 ? prev.filter((item) => item.id !== id) : prev
    );
  };

  const addExperienceRow = () => {
    setExperienceList((prev) => [
      ...prev,
      {
        id: `exp-${Date.now().toString(36)}`,
        jobTitle: "",
        company: "",
        fromDate: "",
        toDate: "",
        currentlyWorking: false,
        highlights: "",
      },
    ]);
  };

  const updateExperienceRow = <K extends keyof Omit<ExperienceEntry, "id">>(
    id: string,
    field: K,
    value: ExperienceEntry[K]
  ) => {
    setExperienceList((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        if (field === "currentlyWorking" && value === true) {
          return { ...item, currentlyWorking: true, toDate: "" };
        }
        return { ...item, [field]: value };
      })
    );
  };

  const removeExperienceRow = (id: string) => {
    setExperienceList((prev) =>
      prev.length > 1 ? prev.filter((item) => item.id !== id) : prev
    );
  };

  const validateStep = (index: number): string | null => {
    if (index === 0) {
      if (!resumeFile) {
        return "Please upload your resume before continuing.";
      }
    } else if (index === 1) {
      if (!fullName.trim()) return "Please enter your full name.";
      if (!email.trim() || !email.includes("@"))
        return "Please enter a valid email address.";
      if (!phone.trim()) return "Please enter your phone number.";
    } else if (index === 2) {
      if (!streetAddress.trim()) return "Please enter your street address.";
      if (!city.trim()) return "Please enter your city.";
      if (!stateRegion.trim()) return "Please enter your state or province.";
      if (!country.trim()) return "Please enter your country.";
      if (!postalCode.trim()) return "Please enter your postal / ZIP code.";
    } else if (index === 3) {
      const hasPrimaryEdu =
        educationList.length > 0 &&
        educationList[0].institution.trim() !== "" &&
        educationList[0].degree.trim() !== "";
      if (!hasPrimaryEdu) {
        return "Please enter your institution and degree in Education.";
      }
      if (!isFresher) {
        if (experienceYears.trim() === "" || Number(experienceYears) < 0) {
          return "Please enter your total years of experience.";
        }
      }
    } else if (index === 4) {
      if (!noticePeriod.trim()) {
        return "Please select your notice period / availability.";
      }
      if (!workAuth.trim()) {
        return "Please select your work authorization preference.";
      }
    }
    return null;
  };

  const handleNextStep = () => {
    const err = validateStep(activeStepIndex);
    if (err) {
      setStepError(err);
      return;
    }
    setStepError(null);
    setActiveStepIndex((prev) => Math.min(prev + 1, TIMELINE_STEPS.length - 1));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleBackStep = () => {
    setStepError(null);
    setActiveStepIndex((prev) => Math.max(prev - 1, 0));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const jumpToStep = (targetIdx: number) => {
    if (targetIdx === activeStepIndex) return;
    // Allow jumping backward anytime; moving forward validates current steps up to target
    if (targetIdx > activeStepIndex) {
      for (let i = activeStepIndex; i < targetIdx; i += 1) {
        const err = validateStep(i);
        if (err) {
          setActiveStepIndex(i);
          setStepError(err);
          return;
        }
      }
    }
    setStepError(null);
    setActiveStepIndex(targetIdx);
  };

  const formattedAddress = [
    streetAddress.trim(),
    city.trim(),
    stateRegion.trim(),
    postalCode.trim(),
    country.trim(),
  ]
    .filter(Boolean)
    .join(", ");

  const buildStructuredCoverNote = (): string => {
    const eduLines = educationList
      .filter((e) => e.institution.trim() || e.degree.trim())
      .map(
        (e) =>
          `- ${e.degree.trim() || "Degree"}${
            e.fieldOfStudy.trim() ? ` in ${e.fieldOfStudy.trim()}` : ""
          } — ${e.institution.trim()}${
            e.graduationYear.trim() ? ` (${e.graduationYear.trim()})` : ""
          }`
      );

    const expLines = isFresher
      ? ["- Entry-level / Fresher"]
      : experienceList
          .filter((ex) => ex.jobTitle.trim() || ex.company.trim())
          .map((ex) => {
            const period = formatExperienceDuration(ex);
            return `- ${ex.jobTitle.trim() || "Role"} at ${
              ex.company.trim() || "Company"
            }${period ? ` (${period})` : ""}${
              ex.highlights.trim() ? `: ${ex.highlights.trim()}` : ""
            }`;
          });

    const lines: string[] = [
      `Address: ${formattedAddress}`,
      "",
      "Education:",
      ...(eduLines.length > 0 ? eduLines : ["- Not specified"]),
      "",
      "Work Experience:",
      ...(expLines.length > 0 ? expLines : ["- Not specified"]),
      "",
      `Notice Period / Availability: ${noticePeriod}`,
      `Work Authorization / Location Fit: ${workAuth}`,
    ];
    if (expectedCompensation.trim()) {
      lines.push(`Expected Compensation: ${expectedCompensation.trim()}`);
    }
    if (selectedSkills.length > 0) {
      lines.push(`Verified Core Skills: ${selectedSkills.join(", ")}`);
    }
    if (coverNote.trim()) {
      lines.push("", `Candidate Statement: ${coverNote.trim()}`);
    }
    return lines.join("\n");
  };

  const handleSubmit = async () => {
    if (!job || !resumeFile) return;

    for (let i = 0; i < TIMELINE_STEPS.length - 1; i += 1) {
      const err = validateStep(i);
      if (err) {
        setActiveStepIndex(i);
        setStepError(err);
        return;
      }
    }

    setStepError(null);
    setSubmitting(true);
    try {
      const res = await applyToJob({
        jobId: job.id,
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        location: [city.trim(), stateRegion.trim(), country.trim()]
          .filter(Boolean)
          .join(", "),
        experienceYears: isFresher ? 0 : Number(experienceYears) || 0,
        portfolioUrl: portfolioUrl.trim(),
        coverNote: buildStructuredCoverNote(),
        resumeFile,
      });
      setSubmittedApp(res.application);
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      setStepError(
        err instanceof Error
          ? err.message
          : "Failed to submit application. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingJob) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
        <div className="flex min-h-[320px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
          <div className="flex items-center gap-3 text-sm font-medium text-slate-600">
            <span className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
            Loading job application...
          </div>
        </div>
      </main>
    );
  }

  if (loadError || !job) {
    return (
      <main className="mx-auto max-w-4xl space-y-4 px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800">
          <p className="font-bold">{loadError || "Job not found."}</p>
          <Link
            href="/candidate-portal"
            className="mt-4 inline-flex rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
          >
            ← Back to Open Positions
          </Link>
        </div>
      </main>
    );
  }

  if (submittedApp) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <section className="rounded-3xl border border-emerald-200 bg-white p-8 text-center shadow-sm sm:p-12">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-3xl font-bold text-emerald-700">
            ✓
          </div>
          <h1 className="mt-5 text-2xl font-extrabold text-slate-900">
            Application Submitted!
          </h1>
          <p className="mx-auto mt-2 max-w-lg text-sm leading-relaxed text-slate-600">
            Thank you,{" "}
            <span className="font-semibold text-slate-900">
              {submittedApp.full_name}
            </span>
            . Your resume (
            <span className="font-medium text-slate-800">
              {submittedApp.resume_filename}
            </span>
            ) and application answers have been sent to the hiring team for{" "}
            <span className="font-semibold text-slate-900">
              {submittedApp.job_title}
            </span>
            .
          </p>
          <div className="mx-auto mt-6 max-w-sm rounded-2xl border border-slate-200 bg-slate-50 px-5 py-3 text-xs text-slate-600">
            Reference ID:{" "}
            <span className="font-mono font-bold text-slate-900">
              {submittedApp.id}
            </span>
          </div>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              href="/candidate-portal/applications"
              className="rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm shadow-emerald-200 transition hover:bg-emerald-700"
            >
              Track Application Status →
            </Link>
            <Link
              href="/candidate-portal"
              className="rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm shadow-indigo-200 transition hover:bg-indigo-700"
            >
              Browse More Open Roles
            </Link>
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/candidate-portal"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 transition hover:text-indigo-600"
        >
          ← Back to Open Positions
        </Link>
        <span className="text-xs font-medium text-slate-400">
          Step {activeStepIndex + 1} of {TIMELINE_STEPS.length}
        </span>
      </div>

      {/* Mobile horizontal stepper */}
      <div className="mb-6 flex items-center gap-2 overflow-x-auto pb-2 lg:hidden">
        {TIMELINE_STEPS.map((step, idx) => {
          const isCurrent = idx === activeStepIndex;
          const isDone = idx < activeStepIndex;
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => jumpToStep(idx)}
              className={`flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition ${
                isCurrent
                  ? "border-indigo-600 bg-indigo-50 text-indigo-700"
                  : isDone
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-slate-200 bg-white text-slate-500"
              }`}
            >
              <span className="flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold">
                {isDone ? "✓" : idx + 1}
              </span>
              {step.label}
            </button>
          );
        })}
      </div>

      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left Vertical Timeline Sidebar */}
        <aside className="hidden lg:col-span-4 lg:block">
          <div className="sticky top-24 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
            <p className="mb-5 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Application Progress
            </p>
            <ol className="relative space-y-7">
              {TIMELINE_STEPS.map((step, idx) => {
                const isCurrent = idx === activeStepIndex;
                const isDone = idx < activeStepIndex;
                const isLast = idx === TIMELINE_STEPS.length - 1;

                return (
                  <li key={step.id} className="relative flex items-start gap-4">
                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className={`absolute left-3 top-7 h-[calc(100%+0.75rem)] w-px border-l-2 border-dashed ${
                          isDone ? "border-emerald-400" : "border-indigo-200"
                        }`}
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => jumpToStep(idx)}
                      className="group flex w-full items-start gap-3.5 text-left"
                    >
                      <span
                        className={`relative z-10 mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition ${
                          isCurrent
                            ? "border-indigo-600 bg-indigo-50 ring-4 ring-indigo-100"
                            : isDone
                            ? "border-emerald-500 bg-emerald-500 text-white"
                            : "border-slate-300 bg-white group-hover:border-indigo-400"
                        }`}
                      >
                        {isDone ? (
                          <svg
                            className="h-3.5 w-3.5"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={3}
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M5 13l4 4L19 7"
                            />
                          </svg>
                        ) : isCurrent ? (
                          <span className="h-2.5 w-2.5 rounded-full bg-indigo-600" />
                        ) : (
                          <span className="h-2 w-2 rounded-full bg-slate-200 group-hover:bg-indigo-300" />
                        )}
                      </span>
                      <div>
                        <p
                          className={`text-sm font-bold leading-snug transition ${
                            isCurrent
                              ? "text-indigo-700"
                              : isDone
                              ? "text-slate-900"
                              : "text-slate-500 group-hover:text-slate-800"
                          }`}
                        >
                          {step.label}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-400">
                          {step.subtitle}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        </aside>

        {/* Right Application Content */}
        <section className="space-y-6 lg:col-span-8">
          <div className="space-y-3">
            <p className="text-xs text-slate-500">
              Required fields are marked with{" "}
              <span className="font-bold text-rose-500">*</span>
            </p>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">
              Application for
            </h1>
            <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-white shadow-sm shadow-indigo-200">
                <svg
                  className="h-6 w-6"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M21 13.255A23.931 23.931 0 0112 15c-3.183 0-6.22-.62-9-1.745M16 6V4a2 2 0 00-2-2h-4a2 2 0 00-2 2v2m4 6h.01M5 20h14a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z"
                  />
                </svg>
              </div>
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-extrabold text-slate-900 sm:text-lg">
                  {job.title}
                </h2>
                <p className="text-xs text-slate-500">
                  {job.department} · {job.location} · {job.employment_type} · Min{" "}
                  {job.min_experience_years}+ yrs exp
                </p>
              </div>
            </div>
          </div>

          {/* Step Card */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs sm:p-8">
            <div className="border-b border-slate-200 pb-4">
              <h2 className="text-lg font-extrabold text-slate-900">
                {activeStep.label}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                {activeStep.subtitle}
              </p>
            </div>

            {stepError && (
              <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-700">
                {stepError}
              </div>
            )}

            {/* STEP 1: RESUME */}
            {activeStep.id === "resume" && (
              <div className="mt-6 space-y-4">
                <label className="block text-sm font-semibold text-slate-800">
                  Upload your resume <span className="text-rose-500">*</span>
                </label>

                {resumeFile ? (
                  <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-5 py-5">
                    <div className="flex min-w-0 items-center gap-3.5">
                      <div className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-slate-600 shadow-2xs ring-1 ring-slate-200">
                        <svg
                          className="h-6 w-6"
                          fill="none"
                          viewBox="0 0 24 24"
                          stroke="currentColor"
                          strokeWidth={1.8}
                        >
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                          />
                        </svg>
                        <span className="absolute -bottom-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-[10px] font-bold text-white ring-2 ring-white">
                          ✓
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {resumeFile.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          {(resumeFile.size / 1024).toFixed(1)} KB · Ready to submit
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs font-bold text-indigo-700 transition hover:bg-indigo-50">
                        <input
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.txt,.md"
                          className="hidden"
                          onChange={(e) => {
                            const chosen = e.target.files?.[0] || null;
                            if (chosen) handleResumeSelect(chosen);
                          }}
                        />
                        ↻ Replace
                      </label>
                      <button
                        type="button"
                        onClick={() => handleResumeSelect(null)}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-600 transition hover:bg-rose-100"
                        title="Remove resume"
                        aria-label="Remove resume"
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
                      <button
                        type="button"
                        onClick={() => setPreviewOpen(true)}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-100"
                        title="Preview resume"
                        aria-label="Preview resume"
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
                            d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
                          />
                          <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
                          />
                        </svg>
                      </button>
                    </div>
                  </div>
                ) : (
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
                      if (dropped) handleResumeSelect(dropped);
                    }}
                    className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-12 text-center transition ${
                      dragOver
                        ? "border-indigo-500 bg-indigo-50/70"
                        : "border-slate-300 bg-slate-50/70 hover:border-indigo-400 hover:bg-indigo-50/30"
                    }`}
                  >
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.txt,.md"
                      className="hidden"
                      onChange={(e) => {
                        const chosen = e.target.files?.[0] || null;
                        handleResumeSelect(chosen);
                      }}
                    />
                    <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-600">
                      <svg
                        className="h-6 w-6"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"
                        />
                      </svg>
                    </div>
                    <p className="text-sm font-bold text-slate-800">
                      Drop your resume here or click to browse
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Supports PDF, Word (.docx), PNG, JPG, or TXT
                    </p>
                  </label>
                )}
              </div>
            )}

            {/* STEP 2: CONTACT INFORMATION */}
            {activeStep.id === "contact" && (
              <div className="mt-6 grid gap-5 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Full Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullNameInput(e.target.value)}
                    placeholder="e.g., Priya Sharma"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Email Address <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmailInput(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Phone Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
                <div className="sm:col-span-2">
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
            )}

            {/* STEP 3: ADDRESS */}
            {activeStep.id === "address" && (
              <div className="mt-6 grid gap-5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Street Address <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={streetAddress}
                    onChange={(e) => setStreetAddress(e.target.value)}
                    placeholder="House / Flat no., Street name, Area"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    City <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g., Bengaluru"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    State / Province <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={stateRegion}
                    onChange={(e) => setStateRegion(e.target.value)}
                    placeholder="e.g., Karnataka"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Country <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    placeholder="e.g., India"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Postal / ZIP Code <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="e.g., 560001"
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
              </div>
            )}

            {/* STEP 4: EDUCATION & EXPERIENCE */}
            {activeStep.id === "education_experience" && (
              <div className="mt-6 space-y-8">
                {/* Education Section */}
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">
                        Education <span className="text-rose-500">*</span>
                      </h3>
                      <p className="text-xs text-slate-500">
                        Add your college, university, or highest qualification.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={addEducationRow}
                      className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-600 hover:text-white"
                    >
                      + Add Education
                    </button>
                  </div>

                  <div className="space-y-4">
                    {educationList.map((edu, idx) => (
                      <div
                        key={edu.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                      >
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                            Education {idx + 1}
                          </span>
                          {educationList.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeEducationRow(edu.id)}
                              className="text-xs font-semibold text-rose-600 hover:underline"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-600">
                              School or University{" "}
                              {idx === 0 && (
                                <span className="text-rose-500">*</span>
                              )}
                            </label>
                            <input
                              type="text"
                              value={edu.institution}
                              onChange={(e) =>
                                updateEducationRow(
                                  edu.id,
                                  "institution",
                                  e.target.value
                                )
                              }
                              placeholder="e.g., IIT Delhi / MMMUT"
                              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-600">
                              Degree{" "}
                              {idx === 0 && (
                                <span className="text-rose-500">*</span>
                              )}
                            </label>
                            <input
                              type="text"
                              value={edu.degree}
                              onChange={(e) =>
                                updateEducationRow(
                                  edu.id,
                                  "degree",
                                  e.target.value
                                )
                              }
                              placeholder="e.g., B.Tech / B.Sc / MCA"
                              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-600">
                              Field of Study
                            </label>
                            <input
                              type="text"
                              value={edu.fieldOfStudy}
                              onChange={(e) =>
                                updateEducationRow(
                                  edu.id,
                                  "fieldOfStudy",
                                  e.target.value
                                )
                              }
                              placeholder="e.g., Computer Science & Engineering"
                              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
                            />
                          </div>
                          <div>
                            <label className="mb-1 block text-xs font-semibold text-slate-600">
                              Graduation Year
                            </label>
                            <input
                              type="text"
                              value={edu.graduationYear}
                              onChange={(e) =>
                                updateEducationRow(
                                  edu.id,
                                  "graduationYear",
                                  e.target.value
                                )
                              }
                              placeholder="e.g., 2026"
                              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Work Experience Section */}
                <div className="space-y-4 border-t border-slate-200 pt-6">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">
                        Work Experience
                      </h3>
                      <p className="text-xs text-slate-500">
                        Include internships, full-time roles, or relevant projects.
                      </p>
                    </div>
                    {!isFresher && (
                      <button
                        type="button"
                        onClick={addExperienceRow}
                        className="rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-600 hover:text-white"
                      >
                        + Add Experience
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <label className="flex cursor-pointer items-center gap-2.5 text-xs font-semibold text-slate-700">
                      <input
                        type="checkbox"
                        checked={isFresher}
                        onChange={(e) => setIsFresher(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                      />
                      I am a fresher / recent graduate with no prior full-time experience
                    </label>
                    {!isFresher && (
                      <div className="flex items-center gap-2">
                        <label className="text-xs font-semibold text-slate-600">
                          Total Years <span className="text-rose-500">*</span>
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={50}
                          step={0.5}
                          value={experienceYears}
                          onChange={(e) => setExperienceYears(e.target.value)}
                          className="w-24 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 outline-none focus:border-indigo-500"
                        />
                      </div>
                    )}
                  </div>

                  {!isFresher && (
                    <div className="space-y-4">
                      {experienceList.map((exp, idx) => (
                        <div
                          key={exp.id}
                          className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                        >
                          <div className="mb-3 flex items-center justify-between gap-2">
                            <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                              Experience {idx + 1}
                            </span>
                            {experienceList.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeExperienceRow(exp.id)}
                                className="text-xs font-semibold text-rose-600 hover:underline"
                              >
                                Remove
                              </button>
                            )}
                          </div>
                          <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                              <label className="mb-1 block text-xs font-semibold text-slate-600">
                                Job Title
                              </label>
                              <input
                                type="text"
                                value={exp.jobTitle}
                                onChange={(e) =>
                                  updateExperienceRow(
                                    exp.id,
                                    "jobTitle",
                                    e.target.value
                                  )
                                }
                                placeholder="e.g., Software Developer Intern"
                                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-xs font-semibold text-slate-600">
                                Company Name
                              </label>
                              <input
                                type="text"
                                value={exp.company}
                                onChange={(e) =>
                                  updateExperienceRow(
                                    exp.id,
                                    "company",
                                    e.target.value
                                  )
                                }
                                placeholder="e.g., Acme Tech"
                                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-xs font-semibold text-slate-600">
                                From
                              </label>
                              <input
                                type="date"
                                value={exp.fromDate}
                                onChange={(e) =>
                                  updateExperienceRow(
                                    exp.id,
                                    "fromDate",
                                    e.target.value
                                  )
                                }
                                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
                              />
                            </div>
                            <div>
                              <label className="mb-1 block text-xs font-semibold text-slate-600">
                                To
                              </label>
                              <input
                                type="date"
                                min={exp.fromDate || undefined}
                                disabled={exp.currentlyWorking}
                                value={exp.currentlyWorking ? "" : exp.toDate}
                                onChange={(e) =>
                                  updateExperienceRow(
                                    exp.id,
                                    "toDate",
                                    e.target.value
                                  )
                                }
                                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400"
                              />
                            </div>
                            <div className="sm:col-span-2">
                              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                                <input
                                  type="checkbox"
                                  checked={exp.currentlyWorking}
                                  onChange={(e) =>
                                    updateExperienceRow(
                                      exp.id,
                                      "currentlyWorking",
                                      e.target.checked
                                    )
                                  }
                                  className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
                                />
                                I currently work here
                              </label>
                            </div>
                            <div className="sm:col-span-2">
                              <label className="mb-1 block text-xs font-semibold text-slate-600">
                                Key Responsibilities / Tech Used
                              </label>
                              <textarea
                                rows={2}
                                value={exp.highlights}
                                onChange={(e) =>
                                  updateExperienceRow(
                                    exp.id,
                                    "highlights",
                                    e.target.value
                                  )
                                }
                                placeholder="Briefly describe what you built or delivered..."
                                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* STEP 5: APPLICATION QUESTIONS */}
            {activeStep.id === "questions" && (
              <div className="mt-6 space-y-5">
                <div className="grid gap-5 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Notice Period / Earliest Start{" "}
                      <span className="text-rose-500">*</span>
                    </label>
                    <select
                      value={noticePeriod}
                      onChange={(e) => setNoticePeriod(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                    >
                      {NOTICE_PERIOD_OPTIONS.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Expected Annual Compensation (Optional)
                    </label>
                    <input
                      type="text"
                      value={expectedCompensation}
                      onChange={(e) => setExpectedCompensation(e.target.value)}
                      placeholder="e.g., 12 LPA or $95,000"
                      className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Work Authorization & Location Preference{" "}
                    <span className="text-rose-500">*</span>
                  </label>
                  <select
                    value={workAuth}
                    onChange={(e) => setWorkAuth(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  >
                    {WORK_AUTH_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                {job.required_skills.length > 0 && (
                  <div>
                    <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                      Which of these required skills do you have hands-on experience with?
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {job.required_skills.map((skill) => {
                        const checked = selectedSkills.includes(skill);
                        return (
                          <button
                            key={skill}
                            type="button"
                            onClick={() => toggleSkill(skill)}
                            className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                              checked
                                ? "border-indigo-600 bg-indigo-600 text-white shadow-2xs"
                                : "border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300"
                            }`}
                          >
                            {checked ? `✓ ${skill}` : `+ ${skill}`}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Why are you a strong fit for {job.title}? (Optional)
                  </label>
                  <textarea
                    rows={4}
                    value={coverNote}
                    onChange={(e) => setCoverNote(e.target.value)}
                    placeholder="Highlight relevant projects, system ownership, or achievements..."
                    className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100"
                  />
                </div>
              </div>
            )}

            {/* STEP 4: REVIEW & SUBMIT */}
            {activeStep.id === "review" && (
              <div className="mt-6 space-y-5 text-sm">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      1. Resume
                    </h3>
                    <button
                      type="button"
                      onClick={() => jumpToStep(0)}
                      className="text-xs font-bold text-indigo-600 hover:underline"
                    >
                      Edit
                    </button>
                  </div>
                  <p className="mt-1.5 font-semibold text-slate-900">
                    {resumeFile?.name}{" "}
                    {resumeFile && (
                      <span className="font-normal text-slate-500">
                        ({(resumeFile.size / 1024).toFixed(1)} KB)
                      </span>
                    )}
                  </p>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      2. Contact Information
                    </h3>
                    <button
                      type="button"
                      onClick={() => jumpToStep(1)}
                      className="text-xs font-bold text-indigo-600 hover:underline"
                    >
                      Edit
                    </button>
                  </div>
                  <dl className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                    <div>
                      <dt className="text-slate-400">Full Name</dt>
                      <dd className="font-semibold text-slate-900">{fullName}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Email</dt>
                      <dd className="font-semibold text-slate-900">{email}</dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Phone</dt>
                      <dd className="font-semibold text-slate-900">{phone}</dd>
                    </div>
                    {portfolioUrl.trim() && (
                      <div>
                        <dt className="text-slate-400">Portfolio / LinkedIn</dt>
                        <dd className="truncate font-semibold text-indigo-600">
                          {portfolioUrl}
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      3. Address
                    </h3>
                    <button
                      type="button"
                      onClick={() => jumpToStep(2)}
                      className="text-xs font-bold text-indigo-600 hover:underline"
                    >
                      Edit
                    </button>
                  </div>
                  <dl className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                    <div className="sm:col-span-2">
                      <dt className="text-slate-400">Street Address</dt>
                      <dd className="font-semibold text-slate-900">
                        {streetAddress}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">City & State</dt>
                      <dd className="font-semibold text-slate-900">
                        {city}, {stateRegion}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-slate-400">Country & Postal Code</dt>
                      <dd className="font-semibold text-slate-900">
                        {country} — {postalCode}
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      4. Education & Experience
                    </h3>
                    <button
                      type="button"
                      onClick={() => jumpToStep(3)}
                      className="text-xs font-bold text-indigo-600 hover:underline"
                    >
                      Edit
                    </button>
                  </div>
                  <div className="mt-2 space-y-2 text-xs">
                    <div>
                      <p className="font-semibold text-slate-500">Education</p>
                      <ul className="mt-1 space-y-1">
                        {educationList
                          .filter((e) => e.institution.trim() || e.degree.trim())
                          .map((e) => (
                            <li
                              key={e.id}
                              className="font-semibold text-slate-900"
                            >
                              {e.degree}
                              {e.fieldOfStudy ? ` (${e.fieldOfStudy})` : ""} —{" "}
                              {e.institution}
                              {e.graduationYear ? ` · ${e.graduationYear}` : ""}
                            </li>
                          ))}
                      </ul>
                    </div>
                    <div>
                      <p className="font-semibold text-slate-500">
                        Work Experience (
                        {isFresher ? "Fresher" : `${experienceYears} years`})
                      </p>
                      {!isFresher && (
                        <ul className="mt-1 space-y-1">
                          {experienceList
                            .filter(
                              (ex) => ex.jobTitle.trim() || ex.company.trim()
                            )
                            .map((ex) => {
                              const period = formatExperienceDuration(ex);
                              return (
                                <li
                                  key={ex.id}
                                  className="font-semibold text-slate-900"
                                >
                                  {ex.jobTitle || "Role"} at{" "}
                                  {ex.company || "Company"}
                                  {period ? ` (${period})` : ""}
                                </li>
                              );
                            })}
                        </ul>
                      )}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
                      5. Application Questions
                    </h3>
                    <button
                      type="button"
                      onClick={() => jumpToStep(4)}
                      className="text-xs font-bold text-indigo-600 hover:underline"
                    >
                      Edit
                    </button>
                  </div>
                  <dl className="mt-2 grid gap-2 text-xs sm:grid-cols-2">
                    <div>
                      <dt className="text-slate-400">Notice Period</dt>
                      <dd className="font-semibold text-slate-900">
                        {noticePeriod}
                      </dd>
                    </div>
                    {expectedCompensation.trim() && (
                      <div>
                        <dt className="text-slate-400">
                          Expected Compensation
                        </dt>
                        <dd className="font-semibold text-slate-900">
                          {expectedCompensation}
                        </dd>
                      </div>
                    )}
                    <div className="sm:col-span-2">
                      <dt className="text-slate-400">Work Authorization</dt>
                      <dd className="font-semibold text-slate-900">{workAuth}</dd>
                    </div>
                    {selectedSkills.length > 0 && (
                      <div className="sm:col-span-2">
                        <dt className="text-slate-400">Selected Core Skills</dt>
                        <dd className="mt-1 flex flex-wrap gap-1.5">
                          {selectedSkills.map((s) => (
                            <span
                              key={s}
                              className="rounded-md bg-indigo-100 px-2 py-0.5 text-[11px] font-semibold text-indigo-800"
                            >
                              {s}
                            </span>
                          ))}
                        </dd>
                      </div>
                    )}
                    {coverNote.trim() && (
                      <div className="sm:col-span-2">
                        <dt className="text-slate-400">Candidate Statement</dt>
                        <dd className="mt-0.5 whitespace-pre-wrap text-slate-700">
                          {coverNote}
                        </dd>
                      </div>
                    )}
                  </dl>
                </div>
              </div>
            )}

            {/* Step Navigation Footer */}
            <div className="mt-8 flex items-center justify-between gap-3 border-t border-slate-100 pt-5">
              {activeStepIndex > 0 ? (
                <button
                  type="button"
                  onClick={handleBackStep}
                  disabled={submitting}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                >
                  ← Back
                </button>
              ) : (
                <Link
                  href="/candidate-portal"
                  className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50"
                >
                  Cancel
                </Link>
              )}

              {activeStepIndex < TIMELINE_STEPS.length - 1 ? (
                <button
                  type="button"
                  onClick={handleNextStep}
                  className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm shadow-indigo-200 transition hover:bg-indigo-700"
                >
                  Continue →
                </button>
              ) : (
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleSubmit}
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white shadow-sm shadow-emerald-200 transition hover:bg-emerald-700 disabled:opacity-60"
                >
                  {submitting ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                      Submitting Application...
                    </>
                  ) : (
                    "Submit Application ✓"
                  )}
                </button>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* Resume Preview Modal */}
      {previewOpen && resumeFile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  {resumeFile.name}
                </h3>
                <p className="text-xs text-slate-500">
                  {(resumeFile.size / 1024).toFixed(1)} KB
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewOpen(false)}
                className="rounded-lg border border-slate-200 px-2.5 py-1 text-sm font-bold text-slate-500 hover:bg-slate-100"
              >
                ×
              </button>
            </div>

            <div className="flex-1 overflow-auto bg-slate-50 p-4">
              {previewText !== null ? (
                <pre className="whitespace-pre-wrap rounded-xl bg-white p-4 text-xs text-slate-800">
                  {previewText}
                </pre>
              ) : isResumeImageOrPdf && previewUrl ? (
                resumeFile.name.toLowerCase().endsWith(".pdf") ? (
                  <iframe
                    src={previewUrl}
                    title="Resume Preview"
                    className="h-[68vh] w-full rounded-xl border border-slate-200 bg-white"
                  />
                ) : (
                  <div className="flex justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewUrl}
                      alt={resumeFile.name}
                      className="max-h-[68vh] rounded-xl object-contain"
                    />
                  </div>
                )
              ) : (
                <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
                  Preview is available directly for PDF, image, and text files. Your Word document (
                  <span className="font-semibold">{resumeFile.name}</span>) is attached and ready to submit.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default function CandidateApplyPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-12 text-center text-sm text-slate-500">
          Loading application form...
        </div>
      }
    >
      <RoleGuard allowedRole="candidate">
        <ApplyPageContent />
      </RoleGuard>
    </Suspense>
  );
}
