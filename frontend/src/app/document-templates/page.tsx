"use client";

import Link from "next/link";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { RoleGuard } from "@/components/RoleGuard";
import {
  deleteDocumentTemplate,
  fetchDocumentSystemKeys,
  fetchDocumentTemplates,
  fetchHiredCandidates,
  generateDocumentDownload,
  uploadDocumentTemplate,
} from "@/lib/api";
import type {
  DocumentSystemKey,
  DocumentTemplateOut,
  HiredCandidateOption,
} from "@/types/resume";

const CATEGORIES = [
  "Offer Letter",
  "Appointment Letter",
  "Internship Letter",
  "NDA / Agreement",
  "Experience Letter",
  "Other",
];

function DocumentTemplatesContent() {
  const [systemKeys, setSystemKeys] = useState<DocumentSystemKey[]>([]);
  const [templates, setTemplates] = useState<DocumentTemplateOut[]>([]);
  const [hiredCandidates, setHiredCandidates] = useState<HiredCandidateOption[]>(
    []
  );
  const [loading, setLoading] = useState(true);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Upload template state
  const [tplName, setTplName] = useState("");
  const [tplCategory, setTplCategory] = useState("Offer Letter");
  const [tplFile, setTplFile] = useState<File | null>(null);
  const [draggingFile, setDraggingFile] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Generate document state
  const [selectedTemplateId, setSelectedTemplateId] = useState("");
  const [selectedHiredId, setSelectedHiredId] = useState("");
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({
    company_name: "Recruit AI",
    offer_date: new Date().toLocaleDateString("en-US", {
      month: "short",
      day: "2-digit",
      year: "numeric",
    }),
  });
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchDocumentSystemKeys(),
      fetchDocumentTemplates(),
      fetchHiredCandidates(),
    ])
      .then(([keysData, tplData, hiredData]) => {
        if (!active) return;
        setSystemKeys(keysData);
        setTemplates(tplData);
        setHiredCandidates(hiredData);
        if (tplData.length > 0) {
          setSelectedTemplateId((prev) => prev || tplData[0].id);
        }
        if (hiredData.length > 0) {
          const first = hiredData[0];
          setSelectedHiredId((prev) => prev || first.pipeline_entry_id);
          setFieldValues((prev) => ({
            ...prev,
            candidate_name: prev.candidate_name || first.candidate_name,
            candidate_email: prev.candidate_email || first.email,
            candidate_phone: prev.candidate_phone || first.phone,
            job_title: prev.job_title || first.job_title,
            department: prev.department || first.department,
            location: prev.location || first.location,
            employment_type: prev.employment_type || first.employment_type,
          }));
        }
      })
      .catch((err) => {
        if (active) {
          setFeedback({
            type: "error",
            text:
              err instanceof Error
                ? err.message
                : "Could not load document templates.",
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

  const handleCopyToken = (token: string) => {
    if (typeof navigator !== "undefined" && navigator.clipboard) {
      navigator.clipboard.writeText(token).catch(() => undefined);
    }
    setCopiedKey(token);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  const handleSelectHiredCandidate = (entryId: string) => {
    setSelectedHiredId(entryId);
    const found = hiredCandidates.find((c) => c.pipeline_entry_id === entryId);
    if (!found) return;
    setFieldValues((prev) => ({
      ...prev,
      candidate_name: found.candidate_name,
      candidate_email: found.email,
      candidate_phone: found.phone,
      job_title: found.job_title,
      department: found.department,
      location: found.location,
      employment_type: found.employment_type,
    }));
  };

  const handleUploadTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tplName.trim() || !tplFile) {
      setFeedback({
        type: "error",
        text: "Please enter a template name and drop/select a .docx, .pdf, or .txt file.",
      });
      return;
    }
    setUploading(true);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append("name", tplName.trim());
      formData.append("category", tplCategory);
      formData.append("file", tplFile);
      const created = await uploadDocumentTemplate(formData);
      setTemplates((prev) => [created, ...prev]);
      setSelectedTemplateId(created.id);
      setTplName("");
      setTplFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setFeedback({
        type: "success",
        text: `Saved "${created.name}" (${created.detected_keys.length} system key(s) detected).`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error ? err.message : "Failed to upload template.",
      });
    } finally {
      setUploading(false);
    }
  };

  const handleDeleteTemplate = async (id: string, name: string) => {
    setFeedback(null);
    try {
      await deleteDocumentTemplate(id);
      setTemplates((prev) => {
        const next = prev.filter((t) => t.id !== id);
        if (selectedTemplateId === id) {
          setSelectedTemplateId(next[0]?.id || "");
        }
        return next;
      });
      setFeedback({ type: "success", text: `Deleted template "${name}".` });
    } catch (err) {
      setFeedback({
        type: "error",
        text: err instanceof Error ? err.message : "Failed to delete template.",
      });
    }
  };

  const activeTemplate = useMemo(
    () => templates.find((t) => t.id === selectedTemplateId) || null,
    [templates, selectedTemplateId]
  );

  // Merge system keys + any custom {{keys}} found inside the selected template
  const editableKeys = useMemo(() => {
    const map = new Map<string, string>();
    for (const sk of systemKeys) {
      map.set(sk.key, sk.label);
    }
    if (activeTemplate) {
      for (const k of activeTemplate.detected_keys) {
        if (!map.has(k)) {
          map.set(k, k.replace(/_/g, " "));
        }
      }
    }
    return Array.from(map.entries()).map(([key, label]) => ({ key, label }));
  }, [systemKeys, activeTemplate]);

  const previewText = useMemo(() => {
    if (!activeTemplate?.extracted_text) return "";
    return activeTemplate.extracted_text.replace(
      /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g,
      (full, key: string) => {
        const val = fieldValues[key];
        return val && val.trim() ? val : full;
      }
    );
  }, [activeTemplate, fieldValues]);

  const handleGenerate = async () => {
    if (!activeTemplate || generating) return;
    setGenerating(true);
    setFeedback(null);
    try {
      const candSlug = (fieldValues.candidate_name || "candidate")
        .trim()
        .replace(/\s+/g, "_");
      const tplSlug = activeTemplate.name.trim().replace(/\s+/g, "_");
      await generateDocumentDownload(
        activeTemplate.id,
        {
          pipeline_entry_id: selectedHiredId || null,
          values: fieldValues,
        },
        `${tplSlug}_${candSlug}.docx`
      );
      setFeedback({
        type: "success",
        text: `Generated "${activeTemplate.name}" for ${
          fieldValues.candidate_name || "candidate"
        }!`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error ? err.message : "Failed to generate document.",
      });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-indigo-600">
            Recruiter Document Studio
          </p>
          <h1 className="mt-1 text-2xl font-extrabold text-slate-900">
            Document Templates &amp; Auto-Fill Generator
          </h1>
          <p className="mt-1 text-xs text-slate-500">
            Upload your Offer Letter, Appointment Letter, or NDA (.docx / .pdf)
            with system keys, then auto-fill and download for any hired
            candidate.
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
          className={`rounded-2xl border px-4 py-3 text-xs font-semibold ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-700"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Predefined System Keys Reference */}
      <section className="rounded-3xl border border-indigo-100 bg-indigo-50/40 p-5 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-extrabold text-slate-900">
              Predefined System Keys (Click to Copy)
            </h2>
            <p className="mt-0.5 text-xs text-slate-600">
              Paste these placeholders into your Word (<code>.docx</code>) or{" "}
              <code>.pdf</code> template before uploading. They auto-fill from
              hired candidate &amp; job records.
            </p>
          </div>
          {copiedKey && (
            <span className="rounded-full bg-emerald-600 px-3 py-1 text-[11px] font-bold text-white">
              Copied {copiedKey}!
            </span>
          )}
        </div>

        <div className="mt-3.5 flex flex-wrap gap-2">
          {systemKeys.map((sk) => (
            <button
              key={sk.key}
              type="button"
              onClick={() => handleCopyToken(sk.token)}
              title={`Click to copy ${sk.token}`}
              className="group inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs transition hover:border-indigo-400 hover:bg-indigo-600 hover:text-white"
            >
              <span className="font-semibold text-slate-700 group-hover:text-white">
                {sk.label}:
              </span>
              <code className="font-mono text-[11px] font-bold text-indigo-700 group-hover:text-indigo-100">
                {sk.token}
              </code>
            </button>
          ))}
        </div>
      </section>

      {loading ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 shadow-sm">
          Loading document templates &amp; hired candidates...
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Left Column: Upload Template + Saved Templates */}
          <div className="space-y-6 lg:col-span-5">
            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="text-base font-extrabold text-slate-900">
                Upload New Template
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                <code>.docx</code> preserves your exact original Word layout &amp;
                tables. <code>.pdf</code> &amp; <code>.txt</code> are also
                supported.
              </p>

              <form onSubmit={handleUploadTemplate} className="mt-4 space-y-3.5">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Template Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    placeholder="e.g., Full-Time Offer Letter"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-medium text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    Category
                  </label>
                  <select
                    value={tplCategory}
                    onChange={(e) => setTplCategory(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500 focus:bg-white"
                  >
                    {CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDraggingFile(true);
                  }}
                  onDragLeave={() => setDraggingFile(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDraggingFile(false);
                    const dropped = e.dataTransfer.files?.[0];
                    if (dropped) setTplFile(dropped);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`cursor-pointer rounded-2xl border-2 border-dashed p-5 text-center transition ${
                    draggingFile
                      ? "border-indigo-500 bg-indigo-50"
                      : "border-slate-300 bg-slate-50/70 hover:border-indigo-400 hover:bg-indigo-50/30"
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".docx,.pdf,.txt,.md"
                    onChange={(e) => setTplFile(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                  <p className="text-xs font-bold text-slate-700">
                    {tplFile
                      ? `Selected: ${tplFile.name}`
                      : "Drop .docx or .pdf template here, or click to browse"}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Include keys like <code>{"{{candidate_name}}"}</code> and{" "}
                    <code>{"{{date_of_joining}}"}</code>
                  </p>
                </div>

                <button
                  type="submit"
                  disabled={uploading}
                  className="w-full rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm shadow-indigo-200 transition hover:bg-indigo-700 disabled:opacity-50"
                >
                  {uploading ? "Saving Template..." : "Save Document Template"}
                </button>
              </form>
            </section>

            {/* Saved Templates List */}
            <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-extrabold text-slate-900">
                  Saved Templates ({templates.length})
                </h2>
              </div>

              {templates.length === 0 ? (
                <p className="mt-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center text-xs text-slate-500">
                  No document templates uploaded yet.
                </p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {templates.map((tpl) => {
                    const active = tpl.id === selectedTemplateId;
                    return (
                      <div
                        key={tpl.id}
                        onClick={() => setSelectedTemplateId(tpl.id)}
                        className={`cursor-pointer rounded-2xl border p-3.5 transition ${
                          active
                            ? "border-indigo-500 bg-indigo-50/50 ring-2 ring-indigo-500/15"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-extrabold text-slate-900">
                                {tpl.name}
                              </span>
                              <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold uppercase text-slate-600">
                                .{tpl.file_type}
                              </span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-500">
                              {tpl.category} · {tpl.filename}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDeleteTemplate(tpl.id, tpl.name);
                            }}
                            title="Delete template"
                            className="rounded-lg px-2 py-1 text-xs font-bold text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            ×
                          </button>
                        </div>

                        {tpl.detected_keys.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1">
                            {tpl.detected_keys.map((k) => (
                              <span
                                key={k}
                                className="rounded-md border border-indigo-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-indigo-700"
                              >
                                {`{{${k}}}`}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>

          {/* Right Column: Auto-Fill & Generate for Hired Candidate */}
          <div className="lg:col-span-7">
            <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-base font-extrabold text-slate-900">
                Generate Document for Hired Candidate
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Select a template and a hired candidate—all matching system keys
                auto-fill instantly.
              </p>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    1. Select Template
                  </label>
                  <select
                    value={selectedTemplateId}
                    onChange={(e) => setSelectedTemplateId(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                  >
                    {templates.length === 0 && (
                      <option value="">No templates uploaded</option>
                    )}
                    {templates.map((tpl) => (
                      <option key={tpl.id} value={tpl.id}>
                        {tpl.name} ({tpl.category})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-slate-600">
                    2. Select Hired Candidate
                  </label>
                  <select
                    value={selectedHiredId}
                    onChange={(e) => handleSelectHiredCandidate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                  >
                    <option value="">
                      {hiredCandidates.length === 0
                        ? "No hired candidates yet (enter manually below)"
                        : "— Choose Hired Candidate —"}
                    </option>
                    {hiredCandidates.map((hc) => (
                      <option
                        key={hc.pipeline_entry_id}
                        value={hc.pipeline_entry_id}
                      >
                        {hc.candidate_name} — {hc.job_title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Auto-filled Editable Fields */}
              <div className="mt-5 border-t border-slate-100 pt-5">
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                  3. Auto-Filled System Key Values
                </h3>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {editableKeys.map(({ key, label }) => (
                    <div key={key}>
                      <label className="mb-1 flex items-center justify-between text-[11px] font-semibold text-slate-700">
                        <span className="capitalize">{label}</span>
                        <code className="font-mono text-[10px] text-indigo-600">
                          {`{{${key}}}`}
                        </code>
                      </label>
                      <input
                        type="text"
                        value={fieldValues[key] || ""}
                        onChange={(e) =>
                          setFieldValues((prev) => ({
                            ...prev,
                            [key]: e.target.value,
                          }))
                        }
                        placeholder={`Enter ${label.toLowerCase()}...`}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 focus:bg-white"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Live Text Preview */}
              {activeTemplate && (
                <div className="mt-5 border-t border-slate-100 pt-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                      Live Content Preview
                    </h3>
                    <span className="text-[11px] text-slate-400">
                      {activeTemplate.file_type === "docx"
                        ? "Original Word formatting preserved on download"
                        : "Renders as formatted .docx"}
                    </span>
                  </div>
                  <pre className="mt-2 max-h-56 overflow-y-auto whitespace-pre-wrap rounded-2xl border border-slate-200 bg-slate-50 p-4 font-sans text-xs leading-relaxed text-slate-700">
                    {previewText || "No text preview available."}
                  </pre>
                </div>
              )}

              <div className="mt-6 flex justify-end">
                <button
                  type="button"
                  disabled={!activeTemplate || generating}
                  onClick={() => void handleGenerate()}
                  className="rounded-xl bg-emerald-600 px-6 py-3 text-xs font-bold text-white shadow-sm shadow-emerald-200 transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {generating
                    ? "Generating Document..."
                    : "Generate & Download (.docx) ↓"}
                </button>
              </div>
            </section>
          </div>
        </div>
      )}
    </main>
  );
}

export default function DocumentTemplatesPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-6xl px-4 py-12 text-center text-sm text-slate-500">
          Loading document templates...
        </div>
      }
    >
      <RoleGuard allowedRole="recruiter">
        <DocumentTemplatesContent />
      </RoleGuard>
    </Suspense>
  );
}
