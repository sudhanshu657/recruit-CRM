"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import {
  clarifyAIInterviewQuestion,
  endAIInterviewRoom,
  fetchAIInterviewRoom,
  startAIInterviewRoom,
  submitAIInterviewAnswer,
} from "@/lib/api";
import type { AIInterviewRoomOut } from "@/types/resume";

function formatTimer(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function AIInterviewRoomPage() {
  const params = useParams<{ sessionId: string }>();
  const sessionId = decodeURIComponent(params.sessionId || "");

  const [room, setRoom] = useState<AIInterviewRoomOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [sending, setSending] = useState(false);
  const [clarifying, setClarifying] = useState(false);
  const [ending, setEnding] = useState(false);
  const [answer, setAnswer] = useState("");

  // Media & voice controls
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [camOn, setCamOn] = useState(true);
  const [micOn, setMicOn] = useState(true);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [camAvailable, setCamAvailable] = useState(false);
  const [botSpeaking, setBotSpeaking] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(20 * 60);

  const transcriptBottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!sessionId) return;
    let active = true;
    fetchAIInterviewRoom(sessionId)
      .then((data) => {
        if (!active) return;
        setRoom(data);
        setSecondsLeft((data.duration_minutes || 20) * 60);
        setError(null);
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Unable to load AI interview room."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sessionId]);

  // Countdown timer when session is active
  useEffect(() => {
    if (room?.status !== "in_progress") return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [room?.status]);

  // Request webcam/mic when entering active interview
  useEffect(() => {
    if (room?.status !== "in_progress") return;
    let cancelled = false;

    async function initMedia() {
      if (!navigator.mediaDevices?.getUserMedia) return;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        setCamAvailable(true);
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      } catch {
        setCamAvailable(false);
      }
    }

    initMedia();
    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [room?.status]);

  // Sync cam/mic track enabled state
  useEffect(() => {
    const stream = streamRef.current;
    if (!stream) return;
    stream.getVideoTracks().forEach((t) => {
      t.enabled = camOn;
    });
    stream.getAudioTracks().forEach((t) => {
      t.enabled = micOn;
    });
  }, [camOn, micOn]);

  // Auto-scroll live transcript
  useEffect(() => {
    transcriptBottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [room?.messages.length]);

  const speakText = (text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window) || !speakerOn) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.rate = 1.0;
      utter.onstart = () => setBotSpeaking(true);
      utter.onend = () => setBotSpeaking(false);
      utter.onerror = () => setBotSpeaking(false);
      window.speechSynthesis.speak(utter);
    } catch {
      setBotSpeaking(false);
    }
  };

  const handleStart = async () => {
    if (!room) return;
    setStarting(true);
    setError(null);
    try {
      const updated = await startAIInterviewRoom(room.id);
      setRoom(updated);
      if (updated.current_question_prompt) {
        speakText(updated.current_question_prompt);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to start interview.");
    } finally {
      setStarting(false);
    }
  };

  const handleNextQuestion = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!room || sending) return;
    if (!answer.trim()) {
      setError("Please enter or dictate your response before moving to the next question.");
      return;
    }
    setSending(true);
    setError(null);
    try {
      const updated = await submitAIInterviewAnswer(room.id, answer.trim());
      setRoom(updated);
      setAnswer("");
      if (updated.current_question_prompt) {
        speakText(updated.current_question_prompt);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit response.");
    } finally {
      setSending(false);
    }
  };

  const handleClarify = async () => {
    if (!room || clarifying) return;
    setClarifying(true);
    setError(null);
    try {
      const updated = await clarifyAIInterviewQuestion(room.id);
      setRoom(updated);
      const lastBot = [...updated.messages].reverse().find((m) => m.sender === "bot");
      if (lastBot) speakText(lastBot.content);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to clarify question.");
    } finally {
      setClarifying(false);
    }
  };

  const handleEndInterview = async () => {
    if (!room || ending) return;
    setEnding(true);
    setError(null);
    try {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
      const updated = await endAIInterviewRoom(room.id);
      setRoom(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to end interview.");
    } finally {
      setEnding(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto flex min-h-[460px] max-w-6xl items-center justify-center px-4">
        <div className="flex items-center gap-3 text-sm font-medium text-slate-500">
          <span className="h-5 w-5 animate-spin rounded-full border-2 border-indigo-600 border-t-transparent" />
          Preparing AI Interview Room...
        </div>
      </div>
    );
  }

  if (error && !room) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-12">
        <div className="rounded-3xl border border-rose-200 bg-rose-50 p-8 text-center">
          <h1 className="text-xl font-extrabold text-rose-900">
            Interview Session Unavailable
          </h1>
          <p className="mt-2 text-sm text-rose-700">{error}</p>
          <Link
            href="/candidate-portal/ai-interviews"
            className="mt-5 inline-flex rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white"
          >
            Back to My Interviews
          </Link>
        </div>
      </main>
    );
  }

  if (!room) return null;

  const currentQuestionNum = Math.min(
    room.current_question_index + (room.status === "in_progress" ? 1 : 0),
    Math.max(1, room.total_questions)
  );
  const progressPct =
    room.total_questions > 0
      ? Math.min(100, Math.round((currentQuestionNum / room.total_questions) * 100))
      : 0;
  const isLastQuestion = currentQuestionNum >= room.total_questions;

  return (
    <div className="min-h-screen bg-[#f6f7fb]">
      {/* Top Figma Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex flex-wrap items-center gap-4">
            <BrandLogo href="/candidate-portal/ai-interviews" variant="dark" />
            <div className="hidden h-7 w-px bg-slate-200 sm:block" />
            <div>
              <h1 className="text-sm font-extrabold text-slate-900 sm:text-base">
                {room.job_title} — AI Interview
              </h1>
              <div className="mt-0.5 flex items-center gap-2.5">
                <span className="text-xs font-medium text-slate-500">
                  {room.status === "completed"
                    ? "Session Completed"
                    : `Question ${currentQuestionNum} of ${room.total_questions}`}
                </span>
                <div className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-200">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-all"
                    style={{
                      width: `${room.status === "completed" ? 100 : progressPct}%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {room.status === "in_progress" && (
              <>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700">
                  <span className="h-2 w-2 rounded-full bg-emerald-500" />
                  Live Interview Session
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700">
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
                      d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"
                    />
                  </svg>
                  {formatTimer(secondsLeft)} remaining
                </span>
                <button
                  type="button"
                  disabled={ending}
                  onClick={handleEndInterview}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-rose-300 bg-white px-3.5 py-1.5 text-xs font-bold text-rose-600 transition hover:bg-rose-50 disabled:opacity-50"
                >
                  {ending ? "Ending..." : "End Interview"}
                </button>
              </>
            )}
            {room.status !== "in_progress" && (
              <Link
                href="/candidate-portal/ai-interviews"
                className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                ← My Interviews
              </Link>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {error && (
          <div className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800">
            {error}
          </div>
        )}

        {/* Pre-Start Screen */}
        {room.status === "invited" && (
          <section className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-xs">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
              <svg
                className="h-8 w-8"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z"
                />
              </svg>
            </div>
            <h2 className="mt-4 text-2xl font-extrabold text-slate-900">
              Ready to join your AI Interview?
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              Position: <span className="font-semibold text-slate-900">{room.job_title}</span> ·{" "}
              {room.total_questions} questions · {room.duration_minutes} minutes ·{" "}
              {room.difficulty}
            </p>
            <p className="mt-2 text-xs text-slate-500">
              Your webcam and microphone will be requested for a realistic live interview experience. You can also type your responses in the live transcript panel at any time.
            </p>
            <button
              type="button"
              disabled={starting}
              onClick={handleStart}
              className="mt-6 inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-6 py-3 text-sm font-bold text-white shadow-md shadow-indigo-200 transition hover:bg-indigo-700 disabled:opacity-50"
            >
              {starting ? "Joining Interview..." : "Start Live AI Interview →"}
            </button>
          </section>
        )}

        {/* Active 2-Column Live Interview Stage matching Figma */}
        {room.status === "in_progress" && (
          <div className="grid gap-6 lg:grid-cols-12">
            {/* Left Column: Video Stage + AI Waveform Bar */}
            <div className="space-y-4 lg:col-span-7">
              {/* Dark Video Card */}
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-3xl bg-[#0d1526] shadow-md">
                {/* Live Recording Pill */}
                <div className="absolute left-4 top-4 z-10 inline-flex items-center gap-2 rounded-full bg-slate-900/75 px-3 py-1 text-xs font-semibold text-white backdrop-blur">
                  <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />
                  Live · Recording
                </div>

                {/* Webcam Feed or Avatar Fallback */}
                {camAvailable && camOn ? (
                  <video
                    ref={videoRef}
                    autoPlay
                    muted
                    playsInline
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-900 via-[#131d36] to-slate-950 text-white">
                    <div className="flex h-24 w-24 items-center justify-center rounded-full bg-indigo-600/30 text-3xl font-extrabold text-indigo-200 ring-2 ring-indigo-400/40">
                      {room.candidate_name
                        .split(/\s+/)
                        .map((p) => p[0])
                        .join("")
                        .slice(0, 2)
                        .toUpperCase()}
                    </div>
                    <p className="mt-3 text-sm font-semibold text-slate-300">
                      {camOn ? "Camera preview ready" : "Camera turned off"}
                    </p>
                  </div>
                )}

                {/* Candidate Name Tag */}
                <div className="absolute bottom-4 left-4 z-10 rounded-lg bg-slate-900/75 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur">
                  {room.candidate_name} (Candidate)
                </div>

                {/* Floating Control Dock */}
                <div className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2 rounded-2xl bg-white/90 px-3 py-2 shadow-xl backdrop-blur-md">
                  <button
                    type="button"
                    onClick={() => setMicOn((prev) => !prev)}
                    title={micOn ? "Mute microphone" : "Unmute microphone"}
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                      micOn
                        ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                        : "border-rose-200 bg-rose-50 text-rose-600"
                    }`}
                  >
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
                    </svg>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCamOn((prev) => !prev)}
                    title={camOn ? "Turn camera off" : "Turn camera on"}
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                      camOn
                        ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                        : "border-rose-200 bg-rose-50 text-rose-600"
                    }`}
                  >
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                    </svg>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSpeakerOn((prev) => !prev)}
                    title={speakerOn ? "Mute AI voice" : "Unmute AI voice"}
                    className={`flex h-9 w-9 items-center justify-center rounded-xl border transition ${
                      speakerOn
                        ? "border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                        : "border-amber-200 bg-amber-50 text-amber-700"
                    }`}
                  >
                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" />
                    </svg>
                  </button>
                </div>
              </div>

              {/* AI Interviewer Waveform Status Card */}
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-2xs">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-200 bg-indigo-50 text-indigo-600">
                    <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9.75 17L9 20l-1 1h8l-1-1-.75-3M3 13h18M5 17h14a2 2 0 002-2V5a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                  </div>
                  <span className="text-sm font-bold text-slate-900">
                    Recruit AI
                  </span>
                </div>

                <div className="flex flex-col items-center">
                  <div className="flex h-7 items-center gap-1">
                    {[12, 22, 16, 28, 18, 26, 14, 24, 20, 14, 22, 10].map((h, i) => (
                      <span
                        key={i}
                        className={`w-1 rounded-full bg-indigo-500 transition-all ${
                          botSpeaking || sending ? "animate-pulse" : "opacity-60"
                        }`}
                        style={{ height: `${h}px` }}
                      />
                    ))}
                  </div>
                  <p className="mt-1 text-xs font-medium text-slate-500">
                    {sending
                      ? "AI Interviewer: Evaluating..."
                      : botSpeaking
                      ? "AI Interviewer: Speaking..."
                      : "AI Interviewer: Listening..."}
                  </p>
                </div>

                <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-200 bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
                  <span className="h-2 w-2 rounded-full bg-indigo-600" />
                  AI Active
                </span>
              </div>
            </div>

            {/* Right Column: Current Question + Live Transcript + Response */}
            <div className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-6 shadow-2xs lg:col-span-5">
              <div className="space-y-4">
                {/* Current Question Header */}
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-slate-900">
                    Current Question
                  </h2>
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-600">
                    {room.current_question_topic || "Technical"}
                  </span>
                </div>

                {/* Segmented Question Progress */}
                <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${Math.max(1, room.total_questions)}, minmax(0, 1fr))` }}>
                  {Array.from({ length: Math.max(1, room.total_questions) }).map((_, idx) => (
                    <div
                      key={idx}
                      className={`h-1.5 rounded-full transition-all ${
                        idx < currentQuestionNum ? "bg-indigo-600" : "bg-slate-200"
                      }`}
                    />
                  ))}
                </div>

                {/* Question Card */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4">
                  <p className="text-base font-semibold leading-relaxed text-slate-900">
                    {room.current_question_prompt ||
                      "Please share your response in the transcript below."}
                  </p>
                </div>

                {/* Live Transcript */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900">
                      Live Transcript
                    </span>
                    <span className="text-[11px] font-medium text-slate-400">
                      Auto-scrolling
                    </span>
                  </div>

                  <div className="max-h-52 space-y-3 overflow-y-auto rounded-2xl border border-slate-200 bg-slate-50/40 p-3.5">
                    {room.messages.map((m) => (
                      <div key={m.id} className="space-y-0.5 text-xs">
                        <p
                          className={`font-bold ${
                            m.sender === "bot" ? "text-slate-900" : "text-indigo-700"
                          }`}
                        >
                          {m.sender === "bot" ? "Recruit AI (AI)" : "You (Candidate)"}
                        </p>
                        <p className="whitespace-pre-wrap leading-relaxed text-slate-600">
                          {m.content}
                        </p>
                      </div>
                    ))}
                    <div ref={transcriptBottomRef} />
                  </div>
                </div>

                {/* Candidate Response Input */}
                <form onSubmit={handleNextQuestion} className="space-y-2">
                  <textarea
                    rows={3}
                    value={answer}
                    onChange={(e) => setAnswer(e.target.value)}
                    onKeyDown={(e) => {
                      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
                        e.preventDefault();
                        handleNextQuestion();
                      }
                    }}
                    placeholder="Type your answer here..."
                    className="w-full rounded-2xl border border-slate-200 px-3.5 py-2.5 text-xs text-slate-800 focus:border-indigo-400 focus:outline-none"
                  />

                  <button
                    type="submit"
                    disabled={sending || !answer.trim()}
                    className="w-full rounded-xl bg-indigo-600 px-5 py-3 text-sm font-bold text-white shadow-md shadow-indigo-200 transition hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {sending
                      ? "Submitting..."
                      : isLastQuestion
                      ? "Finish & Submit Interview →"
                      : "Next Question →"}
                  </button>
                </form>

                <div className="text-center">
                  <button
                    type="button"
                    disabled={clarifying}
                    onClick={handleClarify}
                    className="text-xs font-semibold text-slate-500 transition hover:text-indigo-600 disabled:opacity-50"
                  >
                    {clarifying ? "Clarifying..." : "Request to Clarify Question"}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Completed Screen */}
        {room.status === "completed" && (
          <section className="mx-auto max-w-3xl space-y-6 rounded-3xl border border-slate-200 bg-white p-8 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-5">
              <div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-bold text-emerald-700">
                  Interview Completed
                </span>
                <h2 className="mt-2 text-2xl font-extrabold text-slate-900">
                  Thank you, {room.candidate_name}!
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {room.job_title} · AI Interview Evaluation Summary
                </p>
              </div>
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50 px-5 py-3 text-center">
                <p className="text-[11px] font-bold uppercase text-indigo-700">
                  AI Score
                </p>
                <p className="text-2xl font-extrabold text-indigo-700">
                  {room.ai_interview_score ?? "—"} / 100
                </p>
              </div>
            </div>

            {room.evaluation && (
              <div className="space-y-4">
                <p className="text-sm leading-relaxed text-slate-700">
                  {room.evaluation.summary}
                </p>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                    <p className="text-[11px] font-bold uppercase text-slate-500">Technical</p>
                    <p className="mt-1 text-lg font-extrabold text-slate-900">
                      {room.evaluation.technical_score} / 100
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                    <p className="text-[11px] font-bold uppercase text-slate-500">Communication</p>
                    <p className="mt-1 text-lg font-extrabold text-slate-900">
                      {room.evaluation.communication_score} / 100
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                    <p className="text-[11px] font-bold uppercase text-slate-500">Problem Solving</p>
                    <p className="mt-1 text-lg font-extrabold text-slate-900">
                      {room.evaluation.problem_solving_score} / 100
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div className="flex justify-end border-t border-slate-100 pt-4">
              <Link
                href="/candidate-portal/ai-interviews"
                className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-indigo-700"
              >
                Back to My Interviews →
              </Link>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
