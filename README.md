# Recruit AI — Smart Job Matching, Hiring Pipeline & Technical Assessment Platform

**Recruit AI** is an end-to-end Applicant Tracking System (ATS), AI resume screener, customizable hiring pipeline board, and built-in technical assessment platform. It connects **Recruiters** and **Candidates** in a unified role-based workspace—from job creation and automated resume scoring to live round-by-round tracking, timed online assessments, and automated transactional email notifications.

---

## Key Features

### Recruiter Workspace
- **Job Post & Reusable Templates (`/jobs`):** Create, edit, and publish job postings from 6 built-in role templates or custom requirements (skills, experience, education, employment type, location).
- **AI Resume Screener & Bulk Ranker (`/resume-scorer`, `/bulk-report`):**
  - Parse PDF, DOCX, and TXT resumes using `liteparse` (`OCRia-nano-1`), `pypdf`, and `python-docx`.
  - Score resumes out of **100** (skills, experience, and education breakdown with matched/missing skill chips) using local deterministic scoring or Kaggle Qwen LLM integration.
  - Upload and rank batches of resumes, inspect top candidates, and export ranked reports or **ZIP archives** of applicant resumes.
- **Candidate Responses & Profile Details (`/jobs/[jobId]/responses`):** Search, sort by fit score or date, download resumes, inspect structured candidate timelines, and move applicants into the hiring pipeline with duplicate-proceed protection (`In Pipeline ✓`).
- **Drag-and-Drop Hiring Pipeline (`/jobs/[jobId]/pipeline`):**
  - Customize interview rounds per job (add, reorder, rename, or remove rounds).
  - Link reusable technical assessments directly to any pipeline round.
  - Drag and drop candidates across rounds, **Selected / Hired**, or **Rejected**.
  - Schedule interviews per round with dedicated **Date**, **Time**, **Interviewer**, **Meeting Link**, and **Notes** fields—plus **Schedule & Send** email invites and one-click schedule clearing between rounds.
- **Assessment Library & AI Question Generator (`/assessments`, `/assessments/[assessmentId]/questions`):**
  - Create reusable timed assessments with passing marks and descriptions.
  - Add, edit, and delete **Single Choice** or **Multiple Choice** questions with per-question marks in a structured table builder.
  - Auto-generate questions from a topic prompt using AI.
- **Centralized Email & Notification Settings (`/settings`):**
  - Master **Enable Email Notifications** toggle (`ON` / `OFF`) persisted in PostgreSQL.
  - Dual transport support: **Brevo HTTPS API** (for cloud deployments like Render) and **SMTP** (`smtp.gmail.com:587` for local development), plus a **Send Test Email** tool.

### Candidate Portal
- **Open Positions & Multi-Step Application (`/candidate-portal`, `/candidate-portal/apply/[jobId]`):** Browse active openings and submit structured applications with resume upload, experience, education, and compensation details.
- **Live Application Tracking (`/candidate-portal/applications`):** Track real-time progress across every hiring round (`Applied` → `In Pipeline` → `Selected / Hired` / `Not Selected`), including scheduled interview times and meeting links.
- **My Assessments & Distraction-Free Test Runner (`/candidate-portal/assessments`):**
  - View assigned technical assessments tied to active pipeline rounds.
  - Review assessment instructions and test rules before starting.
  - Full-screen timed test interface (`/attempt`, no navbar/footer) with one question per page, **Previous / Save & Next** navigation, a live **Question Navigator** (*Answered*, *Not Answered (Viewed)*, *Not Visited*), countdown timer with auto-submit, and instant automated grading that syncs scores back to the recruiter's pipeline board.

---

## Automated Email Templates (`backend/app/mail/`)

When enabled in **Settings**, Recruit AI automatically sends styled HTML + plain-text emails for:
1. **New Job Published** → sent to the recruiter when a job post goes live.
2. **Application Received** → sent to the candidate upon applying.
3. **Shortlisted & First Round Details** → sent when a candidate is proceeded into the pipeline.
4. **Congratulations & Next Round / Selected** → sent when a candidate advances to a new round or is hired.
5. **Respectful Rejection & Motivational Update** → sent when a candidate is not selected.
6. **Interview Scheduled & Meeting Link** → sent when a recruiter clicks **Schedule & Send** on a pipeline card.

---

## Tech Stack

- **Frontend:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4
- **Backend:** Python, FastAPI, Pydantic, Uvicorn, `httpx`
- **Resume Parsing & AI:** `liteparse` (`OCRia-nano-1`), `python-docx`, `pypdf`, optional Kaggle Qwen endpoint
- **Database:** Neon PostgreSQL (`psycopg` v3) with local JSON fallback
- **Email Delivery:** Brevo Transactional Email API (HTTPS) + Python `smtplib` / `email.mime` (SMTP)
- **Authentication:** Role-based token authentication (`recruiter` / `candidate`)

---

## Project Structure

```text
ResumeParsing/
├── backend/
│   ├── app/
│   │   ├── mail/
│   │   │   ├── __init__.py
│   │   │   ├── service.py          # Brevo HTTPS API + SMTP dispatcher
│   │   │   └── templates.py        # 6 HTML + plain-text email templates
│   │   ├── auth.py                 # Role-based auth & token helpers
│   │   ├── main.py                 # FastAPI routes & background email triggers
│   │   ├── models.py               # Pydantic schemas
│   │   ├── question_generator.py   # AI assessment question generator
│   │   ├── resume_parser.py        # PDF / DOCX / TXT extraction
│   │   ├── scorer.py               # Resume fit scoring engine
│   │   └── storage.py              # Neon PostgreSQL + local JSON persistence
│   ├── requirements.txt
│   └── test_smoke.py               # End-to-end backend smoke test suite
└── frontend/
    ├── src/
    │   ├── app/
    │   │   ├── assessments/        # Recruiter assessment library & question builder
    │   │   ├── bulk-report/        # Batch resume ranking & ZIP export
    │   │   ├── candidate-portal/   # Open jobs, apply flow, tracking & timed test runner
    │   │   ├── jobs/               # Job templates, responses & drag-and-drop pipeline
    │   │   ├── resume-scorer/      # Single resume parser & scorer
    │   │   └── settings/           # Recruiter email toggle & SMTP/Brevo diagnostics
    │   ├── components/             # Navbar, AppShell, RoleGuard, BrandLogo
    │   ├── context/                # AuthContext
    │   ├── lib/                    # Typed API client
    │   └── types/                  # TypeScript interfaces
    └── package.json
```
