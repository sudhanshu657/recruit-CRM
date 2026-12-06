"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { RoleGuard } from "@/components/RoleGuard";
import { useAuth } from "@/context/AuthContext";
import {
  fetchEmailSettings,
  sendTestEmail,
  updateEmailSettings,
} from "@/lib/api";
import type { EmailSettingsOut } from "@/types/resume";

function SettingsContent() {
  const { user } = useAuth();
  const [settings, setSettings] = useState<EmailSettingsOut | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testEmail, setTestEmail] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const resolvedTestEmail = testEmail ?? user?.email ?? "";

  useEffect(() => {
    let active = true;
    fetchEmailSettings()
      .then((data) => {
        if (active) setSettings(data);
      })
      .catch((err) => {
        if (active) {
          setFeedback({
            type: "error",
            text:
              err instanceof Error
                ? err.message
                : "Could not load email settings.",
          });
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleToggleEmail = async () => {
    if (!settings || saving) return;
    const nextValue = !settings.email_enabled;
    setSaving(true);
    setFeedback(null);
    try {
      const updated = await updateEmailSettings(nextValue);
      setSettings(updated);
      setFeedback({
        type: "success",
        text: updated.email_enabled
          ? "Email notifications enabled. Configured templates will now send automatically."
          : "Email notifications disabled. No emails will be sent.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Failed to update email settings.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async () => {
    if (testing) return;
    setTesting(true);
    setFeedback(null);
    try {
      const res = await sendTestEmail(resolvedTestEmail.trim() || undefined);
      if (res.sent) {
        setFeedback({
          type: "success",
          text: `Test email sent to ${resolvedTestEmail.trim() || user?.email}!`,
        });
      } else {
        setFeedback({
          type: "error",
          text: res.detail || "Test email could not be sent.",
        });
      }
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error ? err.message : "Failed to send test email.",
      });
    } finally {
      setTesting(false);
    }
  };

  return (
    <main className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            Recruiter Settings
          </p>
          <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
            Email &amp; Notification Configuration
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Control whether automated emails are active across Recruit AI and
            verify your SMTP connection.
          </p>
        </div>
        <Link
          href="/jobs"
          className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          ← Back to Workspace
        </Link>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl border px-4 py-3 text-xs font-semibold ${feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
            }`}
        >
          {feedback.text}
        </div>
      )}

      {loading ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 shadow-sm">
          Loading email settings...
        </div>
      ) : (
        <>
          {/* Master Email Toggle Card */}
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="max-w-xl">
                <div className="flex items-center gap-2.5">
                  <h2 className="text-base font-extrabold text-slate-900">
                    Enable Email Notifications
                  </h2>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${settings?.email_enabled
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-600"
                      }`}
                  >
                    {settings?.email_enabled ? "Enabled" : "Disabled"}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  When enabled, Recruit AI automatically sends transactional
                  emails for the templates below. Turn this off anytime to
                  silence all outgoing product emails.
                </p>
              </div>

              <button
                type="button"
                role="switch"
                aria-checked={Boolean(settings?.email_enabled)}
                disabled={saving}
                onClick={() => void handleToggleEmail()}
                className={`relative inline-flex h-8 w-14 shrink-0 cursor-pointer items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-indigo-400 disabled:opacity-50 ${settings?.email_enabled ? "bg-emerald-600" : "bg-slate-300"
                  }`}
              >
                <span
                  className={`inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform ${settings?.email_enabled ? "translate-x-7" : "translate-x-1"
                    }`}
                />
              </button>
            </div>
          </section>

          {/* Active Email Templates */}
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="text-base font-extrabold text-slate-900">
              Configured Mail Templates
            </h2>


            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-indigo-100 bg-indigo-50/40 p-4">
                <span className="inline-flex rounded-md bg-indigo-100 px-2 py-0.5 text-[10px] font-bold uppercase text-indigo-700">
                  Recruiter Email
                </span>
                <h3 className="mt-2 text-sm font-bold text-slate-900">
                  New Job Posted Confirmation
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Sent to the recruiter&apos;s email whenever a new job post is
                  published in the portal.
                </p>
              </div>

              <div className="rounded-2xl border border-emerald-100 bg-emerald-50/40 p-4">
                <span className="inline-flex rounded-md bg-emerald-100 px-2 py-0.5 text-[10px] font-bold uppercase text-emerald-700">
                  Candidate Email
                </span>
                <h3 className="mt-2 text-sm font-bold text-slate-900">
                  Job Application Received
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Sent automatically to the candidate&apos;s email right after
                  they submit an application.
                </p>
              </div>

              <div className="rounded-2xl border border-sky-100 bg-sky-50/40 p-4">
                <span className="inline-flex rounded-md bg-sky-100 px-2 py-0.5 text-[10px] font-bold uppercase text-sky-700">
                  Pipeline · Shortlisted
                </span>
                <h3 className="mt-2 text-sm font-bold text-slate-900">
                  Shortlisted &amp; First Round Details
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Sent when a candidate is proceeded into the hiring pipeline,
                  sharing their first round and next steps.
                </p>
              </div>

              <div className="rounded-2xl border border-violet-100 bg-violet-50/40 p-4">
                <span className="inline-flex rounded-md bg-violet-100 px-2 py-0.5 text-[10px] font-bold uppercase text-violet-700">
                  Pipeline · Round Shifted
                </span>
                <h3 className="mt-2 text-sm font-bold text-slate-900">
                  Congratulations &amp; Next Round Update
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Sent whenever a candidate advances to a new round or is
                  selected/hired.
                </p>
              </div>

              <div className="rounded-2xl border border-amber-100 bg-amber-50/40 p-4">
                <span className="inline-flex rounded-md bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-800">
                  Pipeline · Not Selected
                </span>
                <h3 className="mt-2 text-sm font-bold text-slate-900">
                  Respectful Rejection &amp; Motivational Note
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Sent when a candidate is moved to Rejected—thanking them,
                  encouraging them not to take it personally, and welcoming
                  future applications.
                </p>
              </div>

              <div className="rounded-2xl border border-teal-100 bg-teal-50/40 p-4">
                <span className="inline-flex rounded-md bg-teal-100 px-2 py-0.5 text-[10px] font-bold uppercase text-teal-800">
                  Pipeline · Interview Invite
                </span>
                <h3 className="mt-2 text-sm font-bold text-slate-900">
                  Interview Scheduled &amp; Meeting Link
                </h3>
                <p className="mt-1 text-xs text-slate-600">
                  Sent when you click Schedule &amp; Send on any pipeline card—sharing
                  the date, time, interviewer, and meeting link.
                </p>
              </div>
            </div>
          </section>

          {/* SMTP Status & Test Email */}
          <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-slate-900">
                SMTP Server Status &amp; Test
              </h2>
              <span
                className={`rounded-full border px-3 py-0.5 text-xs font-bold ${settings?.smtp_configured
                    ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                    : "border-amber-200 bg-amber-50 text-amber-800"
                  }`}
              >
                {settings?.smtp_configured
                  ? `Connected (${settings.smtp_host}:${settings.smtp_port})`
                  : "SMTP Not Configured"}
              </span>
            </div>

            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
              <input
                type="email"
                value={resolvedTestEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                placeholder="Recipient email for test..."
                className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-medium text-slate-900 focus:border-indigo-400 focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                disabled={testing || !settings?.email_enabled}
                onClick={() => void handleSendTest()}
                className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm shadow-indigo-200 transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {testing ? "Sending Test..." : "Send Test Email"}
              </button>
            </div>

            {!settings?.smtp_configured && (
              <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-xs leading-relaxed text-amber-950">
                <p className="font-bold">How to configure SMTP in backend/.env:</p>
                <pre className="mt-2 overflow-x-auto rounded-xl bg-white/90 p-3 font-mono text-[11px] text-slate-800">
                  {`SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASSWORD=your-16-char-app-password
SMTP_FROM_EMAIL=your-email@gmail.com
SMTP_FROM_NAME=Recruit AI
SMTP_USE_TLS=true`}
                </pre>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}

export default function SettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-4xl px-4 py-12 text-center text-sm text-slate-500">
          Loading settings...
        </div>
      }
    >
      <RoleGuard allowedRole="recruiter">
        <SettingsContent />
      </RoleGuard>
    </Suspense>
  );
}
