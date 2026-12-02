"use client";

import { useEffect, useRef, useState } from "react";
import { applyToJob } from "@/lib/api";
import type { ApplicationOut, JobPost } from "@/types/resume";

interface CandidateChatBotProps {
  jobs: JobPost[];
}

type ChatStep =
  | "select_job"
  | "full_name"
  | "email"
  | "phone"
  | "experience"
  | "location"
  | "portfolio"
  | "resume"
  | "cover_note"
  | "confirm"
  | "submitted";

interface ChatMessage {
  id: string;
  sender: "bot" | "user";
  text: string;
  jobChoices?: JobPost[];
  quickReplies?: string[];
  showResumePicker?: boolean;
  showConfirmButtons?: boolean;
  submittedApp?: ApplicationOut;
}

interface DraftApplication {
  job: JobPost | null;
  fullName: string;
  email: string;
  phone: string;
  experienceYears: number;
  location: string;
  portfolioUrl: string;
  resumeFile: File | null;
  coverNote: string;
}

const INITIAL_DRAFT: DraftApplication = {
  job: null,
  fullName: "",
  email: "",
  phone: "",
  experienceYears: 0,
  location: "",
  portfolioUrl: "",
  resumeFile: null,
  coverNote: "",
};

function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

export function CandidateChatBot({ jobs }: CandidateChatBotProps) {
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<ChatStep>("select_job");
  const [draft, setDraft] = useState<DraftApplication>(INITIAL_DRAFT);
  const [inputText, setInputText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const initializedRef = useRef(false);

  const buildWelcomeMessages = (jobList: JobPost[]): ChatMessage[] => {
    if (jobList.length === 0) {
      return [
        {
          id: makeId(),
          sender: "bot",
          text: "Hi! There are no open positions posted right now. Please check back shortly!",
        },
      ];
    }
    return [
      {
        id: makeId(),
        sender: "bot",
        text: "Hi there! I'm your Application Assistant. Tell me a few quick details right here in chat and I'll submit your job application for you.",
      },
      {
        id: makeId(),
        sender: "bot",
        text: "Which open role would you like to apply for?",
        jobChoices: jobList,
      },
    ];
  };

  useEffect(() => {
    if (!initializedRef.current && jobs.length > 0) {
      initializedRef.current = true;
      Promise.resolve().then(() => {
        setMessages(buildWelcomeMessages(jobs));
      });
    }
  }, [jobs]);

  useEffect(() => {
    if (open) {
      scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, open, submitting]);

  const pushMessages = (...next: ChatMessage[]) => {
    setMessages((prev) => [...prev, ...next]);
  };

  const resetChat = () => {
    setDraft(INITIAL_DRAFT);
    setStep("select_job");
    setInputText("");
    setSubmitting(false);
    setMessages(buildWelcomeMessages(jobs));
  };

  const handleSelectJob = (job: JobPost) => {
    if (step !== "select_job") return;
    setDraft((d) => ({ ...d, job }));
    setStep("full_name");
    pushMessages(
      {
        id: makeId(),
        sender: "user",
        text: `${job.title} (${job.department})`,
      },
      {
        id: makeId(),
        sender: "bot",
        text: `Great choice — ${job.title}! Let's get started. What is your full name?`,
      }
    );
  };

  const submitApplicationFromDraft = async (currentDraft: DraftApplication) => {
    if (!currentDraft.job || !currentDraft.resumeFile) return;
    setSubmitting(true);
    try {
      const res = await applyToJob({
        jobId: currentDraft.job.id,
        fullName: currentDraft.fullName,
        email: currentDraft.email,
        phone: currentDraft.phone,
        location: currentDraft.location,
        experienceYears: currentDraft.experienceYears,
        portfolioUrl: currentDraft.portfolioUrl,
        coverNote: currentDraft.coverNote,
        resumeFile: currentDraft.resumeFile,
      });
      setStep("submitted");
      pushMessages({
        id: makeId(),
        sender: "bot",
        text: `Your application for ${res.application.job_title} has been submitted! Reference ID: ${res.application.id}.`,
        submittedApp: res.application,
        quickReplies: ["Apply for Another Role"],
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Something went wrong while submitting.";
      pushMessages({
        id: makeId(),
        sender: "bot",
        text: `Oops, I couldn't submit that right now: ${msg}. Would you like to try submitting again?`,
        showConfirmButtons: true,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleResumeSelected = (file: File | null) => {
    if (!file || step !== "resume") return;
    const nextDraft = { ...draft, resumeFile: file };
    setDraft(nextDraft);
    setStep("cover_note");
    pushMessages(
      {
        id: makeId(),
        sender: "user",
        text: `Uploaded resume: ${file.name} (${(file.size / 1024).toFixed(1)} KB)`,
      },
      {
        id: makeId(),
        sender: "bot",
        text: "Got your resume! Lastly, would you like to add a short cover note highlighting why you're a good fit? (You can also skip this.)",
        quickReplies: ["Skip"],
      }
    );
  };

  const showConfirmationStep = (nextDraft: DraftApplication) => {
    setStep("confirm");
    const summaryLines = [
      `• Role: ${nextDraft.job?.title}`,
      `• Name: ${nextDraft.fullName}`,
      `• Email: ${nextDraft.email}`,
      `• Phone: ${nextDraft.phone}`,
      `• Experience: ${nextDraft.experienceYears} years`,
      `• Location: ${nextDraft.location || "Not provided"}`,
      `• Portfolio/LinkedIn: ${nextDraft.portfolioUrl || "Not provided"}`,
      `• Resume: ${nextDraft.resumeFile?.name}`,
      `• Cover Note: ${nextDraft.coverNote || "None"}`,
    ].join("\n");

    pushMessages({
      id: makeId(),
      sender: "bot",
      text: `Please review your application details:\n\n${summaryLines}\n\nReady for me to submit this now?`,
      showConfirmButtons: true,
    });
  };

  const processUserText = async (raw: string) => {
    const text = raw.trim();
    if (!text || submitting) return;

    if (text === "Apply for Another Role") {
      resetChat();
      return;
    }

    if (step === "select_job") {
      const match = jobs.find(
        (j) =>
          j.title.toLowerCase().includes(text.toLowerCase()) ||
          j.id.toLowerCase() === text.toLowerCase()
      );
      if (match) {
        handleSelectJob(match);
      } else {
        pushMessages(
          { id: makeId(), sender: "user", text },
          {
            id: makeId(),
            sender: "bot",
            text: "I couldn't match that job name. Please click one of the open roles below:",
            jobChoices: jobs,
          }
        );
      }
      return;
    }

    if (step === "full_name") {
      if (text.length < 2) {
        pushMessages(
          { id: makeId(), sender: "user", text },
          {
            id: makeId(),
            sender: "bot",
            text: "Please enter your full name (at least 2 characters).",
          }
        );
        return;
      }
      setDraft((d) => ({ ...d, fullName: text }));
      setStep("email");
      pushMessages(
        { id: makeId(), sender: "user", text },
        {
          id: makeId(),
          sender: "bot",
          text: `Nice to meet you, ${text}! What is your email address?`,
        }
      );
      return;
    }

    if (step === "email") {
      const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text);
      if (!validEmail) {
        pushMessages(
          { id: makeId(), sender: "user", text },
          {
            id: makeId(),
            sender: "bot",
            text: "That doesn't look like a valid email address. Could you re-enter it (e.g., name@example.com)?",
          }
        );
        return;
      }
      setDraft((d) => ({ ...d, email: text }));
      setStep("phone");
      pushMessages(
        { id: makeId(), sender: "user", text },
        {
          id: makeId(),
          sender: "bot",
          text: "Thanks! What is your phone number?",
        }
      );
      return;
    }

    if (step === "phone") {
      const digits = text.replace(/\D/g, "");
      if (digits.length < 7) {
        pushMessages(
          { id: makeId(), sender: "user", text },
          {
            id: makeId(),
            sender: "bot",
            text: "Please enter a valid phone number (at least 7 digits).",
          }
        );
        return;
      }
      setDraft((d) => ({ ...d, phone: text }));
      setStep("experience");
      pushMessages(
        { id: makeId(), sender: "user", text },
        {
          id: makeId(),
          sender: "bot",
          text: "How many total years of relevant experience do you have? (e.g., 0, 1.5, 3)",
          quickReplies: ["0", "1", "2", "3", "5+"],
        }
      );
      return;
    }

    if (step === "experience") {
      const numMatch = text.match(/\d+(?:\.\d+)?/);
      if (!numMatch) {
        pushMessages(
          { id: makeId(), sender: "user", text },
          {
            id: makeId(),
            sender: "bot",
            text: "Please enter a number for years of experience (like 0, 2, or 4.5).",
            quickReplies: ["0", "1", "2", "3", "5+"],
          }
        );
        return;
      }
      const years = Math.min(50, Math.max(0, parseFloat(numMatch[0])));
      setDraft((d) => ({ ...d, experienceYears: years }));
      setStep("location");
      pushMessages(
        { id: makeId(), sender: "user", text },
        {
          id: makeId(),
          sender: "bot",
          text: "What city or location are you currently based in?",
          quickReplies: ["Skip"],
        }
      );
      return;
    }

    if (step === "location") {
      const val = text.toLowerCase() === "skip" ? "" : text;
      setDraft((d) => ({ ...d, location: val }));
      setStep("portfolio");
      pushMessages(
        { id: makeId(), sender: "user", text },
        {
          id: makeId(),
          sender: "bot",
          text: "Share your LinkedIn, GitHub, or portfolio link (or click Skip).",
          quickReplies: ["Skip"],
        }
      );
      return;
    }

    if (step === "portfolio") {
      const isSkip = text.toLowerCase() === "skip";
      const normalizedUrl =
        !isSkip && !/^https?:\/\//i.test(text) ? `https://${text}` : isSkip ? "" : text;
      setDraft((d) => ({ ...d, portfolioUrl: normalizedUrl }));
      setStep("resume");
      pushMessages(
        { id: makeId(), sender: "user", text },
        {
          id: makeId(),
          sender: "bot",
          text: "Now please upload your resume (PDF, Word .docx, PNG/JPG, or TXT) using the button below.",
          showResumePicker: true,
        }
      );
      return;
    }

    if (step === "resume") {
      pushMessages(
        { id: makeId(), sender: "user", text },
        {
          id: makeId(),
          sender: "bot",
          text: "Please attach your resume file using the Upload Resume button below.",
          showResumePicker: true,
        }
      );
      return;
    }

    if (step === "cover_note") {
      const note = text.toLowerCase() === "skip" ? "" : text;
      const nextDraft = { ...draft, coverNote: note };
      setDraft(nextDraft);
      pushMessages({ id: makeId(), sender: "user", text });
      showConfirmationStep(nextDraft);
      return;
    }

    if (step === "confirm") {
      const low = text.toLowerCase();
      pushMessages({ id: makeId(), sender: "user", text });
      if (low === "yes" || low === "submit" || low === "confirm") {
        await submitApplicationFromDraft(draft);
      } else if (low === "start over" || low === "restart" || low === "cancel") {
        resetChat();
      } else {
        pushMessages({
          id: makeId(),
          sender: "bot",
          text: "Click 'Confirm & Submit' below to send your application, or 'Start Over' to edit.",
          showConfirmButtons: true,
        });
      }
    }
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = inputText;
    setInputText("");
    await processUserText(val);
  };

  return (
    <>
      {/* Hidden shared file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,.webp,.docx,.txt,.md"
        className="hidden"
        onChange={(e) => {
          const chosen = e.target.files?.[0] || null;
          e.target.value = "";
          handleResumeSelected(chosen);
        }}
      />

      {/* Chat Window */}
      {open && (
        <section
          aria-label="Application Assistant Chatbot"
          className="fixed right-4 bottom-20 z-50 flex h-[540px] max-h-[80vh] w-[calc(100vw-2rem)] max-w-md flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl sm:right-6 sm:bottom-24"
        >
          {/* Header */}
          <div className="flex items-center justify-between bg-gradient-to-r from-indigo-600 to-violet-600 px-5 py-3.5 text-white">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20">
                <svg
                  className="h-5 w-5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M8 10h.01M12 10h.01M16 10h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
                  />
                </svg>
              </div>
              <div>
                <h3 className="text-sm font-bold leading-tight">
                  Application Assistant
                </h3>
                <p className="text-[11px] text-indigo-100">
                  Apply to any role through chat
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={resetChat}
                className="rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-semibold hover:bg-white/25"
                title="Restart conversation"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg bg-white/15 px-2 py-1 text-sm font-bold hover:bg-white/25"
                aria-label="Close chat"
              >
                ×
              </button>
            </div>
          </div>

          {/* Messages Area */}
          <div className="flex-1 space-y-3 overflow-y-auto bg-slate-50 p-4">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  msg.sender === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[85%] whitespace-pre-line rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-2xs ${
                    msg.sender === "user"
                      ? "rounded-br-sm bg-indigo-600 font-medium text-white"
                      : "rounded-bl-sm border border-slate-200 bg-white text-slate-800"
                  }`}
                >
                  {msg.text}
                </div>

                {/* Job Selection Quick Cards */}
                {msg.jobChoices && step === "select_job" && (
                  <div className="mt-2 flex w-full max-w-[92%] flex-col gap-1.5">
                    {msg.jobChoices.map((job) => (
                      <button
                        key={job.id}
                        type="button"
                        onClick={() => handleSelectJob(job)}
                        className="flex items-center justify-between rounded-xl border border-indigo-200 bg-white px-3 py-2 text-left text-xs transition hover:border-indigo-500 hover:bg-indigo-50"
                      >
                        <div>
                          <span className="block font-bold text-slate-900">
                            {job.title}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            {job.department} · {job.location}
                          </span>
                        </div>
                        <span className="shrink-0 font-bold text-indigo-600">
                          Select →
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Quick Replies */}
                {msg.quickReplies && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {msg.quickReplies.map((reply) => (
                      <button
                        key={reply}
                        type="button"
                        onClick={() => processUserText(reply)}
                        className="rounded-full border border-indigo-200 bg-white px-3 py-1 text-xs font-semibold text-indigo-700 transition hover:bg-indigo-600 hover:text-white"
                      >
                        {reply}
                      </button>
                    ))}
                  </div>
                )}

                {/* Resume Upload Button inside Chat */}
                {msg.showResumePicker && step === "resume" && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-2 inline-flex items-center gap-2 rounded-xl border border-dashed border-indigo-400 bg-indigo-50 px-4 py-2.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-100"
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
                        d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5-5m0 0l5 5m-5-5v12"
                      />
                    </svg>
                    Upload Resume File (PDF / DOCX / Image)
                  </button>
                )}

                {/* Final Confirm / Restart Buttons */}
                {msg.showConfirmButtons && step === "confirm" && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => submitApplicationFromDraft(draft)}
                      className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-emerald-700 disabled:opacity-60"
                    >
                      {submitting ? "Submitting..." : "Confirm & Submit"}
                    </button>
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={resetChat}
                      className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      Start Over
                    </button>
                  </div>
                )}
              </div>
            ))}

            {submitting && (
              <div className="flex items-start">
                <div className="rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-500">
                  Submitting your application...
                </div>
              </div>
            )}
            <div ref={scrollEndRef} />
          </div>

          {/* Input Bar */}
          <form
            onSubmit={handleFormSubmit}
            className="flex items-center gap-2 border-t border-slate-200 bg-white px-3 py-2.5"
          >
            {step === "resume" && (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-xl border border-slate-200 bg-slate-50 p-2 text-slate-600 hover:bg-indigo-50 hover:text-indigo-700"
                title="Attach resume file"
                aria-label="Attach resume file"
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
                    d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13"
                  />
                </svg>
              </button>
            )}
            <input
              type="text"
              value={inputText}
              disabled={submitting || jobs.length === 0}
              onChange={(e) => setInputText(e.target.value)}
              placeholder={
                step === "resume"
                  ? "Click Upload Resume button..."
                  : step === "submitted"
                  ? "Click Apply for Another Role above..."
                  : "Type your answer..."
              }
              className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
            />
            <button
              type="submit"
              disabled={!inputText.trim() || submitting}
              className="rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-indigo-700 disabled:opacity-40"
            >
              Send
            </button>
          </form>
        </section>
      )}

      {/* Floating Bottom-Right Chatbot Launcher Button */}
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="fixed right-5 bottom-5 z-50 inline-flex items-center gap-2.5 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-300 transition hover:scale-105 hover:shadow-xl sm:right-6 sm:bottom-6"
        aria-label="Open Application Chatbot"
      >
        <svg
          className="h-5 w-5"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M8 10h.01M12 10h.01M16 10h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"
          />
        </svg>
        <span className="hidden sm:inline">
          {open ? "Close Chat" : "Apply via Chat"}
        </span>
      </button>
    </>
  );
}
