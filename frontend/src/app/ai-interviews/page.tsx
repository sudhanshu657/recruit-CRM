"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useState } from "react";
import { RoleGuard } from "@/components/RoleGuard";
import {
  createAIInterview,
  deleteAIInterview,
  fetchAIInterviewConfigs,
  fetchAIInterviews,
  fetchJobPipeline,
  moveAIInterviewToRound2,
  resendAIInterviewLink,
  updateAIInterviewConfig,
} from "@/lib/api";
import type {
  AIInterviewConfigOut,
  AIInterviewDifficulty,
  AIInterviewSessionOut,
  PipelineCandidateOut,
} from "@/types/resume";

type TabFilter = "all" | "invited" | "in_progress" | "completed";

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function avatarTone(name: string): string {
  const tones = [
    "bg-indigo-100 text-indigo-700",
    "bg-emerald-100 text-emerald-700",
    "bg-sky-100 text-sky-700",
    "bg-violet-100 text-violet-700",
    "bg-amber-100 text-amber-700",
    "bg-rose-100 text-rose-700",
  ];
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) % tones.length;
  }
  return tones[Math.abs(hash) % tones.length];
}

function statusBadge(status: AIInterviewSessionOut["status"]) {
  if (status === "completed") {
    return (
      <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
        Completed
      </span>
    );
  }
  if (status === "in_progress") {
    return (
      <span className="inline-flex items-center rounded-full border border-sky-200 bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-700">
        In Progress
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
      Invited
    </span>
  );
}

function recommendationBadge(rec: string) {
  if (rec === "Strong Hire") {
    return (
      <span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
        Strong Hire
      </span>
    );
  }
  if (rec === "Hire") {
    return (
      <span className="inline-flex items-center rounded-full border border-teal-200 bg-teal-50 px-2.5 py-0.5 text-xs font-semibold text-teal-700">
        Hire
      </span>
    );
  }
  if (rec === "Maybe") {
    return (
      <span className="inline-flex items-center rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
        Maybe
      </span>
    );
  }
  if (rec === "No Hire") {
    return (
      <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700">
        No Hire
      </span>
    );
  }
  if (rec === "In Session") {
    return (
      <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
        In Session
      </span>
    );
  }
  return <span className="text-xs font-medium text-slate-500">{rec || "Awaiting Response"}</span>;
}

function AIInterviewsContent() {
  const [sessions, setSessions] = useState<AIInterviewSessionOut[]>([]);
  const [configs, setConfigs] = useState<AIInterviewConfigOut[]>([]);
  const [counts, setCounts] = useState({
    invited: 0,
    in_progress: 0,
    completed: 0,
    total: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  // Table Filters
  const [activeTab, setActiveTab] = useState<TabFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [filterOpen, setFilterOpen] = useState(false);
  const [jobFilter, setJobFilter] = useState<string>("all");
  const [recFilter, setRecFilter] = useState<string>("all");

  // Create AI Interview Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedJobId, setSelectedJobId] = useState("");
  const [interviewCandidates, setInterviewCandidates] = useState<
    (PipelineCandidateOut & { round_title: string })[]
  >([]);
  const [selectedCandidateId, setSelectedCandidateId] = useState("");
  const [candName, setCandName] = useState("");
  const [candEmail, setCandEmail] = useState("");
  const [candResumeScore, setCandResumeScore] = useState("");
  const [overrideFocus, setOverrideFocus] = useState("");
  const [overrideQuestions, setOverrideQuestions] = useState("5");
  const [overrideDifficulty, setOverrideDifficulty] = useState<AIInterviewDifficulty>("Mid-Level");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Position Bot Settings Modal
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsJobId, setSettingsJobId] = useState("");
  const [cfgEnabled, setCfgEnabled] = useState(true);
  const [cfgPersona, setCfgPersona] = useState("Technical Screener");
  const [cfgDifficulty, setCfgDifficulty] = useState<AIInterviewDifficulty>("Mid-Level");
  const [cfgNumQuestions, setCfgNumQuestions] = useState("5");
  const [cfgDuration, setCfgDuration] = useState("20");
  const [cfgPassingScore, setCfgPassingScore] = useState("70");
  const [cfgFocusAreas, setCfgFocusAreas] = useState("");
  const [cfgInstructions, setCfgInstructions] = useState("");
  const [savingConfig, setSavingConfig] = useState(false);

  // View Report Modal
  const [reportSession, setReportSession] = useState<AIInterviewSessionOut | null>(null);
  const [copiedSessionId, setCopiedSessionId] = useState<string | null>(null);
  const [busyActionId, setBusyActionId] = useState<string | null>(null);

  const loadData = async () => {
    const [listRes, cfgList] = await Promise.all([
      fetchAIInterviews(),
      fetchAIInterviewConfigs(),
    ]);
    setSessions(listRes.sessions);
    setCounts({
      invited: listRes.invited_count,
      in_progress: listRes.in_progress_count,
      completed: listRes.completed_count,
      total: listRes.total_count,
    });
    setConfigs(cfgList);
    if (cfgList.length > 0 && !selectedJobId) {
      setSelectedJobId(cfgList[0].job_id);
      setSettingsJobId(cfgList[0].job_id);
    }
  };

  useEffect(() => {
    let active = true;
    loadData()
      .then(() => {
        if (active) setError(null);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Failed to load AI interviews.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Sync position defaults when selectedJobId changes in Create Modal
  useEffect(() => {
    if (!selectedJobId) return;
    const cfg = configs.find((c) => c.job_id === selectedJobId);
    if (cfg) {
      setOverrideFocus(cfg.focus_areas.join(", "));
      setOverrideQuestions(String(cfg.num_questions));
      setOverrideDifficulty(cfg.difficulty);
    }
    fetchJobPipeline(selectedJobId)
      .then((pipeline) => {
        const roundById = new Map(pipeline.rounds.map((r) => [r.id, r]));
        const eligible = pipeline.candidates
          .filter((c) => {
            if (c.status !== "in_progress") return false;
            const round = roundById.get(c.current_round_id);
            if (!round) return false;
            const rt = round.round_type.toLowerCase();
            const title = round.title.toLowerCase();
            return rt.includes("interview") || title.includes("interview");
          })
          .map((c) => ({
            ...c,
            round_title: roundById.get(c.current_round_id)?.title || "Interview Round",
          }));

        setInterviewCandidates(eligible);
        if (eligible.length > 0) {
          const first = eligible[0];
          setSelectedCandidateId(first.id);
          setCandName(first.candidate_name);
          setCandEmail(first.email);
          setCandResumeScore(first.match_score != null ? String(first.match_score) : "");
        } else {
          setSelectedCandidateId("");
          setCandName("");
          setCandEmail("");
          setCandResumeScore("");
        }
      })
      .catch(() => {
        setInterviewCandidates([]);
        setSelectedCandidateId("");
        setCandName("");
        setCandEmail("");
        setCandResumeScore("");
      });
  }, [selectedJobId, configs]);

  // Sync Position Settings form when settingsJobId changes
  useEffect(() => {
    if (!settingsJobId) return;
    const cfg = configs.find((c) => c.job_id === settingsJobId);
    if (cfg) {
      setCfgEnabled(cfg.enabled);
      setCfgPersona(cfg.bot_persona);
      setCfgDifficulty(cfg.difficulty);
      setCfgNumQuestions(String(cfg.num_questions));
      setCfgDuration(String(cfg.duration_minutes));
      setCfgPassingScore(String(cfg.passing_score));
      setCfgFocusAreas(cfg.focus_areas.join(", "));
      setCfgInstructions(cfg.custom_instructions);
    }
  }, [settingsJobId, configs]);

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sessions.filter((s) => {
      if (activeTab !== "all" && s.status !== activeTab) return false;
      if (jobFilter !== "all" && s.job_id !== jobFilter) return false;
      if (recFilter !== "all" && s.recommendation !== recFilter) return false;
      if (q) {
        const hay = `${s.candidate_name} ${s.candidate_email} ${s.job_title} ${s.recommendation}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sessions, activeTab, jobFilter, recFilter, searchQuery]);

  const handleSelectCandidate = (candidateEntryId: string) => {
    setSelectedCandidateId(candidateEntryId);
    const cand = interviewCandidates.find((c) => c.id === candidateEntryId);
    if (cand) {
      setCandName(cand.candidate_name);
      setCandEmail(cand.email);
      setCandResumeScore(cand.match_score != null ? String(cand.match_score) : "");
    }
  };

  const openCreateModal = () => {
    setCreateError(null);
    if (configs.length > 0 && !selectedJobId) {
      setSelectedJobId(configs[0].job_id);
    } else if (interviewCandidates.length > 0) {
      const first = interviewCandidates[0];
      setSelectedCandidateId(first.id);
      setCandName(first.candidate_name);
      setCandEmail(first.email);
      setCandResumeScore(first.match_score != null ? String(first.match_score) : "");
    } else {
      setSelectedCandidateId("");
      setCandName("");
      setCandEmail("");
      setCandResumeScore("");
    }
    setCreateOpen(true);
  };

  const handleCreateInterview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedJobId) {
      setCreateError("Please select a job position.");
      return;
    }
    const selectedCand = interviewCandidates.find((c) => c.id === selectedCandidateId);
    if (!selectedCand) {
      setCreateError("Please select a candidate who is in an Interview round.");
      return;
    }
    if (candName.trim().length < 2 || !candEmail.includes("@")) {
      setCreateError("Selected candidate is missing a valid name or email.");
      return;
    }
    setCreateError(null);
    setCreating(true);
    try {
      const focusList = overrideFocus
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const parsedScore = candResumeScore.trim()
        ? Math.max(0, Math.min(100, Math.round(Number(candResumeScore))))
        : null;

      const created = await createAIInterview({
        job_id: selectedJobId,
        candidate_name: candName.trim(),
        candidate_email: candEmail.trim(),
        application_id:
          selectedCand.source === "application" ? selectedCand.source_id : null,
        resume_score: Number.isFinite(parsedScore) ? parsedScore : null,
        custom_focus_areas: focusList,
        num_questions: Math.max(2, Math.min(12, Math.round(Number(overrideQuestions) || 5))),
        difficulty: overrideDifficulty,
      });
      await loadData();
      setCreateOpen(false);
      setBanner(
        `AI Interview created for ${created.candidate_name} (${created.job_title}). Share or open the interview room link anytime.`
      );
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "Failed to create AI interview.");
    } finally {
      setCreating(false);
    }
  };

  const handleSavePositionConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsJobId) return;
    setSavingConfig(true);
    try {
      const updated = await updateAIInterviewConfig(settingsJobId, {
        enabled: cfgEnabled,
        bot_persona: cfgPersona.trim() || "Technical Screener",
        difficulty: cfgDifficulty,
        num_questions: Math.max(2, Math.min(12, Math.round(Number(cfgNumQuestions) || 5))),
        duration_minutes: Math.max(5, Math.min(90, Math.round(Number(cfgDuration) || 20))),
        passing_score: Math.max(0, Math.min(100, Math.round(Number(cfgPassingScore) || 70))),
        focus_areas: cfgFocusAreas
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        custom_instructions: cfgInstructions.trim(),
      });
      setConfigs((prev) => prev.map((c) => (c.job_id === updated.job_id ? updated : c)));
      setSettingsOpen(false);
      setBanner(`Saved AI Bot Interview settings for "${updated.job_title}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save AI bot settings.");
    } finally {
      setSavingConfig(false);
    }
  };

  const handleResend = async (s: AIInterviewSessionOut) => {
    setBusyActionId(s.id);
    try {
      await resendAIInterviewLink(s.id);
      const url = `${window.location.origin}/ai-interview-room/${s.id}`;
      await navigator.clipboard?.writeText(url).catch(() => {});
      setCopiedSessionId(s.id);
      setTimeout(() => setCopiedSessionId((cur) => (cur === s.id ? null : cur)), 2000);
      setBanner(`Interview link copied & refreshed for ${s.candidate_name}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to resend link.");
    } finally {
      setBusyActionId(null);
    }
  };

  const handleMoveRound2 = async (s: AIInterviewSessionOut) => {
    setBusyActionId(s.id);
    try {
      const updated = await moveAIInterviewToRound2(s.id);
      setSessions((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      if (reportSession?.id === updated.id) setReportSession(updated);
      setBanner(`${updated.candidate_name} moved to Round 2!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to move candidate to Round 2.");
    } finally {
      setBusyActionId(null);
    }
  };

  const handleDeleteSession = async (s: AIInterviewSessionOut) => {
    setBusyActionId(s.id);
    try {
      await deleteAIInterview(s.id);
      await loadData();
      if (reportSession?.id === s.id) setReportSession(null);
      setBanner(`Removed AI interview for ${s.candidate_name}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete session.");
    } finally {
      setBusyActionId(null);
    }
  };

  const copyRoomUrl = async (sessionId: string) => {
    const url = `${window.location.origin}/ai-interview-room/${sessionId}`;
    await navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedSessionId(sessionId);
    setTimeout(() => setCopiedSessionId((cur) => (cur === sessionId ? null : cur)), 1800);
  };

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      {/* Header matching Figma */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">
            AI Interviews
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Automate first-round screening with resume-aware AI interviews and scoring.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-indigo-200 transition hover:bg-indigo-700"
          >
            <span>+</span>
            Create AI Interview
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 shadow-2xs transition hover:border-indigo-300 hover:text-indigo-700"
          >
            <svg
              className="h-4 w-4 text-slate-500"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4"
              />
            </svg>
            Filters &amp; Settings
          </button>
        </div>
      </div>

      {banner && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <span>{banner}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            className="text-xs font-bold text-emerald-700 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800">
          {error}
        </div>
      )}

      {/* 3 Summary Stat Cards matching Figma */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            INVITED
          </p>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">
            {counts.invited}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Candidates pending interview
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            IN PROGRESS
          </p>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">
            {counts.in_progress}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Active interview sessions
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xs">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
            COMPLETED
          </p>
          <p className="mt-2 text-3xl font-extrabold text-slate-900">
            {counts.completed}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            Fully evaluated interviews
          </p>
        </div>
      </section>

      {/* Main Candidates Table Card matching Figma */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-2xs">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 p-1">
            {(
              [
                { id: "all", label: `All Candidates (${counts.total})` },
                { id: "invited", label: `Pending (${counts.invited})` },
                { id: "in_progress", label: `In Progress (${counts.in_progress})` },
                { id: "completed", label: `Completed (${counts.completed})` },
              ] as { id: TabFilter; label: string }[]
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative flex flex-wrap items-center gap-2">
            <div className="relative">
              <svg
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z"
                />
              </svg>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search"
                className="w-52 rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-xs font-medium text-slate-800 placeholder:text-slate-400 focus:border-indigo-400 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setFilterOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <svg
                className="h-3.5 w-3.5 text-slate-500"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
                />
              </svg>
              Filters
              <span className="text-[10px]">▾</span>
            </button>

            {filterOpen && (
              <div className="absolute right-0 top-11 z-20 w-64 rounded-2xl border border-slate-200 bg-white p-4 shadow-xl">
                <div className="space-y-3">
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-500">
                      Job Role
                    </label>
                    <select
                      value={jobFilter}
                      onChange={(e) => setJobFilter(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800"
                    >
                      <option value="all">All Positions</option>
                      {configs.map((c) => (
                        <option key={c.job_id} value={c.job_id}>
                          {c.job_title}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold uppercase text-slate-500">
                      Recommendation
                    </label>
                    <select
                      value={recFilter}
                      onChange={(e) => setRecFilter(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-800"
                    >
                      <option value="all">All Recommendations</option>
                      <option value="Strong Hire">Strong Hire</option>
                      <option value="Hire">Hire</option>
                      <option value="Maybe">Maybe</option>
                      <option value="No Hire">No Hire</option>
                      <option value="In Session">In Session</option>
                      <option value="Awaiting Response">Awaiting Response</option>
                    </select>
                  </div>
                  <div className="flex justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setJobFilter("all");
                        setRecFilter("all");
                      }}
                      className="text-xs font-semibold text-slate-500 hover:text-slate-800"
                    >
                      Reset
                    </button>
                    <button
                      type="button"
                      onClick={() => setFilterOpen(false)}
                      className="rounded-lg bg-indigo-600 px-3 py-1 text-xs font-semibold text-white"
                    >
                      Done
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Table */}
        {loading ? (
          <div className="flex min-h-[260px] items-center justify-center">
            <div className="flex items-center gap-3 text-sm font-medium text-slate-500">
              <span className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
              Loading AI interviews...
            </div>
          </div>
        ) : filteredSessions.length === 0 ? (
          <div className="p-12 text-center">
            <p className="text-base font-bold text-slate-800">
              No AI interview sessions yet
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Configure AI bot interview settings for your positions or invite a candidate using &ldquo;+ Create AI Interview&rdquo;.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={openCreateModal}
                className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
              >
                + Create AI Interview
              </button>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Configure Position Bots
              </button>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left">
              <thead>
                <tr className="border-b border-slate-100 bg-slate-50/70 text-xs font-semibold text-slate-500">
                  <th className="px-5 py-3.5">Candidate</th>
                  <th className="px-4 py-3.5">Job Role</th>
                  <th className="px-4 py-3.5">Status</th>
                  <th className="px-4 py-3.5">Resume Score</th>
                  <th className="px-4 py-3.5">AI Interview Score</th>
                  <th className="px-4 py-3.5">Recommendation</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredSessions.map((s) => (
                  <tr key={s.id} className="transition hover:bg-slate-50/60">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${avatarTone(
                            s.candidate_name
                          )}`}
                        >
                          {initialsFor(s.candidate_name)}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900">
                            {s.candidate_name}
                          </p>
                          <p className="text-xs text-slate-500">{s.candidate_email}</p>
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-4 font-medium text-slate-700">
                      {s.job_title}
                    </td>

                    <td className="px-4 py-4">{statusBadge(s.status)}</td>

                    <td className="px-4 py-4 font-semibold text-slate-800">
                      {s.resume_score != null ? `${s.resume_score} / 100` : "—"}
                    </td>

                    <td className="px-4 py-4 font-semibold text-slate-800">
                      {s.ai_interview_score != null
                        ? `${s.ai_interview_score} / 100`
                        : "—"}
                    </td>

                    <td className="px-4 py-4">
                      {recommendationBadge(s.recommendation)}
                    </td>

                    <td className="px-5 py-4 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        {s.status === "invited" ? (
                          <>
                            <Link
                              href={`/ai-interview-room/${s.id}`}
                              className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-indigo-600 hover:bg-indigo-50"
                            >
                              Open Room
                            </Link>
                            <button
                              type="button"
                              disabled={busyActionId === s.id}
                              onClick={() => handleResend(s)}
                              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 disabled:opacity-50"
                            >
                              {copiedSessionId === s.id ? "Link Copied!" : "Resend Link"}
                            </button>
                          </>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => setReportSession(s)}
                              className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                            >
                              View Report
                            </button>
                            {s.moved_to_round_2 ? (
                              <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                                Round 2 ✓
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={busyActionId === s.id}
                                onClick={() => handleMoveRound2(s)}
                                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs hover:border-indigo-300 hover:text-indigo-700 disabled:opacity-50"
                              >
                                Move to Round 2
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal 1: Create AI Interview */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  Create AI Interview
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Generate a resume-aware AI bot interview for a position and invite a candidate.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="rounded-lg px-2 py-1 text-sm font-bold text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateInterview} className="mt-4 space-y-4">
              {createError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                  {createError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Position / Job Role
                </label>
                <select
                  value={selectedJobId}
                  onChange={(e) => {
                    setSelectedJobId(e.target.value);
                    setSelectedCandidateId("");
                  }}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800"
                >
                  {configs.map((c) => (
                    <option key={c.job_id} value={c.job_id}>
                      {c.job_title} ({c.department})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Select Candidate (Interview Rounds Only)
                </label>
                {interviewCandidates.length > 0 ? (
                  <select
                    value={selectedCandidateId}
                    onChange={(e) => handleSelectCandidate(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800"
                  >
                    {interviewCandidates.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.candidate_name} ({c.email}) — {c.round_title}
                        {c.match_score != null ? ` · Resume: ${c.match_score}/100` : ""}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="mt-1 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-800">
                    No candidates are currently in an Interview round for this position. Move a candidate to an Interview round in the Hiring Pipeline first.
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Candidate Name
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={candName || "—"}
                    className="mt-1 w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Candidate Email
                  </label>
                  <input
                    type="email"
                    readOnly
                    value={candEmail || "—"}
                    className="mt-1 w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Resume Score (0-100)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={candResumeScore ? `${candResumeScore} / 100` : "Not scored"}
                    className="mt-1 w-full cursor-not-allowed rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Difficulty
                  </label>
                  <select
                    value={overrideDifficulty}
                    onChange={(e) =>
                      setOverrideDifficulty(e.target.value as AIInterviewDifficulty)
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800"
                  >
                    <option value="Junior">Junior</option>
                    <option value="Mid-Level">Mid-Level</option>
                    <option value="Senior">Senior</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Questions
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={12}
                    value={overrideQuestions}
                    onChange={(e) => setOverrideQuestions(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  AI Bot Focus Skills (comma-separated)
                </label>
                <input
                  type="text"
                  value={overrideFocus}
                  onChange={(e) => setOverrideFocus(e.target.value)}
                  placeholder="React, TypeScript, Next.js, REST APIs"
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating || !selectedCandidateId}
                  className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white shadow-sm shadow-indigo-200 hover:bg-indigo-700 disabled:opacity-50"
                >
                  {creating ? "Generating Interview..." : "Create & Send Invite"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 2: Position AI Bot Interview Settings */}
      {settingsOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-extrabold text-slate-900">
                  AI Bot Interview Settings by Position
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Configure how the AI interviewer evaluates candidates for each open position.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="rounded-lg px-2 py-1 text-sm font-bold text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSavePositionConfig} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Select Position
                </label>
                <select
                  value={settingsJobId}
                  onChange={(e) => setSettingsJobId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800"
                >
                  {configs.map((c) => (
                    <option key={c.job_id} value={c.job_id}>
                      {c.job_title} — {c.enabled ? "AI Bot Enabled" : "Disabled"}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
                <div>
                  <p className="text-xs font-bold text-slate-800">
                    Enable AI Bot First-Round Interview
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Automatically use these bot parameters when creating interviews for this role.
                  </p>
                </div>
                <input
                  type="checkbox"
                  checked={cfgEnabled}
                  onChange={(e) => setCfgEnabled(e.target.checked)}
                  className="h-4 w-4 accent-indigo-600"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    AI Bot Persona
                  </label>
                  <select
                    value={cfgPersona}
                    onChange={(e) => setCfgPersona(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800"
                  >
                    <option value="Technical Screener">Technical Screener</option>
                    <option value="Friendly Hiring Partner">Friendly Hiring Partner</option>
                    <option value="Staff System Architect">Staff System Architect</option>
                    <option value="Product & Engineering Lead">Product &amp; Engineering Lead</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Question Difficulty
                  </label>
                  <select
                    value={cfgDifficulty}
                    onChange={(e) =>
                      setCfgDifficulty(e.target.value as AIInterviewDifficulty)
                    }
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800"
                  >
                    <option value="Junior">Junior</option>
                    <option value="Mid-Level">Mid-Level</option>
                    <option value="Senior">Senior</option>
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Questions Count
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={12}
                    value={cfgNumQuestions}
                    onChange={(e) => setCfgNumQuestions(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Duration (minutes)
                  </label>
                  <input
                    type="number"
                    min={5}
                    max={90}
                    value={cfgDuration}
                    onChange={(e) => setCfgDuration(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Passing Score (/100)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={cfgPassingScore}
                    onChange={(e) => setCfgPassingScore(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Focus Skills / Topics (comma-separated)
                </label>
                <input
                  type="text"
                  value={cfgFocusAreas}
                  onChange={(e) => setCfgFocusAreas(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700">
                  Custom AI Bot Instructions
                </label>
                <textarea
                  rows={3}
                  value={cfgInstructions}
                  onChange={(e) => setCfgInstructions(e.target.value)}
                  placeholder="e.g. Emphasize API design trade-offs, testing habits, and real-world debugging examples."
                  className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Close
                </button>
                <button
                  type="submit"
                  disabled={savingConfig}
                  className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  {savingConfig ? "Saving..." : "Save Position Bot Settings"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal 3: View AI Interview Report & Transcript */}
      {reportSession && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <h2 className="text-lg font-extrabold text-slate-900">
                    {reportSession.candidate_name}
                  </h2>
                  {statusBadge(reportSession.status)}
                  {recommendationBadge(reportSession.recommendation)}
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  {reportSession.job_title} · {reportSession.candidate_email} ·{" "}
                  {reportSession.bot_persona} ({reportSession.difficulty})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReportSession(null)}
                className="rounded-lg px-2 py-1 text-sm font-bold text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                ✕
              </button>
            </div>

            <div className="mt-4 space-y-5">
              {/* Score Cards */}
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                  <p className="text-[11px] font-bold uppercase text-slate-500">
                    Resume Score
                  </p>
                  <p className="mt-1 text-xl font-extrabold text-slate-900">
                    {reportSession.resume_score != null
                      ? `${reportSession.resume_score}/100`
                      : "—"}
                  </p>
                </div>
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/60 p-3">
                  <p className="text-[11px] font-bold uppercase text-indigo-700">
                    AI Interview
                  </p>
                  <p className="mt-1 text-xl font-extrabold text-indigo-700">
                    {reportSession.ai_interview_score != null
                      ? `${reportSession.ai_interview_score}/100`
                      : "In Session"}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                  <p className="text-[11px] font-bold uppercase text-slate-500">
                    Technical
                  </p>
                  <p className="mt-1 text-xl font-extrabold text-slate-900">
                    {reportSession.evaluation
                      ? `${reportSession.evaluation.technical_score}/100`
                      : "—"}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                  <p className="text-[11px] font-bold uppercase text-slate-500">
                    Communication
                  </p>
                  <p className="mt-1 text-xl font-extrabold text-slate-900">
                    {reportSession.evaluation
                      ? `${reportSession.evaluation.communication_score}/100`
                      : "—"}
                  </p>
                </div>
              </div>

              {reportSession.evaluation && (
                <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50/50 p-4">
                  <p className="text-xs font-bold text-slate-800">
                    AI Evaluation Summary
                  </p>
                  <p className="text-xs leading-relaxed text-slate-600">
                    {reportSession.evaluation.summary}
                  </p>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <p className="text-[11px] font-bold uppercase text-emerald-700">
                        Strengths
                      </p>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-slate-700">
                        {reportSession.evaluation.strengths.map((st, idx) => (
                          <li key={idx}>{st}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="text-[11px] font-bold uppercase text-amber-700">
                        Areas to Probe in Round 2
                      </p>
                      <ul className="mt-1 list-disc space-y-1 pl-4 text-xs text-slate-700">
                        {reportSession.evaluation.gaps.map((gp, idx) => (
                          <li key={idx}>{gp}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              )}

              {/* Transcript */}
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">
                  Interview Transcript ({reportSession.messages.length} messages)
                </p>
                <div className="max-h-64 space-y-2.5 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50/40 p-4">
                  {reportSession.messages.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Candidate has not started the session yet.
                    </p>
                  ) : (
                    reportSession.messages.map((m) => (
                      <div
                        key={m.id}
                        className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed ${
                          m.sender === "bot"
                            ? "border border-indigo-100 bg-white text-slate-800"
                            : "ml-6 bg-indigo-600 text-white"
                        }`}
                      >
                        <p
                          className={`mb-0.5 text-[10px] font-bold uppercase ${
                            m.sender === "bot" ? "text-indigo-600" : "text-indigo-100"
                          }`}
                        >
                          {m.sender === "bot" ? "AI Interviewer" : reportSession.candidate_name}
                        </p>
                        <p className="whitespace-pre-wrap">{m.content}</p>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => copyRoomUrl(reportSession.id)}
                    className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {copiedSessionId === reportSession.id
                      ? "Room Link Copied!"
                      : "Copy Room Link"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSession(reportSession)}
                    className="rounded-xl border border-rose-200 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                  >
                    Delete Session
                  </button>
                </div>
                <div className="flex gap-2">
                  <Link
                    href={`/ai-interview-room/${reportSession.id}`}
                    className="rounded-xl border border-indigo-200 bg-indigo-50 px-4 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-100"
                  >
                    Open Room →
                  </Link>
                  {!reportSession.moved_to_round_2 && (
                    <button
                      type="button"
                      onClick={() => handleMoveRound2(reportSession)}
                      className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700"
                    >
                      Move to Round 2
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default function AIInterviewsPage() {
  return (
    <RoleGuard allowedRole="recruiter">
      <Suspense
        fallback={
          <div className="mx-auto flex min-h-[320px] max-w-7xl items-center justify-center">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
          </div>
        }
      >
        <AIInterviewsContent />
      </Suspense>
    </RoleGuard>
  );
}
