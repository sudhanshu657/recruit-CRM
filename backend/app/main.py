import os
import uuid
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from . import resume_parser, scorer, storage
from .models import (
    BulkFailedFile,
    BulkRankedMatch,
    BulkReportResponse,
    BulkReportSummary,
    JobCreateRequest,
    JobPost,
    JobTemplate,
    JobUpdateRequest,
    KaggleHealthRequest,
    KaggleHealthResponse,
    ParseAndScoreResponse,
)

app = FastAPI(
    title="ResumeMatch AI API",
    description="Local OCRia-nano-1 resume parsing + Kaggle Qwen / local match scoring",
    version="1.0.0",
)

_raw_origins = os.getenv("ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
_allowed_origins = [o.strip() for o in _raw_origins.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=_allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def root():
    return {
        "service": "ResumeMatch AI API",
        "status": "running",
        "database": storage.storage_backend_info(),
        "frontend_url": "http://localhost:3000",
        "docs_url": "/docs",
        "health_url": "/api/health",
    }


@app.get("/api/health")
def health():
    return {
        "status": "ok",
        "ocria_nano_ready": resume_parser.is_ocria_nano_installed(),
        "local_parser": "liteparse (OCRia-nano-1)" if resume_parser.is_ocria_nano_installed() else "liteparse",
        "database": storage.storage_backend_info(),
    }


@app.get("/api/templates", response_model=List[JobTemplate])
def get_templates():
    return storage.JOB_TEMPLATES


@app.get("/api/jobs", response_model=List[JobPost])
def get_jobs():
    return storage.list_jobs()


@app.post("/api/jobs", response_model=JobPost, status_code=201)
def create_job(payload: JobCreateRequest):
    return storage.create_job(payload)


@app.put("/api/jobs/{job_id}", response_model=JobPost)
def update_job(job_id: str, payload: JobUpdateRequest):
    updated = storage.update_job(job_id, payload)
    if not updated:
        raise HTTPException(status_code=404, detail="Job post not found.")
    return updated


@app.delete("/api/jobs/{job_id}")
def delete_job(job_id: str):
    if not storage.delete_job(job_id):
        raise HTTPException(status_code=404, detail="Job post not found.")
    return {"deleted": True, "id": job_id}


@app.post("/api/test-kaggle", response_model=KaggleHealthResponse)
async def test_kaggle(payload: KaggleHealthRequest):
    reachable, model, detail = await scorer.test_kaggle_connection(payload.kaggle_url)
    return KaggleHealthResponse(reachable=reachable, model=model, detail=detail)


@app.get("/api/results", response_model=List[ParseAndScoreResponse])
def get_results(job_id: Optional[str] = None):
    return storage.list_results(job_id=job_id)


async def _score_and_persist_resume(
    job: JobPost,
    extracted_text: str,
    filename: str,
    parser_used: str,
    kaggle_url: Optional[str],
    engine_mode: str,
) -> ParseAndScoreResponse:
    if len(extracted_text.strip()) < 20:
        raise ValueError("Extracted resume text is too short to evaluate.")

    clean_kaggle_url = (kaggle_url or "").strip()
    if engine_mode == "kaggle":
        if not clean_kaggle_url:
            raise HTTPException(
                status_code=400,
                detail="Kaggle Qwen URL is required when engine mode is set to 'kaggle'.",
            )
        try:
            candidate, scoring = await scorer.score_with_kaggle_qwen(
                extracted_text, job, clean_kaggle_url
            )
        except Exception as exc:
            raise HTTPException(
                status_code=502, detail=f"Kaggle Qwen scoring failed: {exc}"
            ) from exc
    elif engine_mode == "auto" and clean_kaggle_url:
        try:
            candidate, scoring = await scorer.score_with_kaggle_qwen(
                extracted_text, job, clean_kaggle_url
            )
        except Exception as exc:
            candidate, scoring = scorer.score_locally(extracted_text, job)
            scoring.engine_used = f"local-fallback (Kaggle unreachable: {type(exc).__name__})"
    else:
        candidate, scoring = scorer.score_locally(extracted_text, job)

    response = ParseAndScoreResponse(
        result_id=f"res-{uuid.uuid4().hex[:8]}",
        job_id=job.id,
        job_title=job.title,
        filename=filename,
        raw_text=extracted_text,
        parser_used=parser_used,
        candidate=candidate,
        scoring=scoring,
        created_at=datetime.now(timezone.utc).isoformat(),
    )
    storage.save_result(response)
    return response


@app.post("/api/parse-and-score", response_model=ParseAndScoreResponse)
async def parse_and_score(
    job_id: str = Form(...),
    file: Optional[UploadFile] = File(None),
    resume_text: Optional[str] = Form(None),
    kaggle_url: Optional[str] = Form(None),
    engine_mode: str = Form("auto"),
):
    job = storage.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Selected job post was not found.")

    extracted_text = ""
    parser_used = "pasted-text"
    filename = "pasted-resume.txt"

    if file is not None and file.filename:
        filename = file.filename
        raw_bytes = await file.read()
        if not raw_bytes:
            raise HTTPException(status_code=400, detail="Uploaded file is empty.")
        try:
            extracted_text, parser_used = resume_parser.extract_resume_text(filename, raw_bytes)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except Exception as exc:
            raise HTTPException(status_code=500, detail=f"Resume parsing failed: {exc}") from exc
    elif resume_text and resume_text.strip():
        extracted_text = resume_text.strip()
    else:
        raise HTTPException(status_code=400, detail="Please upload a resume file or paste resume text.")

    try:
        return await _score_and_persist_resume(
            job=job,
            extracted_text=extracted_text,
            filename=filename,
            parser_used=parser_used,
            kaggle_url=kaggle_url,
            engine_mode=engine_mode,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


def build_bulk_report(
    job: JobPost,
    scored_items: List[ParseAndScoreResponse],
    failed_files: List[BulkFailedFile],
    total_uploaded: int,
    top_n: int = 3,
) -> BulkReportResponse:
    clamped_top_n = max(1, min(20, top_n))
    ranked_items = sorted(
        scored_items,
        key=lambda item: (
            item.scoring.overall_score,
            item.scoring.skills_score,
            item.scoring.experience_score,
        ),
        reverse=True,
    )

    all_ranked = [
        BulkRankedMatch(rank=idx + 1, result=item)
        for idx, item in enumerate(ranked_items)
    ]
    top_matches = all_ranked[:clamped_top_n]

    scores = [item.scoring.overall_score for item in ranked_items]
    highest = max(scores)
    avg = round(sum(scores) / len(scores), 1)
    strong_count = sum(1 for s in scores if s >= 80)
    top_name = top_matches[0].result.candidate.name if top_matches else None

    summary_text = (
        f"Evaluated {len(ranked_items)} of {total_uploaded} resume(s) for {job.title}. "
        f"Top match is {top_name} with {highest}/100 ({top_matches[0].result.scoring.verdict}); "
        f"average candidate score is {avg}/100."
    )

    return BulkReportResponse(
        report_id=f"bulk-{uuid.uuid4().hex[:8]}",
        job_id=job.id,
        job_title=job.title,
        total_uploaded=total_uploaded,
        total_scored=len(ranked_items),
        top_n=clamped_top_n,
        top_matches=top_matches,
        all_ranked=all_ranked,
        failed_files=failed_files,
        summary=BulkReportSummary(
            highest_score=highest,
            average_score=avg,
            strong_matches_count=strong_count,
            top_candidate_name=top_name,
            summary_text=summary_text,
        ),
        created_at=datetime.now(timezone.utc).isoformat(),
    )


@app.post("/api/bulk-parse-and-score", response_model=BulkReportResponse)
async def bulk_parse_and_score(
    job_id: str = Form(...),
    files: List[UploadFile] = File(...),
    kaggle_url: Optional[str] = Form(None),
    engine_mode: str = Form("auto"),
    top_n: int = Form(3),
):
    job = storage.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Selected job post was not found.")

    if not files:
        raise HTTPException(status_code=400, detail="Please upload at least one resume file.")

    scored_items: List[ParseAndScoreResponse] = []
    failed_files: List[BulkFailedFile] = []

    for upload in files:
        fname = upload.filename or "unnamed-resume"
        try:
            raw_bytes = await upload.read()
            if not raw_bytes:
                raise ValueError("File is empty.")
            extracted_text, parser_used = resume_parser.extract_resume_text(fname, raw_bytes)
            scored = await _score_and_persist_resume(
                job=job,
                extracted_text=extracted_text,
                filename=fname,
                parser_used=parser_used,
                kaggle_url=kaggle_url,
                engine_mode=engine_mode,
            )
            scored_items.append(scored)
        except HTTPException as exc:
            failed_files.append(BulkFailedFile(filename=fname, error=str(exc.detail)))
        except Exception as exc:
            failed_files.append(BulkFailedFile(filename=fname, error=str(exc)))

    if not scored_items:
        detail = failed_files[0].error if failed_files else "No resumes could be parsed."
        raise HTTPException(status_code=400, detail=f"All uploaded resumes failed: {detail}")

    return build_bulk_report(
        job=job,
        scored_items=scored_items,
        failed_files=failed_files,
        total_uploaded=len(files),
        top_n=top_n,
    )
