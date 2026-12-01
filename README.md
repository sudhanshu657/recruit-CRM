# ResumeMatch AI — Local OCRia-nano-1 + Kaggle Qwen + Next.js

A lightweight full-stack product for posting structured jobs from templates and scoring uploaded resumes out of 100.

## Architecture

1. **Frontend (`frontend/`)** — Next.js (App Router, TypeScript, Tailwind CSS)
   - **Tab 1 — Job Posts & Templates:** Choose from 6 built-in role templates or customize required skills, preferred skills, minimum years of experience, education, and job description.
   - **Tab 2 — Resume Upload & Match Scorer (Split View):**
     - **Left panel:** Select a job post, upload a resume (`PDF`, `PNG/JPG`, `DOCX`, `TXT`) or paste resume text, and optionally enter your Kaggle Qwen tunnel URL.
     - **Right panel:** Displays the parsed candidate profile, raw `OCRia-nano-1` extracted text, overall match score out of **100**, sub-scores (Skills, Experience, Role Fit), matched vs. missing skills, and recommendation rationale.

2. **Backend (`backend/`)** — Python FastAPI
   - Uses **LiteParse + `OCRia-nano-1`** (`llamaindex/OCRia-nano-1`, ~48 MB local ONNX CPU model) to extract text and layout locally from PDFs and images without Ollama.
   - Supports `.docx` via `python-docx` and `.txt`/pasted text directly.
   - Calls your **Kaggle Qwen** endpoint when provided, with an automatic **local heuristic scorer** fallback so the app works immediately even offline.

3. **Kaggle Notebook (`kaggle/qwen_resume_scorer.ipynb`)**
   - Hosts `Qwen/Qwen2.5-7B-Instruct` (4-bit) on Kaggle's free GPU and exposes `/health` and `/score` over HTTPS via `cloudflared` (no account or token required).

---

## Running Locally

### 1. Start the Python Backend (Port 8000)
```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

> First-time setup (already done if `.venv` exists):
> ```powershell
> python -m venv .venv
> .\.venv\Scripts\python.exe -m pip install -r requirements.txt
> .\.venv\Scripts\python.exe -c "from liteparse import models; models.pull('ocria-nano')"
> ```

### 2. Start the Next.js Frontend (Port 3000)
```powershell
cd frontend
npm run dev
```

Open **http://localhost:3000** in your browser.

---

## Hosting Qwen on Kaggle (Optional for Deep LLM Scoring)

1. Upload `kaggle/qwen_resume_scorer.ipynb` to **Kaggle Notebooks**.
2. In Notebook Options: set **Accelerator** to **GPU T4 x2** (or P100) and turn **Internet** **ON**.
3. Click **Run All**.
4. Copy the `https://....trycloudflare.com` URL printed in the last cell.
5. Paste it into the **Kaggle Qwen URL** bar in Tab 2 of the web app and click **Test**.
