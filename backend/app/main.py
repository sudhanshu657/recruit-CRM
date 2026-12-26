import io
import os
import re
import threading
import uuid
import zipfile
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional

from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

from . import ai_interview, auth, documents, mail, question_generator, resume_parser, scorer, storage
from .models import (
    AIInterviewAnswerRequest,
    AIInterviewConfigOut,
    AIInterviewConfigUpdateRequest,
    AIInterviewCreateRequest,
    AIInterviewListResponse,
    AIInterviewMessage,
    AIInterviewRoomOut,
    AIInterviewSessionOut,
    ApplicationOut,
    ApplicationSubmitResponse,
    AssessmentCreateRequest,
    AssessmentGenerateRequest,
    AssessmentGenerateResponse,
    AssessmentOut,
    AssessmentSubmitRequest,
    AssessmentSubmitResultOut,
    AssessmentUpdateRequest,
    AuthResponse,
    BulkFailedFile,
    BulkRankedMatch,
    BulkReportResponse,
    BulkReportSummary,
    CandidateApplicationTrackingOut,
    CandidateAssessmentAttemptPaperOut,
    CandidateAssignedAssessmentOut,
    DocumentGenerateRequest,
    DocumentSystemKey,
    DocumentTemplateOut,
    EmailSettingsOut,
    EmailSettingsUpdateRequest,
    EmailTestRequest,
    EmailTestResponse,
    HiredCandidateOption,
    JobCreateRequest,
    JobPipelineResponse,
    JobPost,
    JobTemplate,
    JobUpdateRequest,
    KaggleHealthRequest,
    KaggleHealthResponse,
    LoginRequest,
    ParseAndScoreResponse,
    PipelineCandidateOut,
    PipelineCandidateUpdateRequest,
    PipelineUpdateRequest,
    ProceedCandidateRequest,
    SignupRequest,
    UserOut,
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


@app.post("/api/auth/signup", response_model=AuthResponse, status_code=201)
def signup(payload: SignupRequest):
    clean_email = payload.email.strip().lower()
    if not re.match(r"^[^\s@]+@[^\s@]+\.[^\s@]+$", clean_email):
        raise HTTPException(status_code=400, detail="Please enter a valid email address.")
    if len(re.sub(r"\D", "", payload.phone)) < 7:
        raise HTTPException(status_code=400, detail="Please enter a valid phone number.")
    if storage.get_user_auth_by_email(clean_email) is not None:
        raise HTTPException(status_code=409, detail="An account with this email already exists.")

    pw_hash = auth.hash_password(payload.password)
    try:
        user = storage.create_user(
            full_name=payload.full_name,
            email=clean_email,
            phone=payload.phone,
            role=payload.role,
            password_hash=pw_hash,
        )
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc

    token = auth.create_access_token(user)
    return AuthResponse(access_token=token, user=user)


@app.post("/api/auth/login", response_model=AuthResponse)
def login(payload: LoginRequest):
    found = storage.get_user_auth_by_email(payload.email)
    if not found:
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    user, pw_hash = found
    if not auth.verify_password(payload.password, pw_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    token = auth.create_access_token(user)
    return AuthResponse(access_token=token, user=user)


@app.get("/api/auth/me", response_model=UserOut)
def auth_me(current_user: UserOut = Depends(auth.get_current_user)):
    return current_user


@app.get("/api/templates", response_model=List[JobTemplate])
def get_templates(_: UserOut = Depends(auth.require_recruiter)):
    return storage.JOB_TEMPLATES


@app.get("/api/jobs", response_model=List[JobPost])
def get_jobs(_: UserOut = Depends(auth.get_current_user)):
    return storage.list_jobs()


def _run_email_in_background(fn, **kwargs) -> None:
    """Dispatch email in a daemon thread only if email notifications are enabled."""
    if not storage.get_email_enabled():
        return
    threading.Thread(
        target=fn,
        kwargs={"email_enabled": True, **kwargs},
        daemon=True,
    ).start()


@app.post("/api/jobs", response_model=JobPost, status_code=201)
def create_job(
    payload: JobCreateRequest,
    current_user: UserOut = Depends(auth.require_recruiter),
):
    job = storage.create_job(payload)
    _run_email_in_background(
        mail.send_job_posted_email,
        recruiter_email=current_user.email,
        recruiter_name=current_user.full_name,
        job=job,
    )
    return job


@app.put("/api/jobs/{job_id}", response_model=JobPost)
def update_job(
    job_id: str,
    payload: JobUpdateRequest,
    _: UserOut = Depends(auth.require_recruiter),
):
    updated = storage.update_job(job_id, payload)
    if not updated:
        raise HTTPException(status_code=404, detail="Job post not found.")
    return updated


@app.delete("/api/jobs/{job_id}")
def delete_job(
    job_id: str,
    _: UserOut = Depends(auth.require_recruiter),
):
    if not storage.delete_job(job_id):
        raise HTTPException(status_code=404, detail="Job post not found.")
    return {"deleted": True, "id": job_id}


@app.post("/api/test-kaggle", response_model=KaggleHealthResponse)
async def test_kaggle(
    payload: KaggleHealthRequest,
    _: UserOut = Depends(auth.require_recruiter),
):
    reachable, model, detail = await scorer.test_kaggle_connection(payload.kaggle_url)
    return KaggleHealthResponse(reachable=reachable, model=model, detail=detail)


@app.get("/api/results", response_model=List[ParseAndScoreResponse])
def get_results(
    job_id: Optional[str] = None,
    _: UserOut = Depends(auth.require_recruiter),
):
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
    _: UserOut = Depends(auth.require_recruiter),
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
    _: UserOut = Depends(auth.require_recruiter),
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


def _safe_filename(name: str, fallback: str = "file") -> str:
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "_", Path(name or fallback).name).strip("._")
    return cleaned or fallback


@app.get("/api/applications/counts", response_model=Dict[str, int])
def get_application_counts(_: UserOut = Depends(auth.require_recruiter)):
    return storage.get_application_counts()


@app.get("/api/jobs/{job_id}/applications", response_model=List[ApplicationOut])
def get_job_applications(
    job_id: str,
    _: UserOut = Depends(auth.require_recruiter),
):
    job = storage.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job post not found.")
    return storage.list_applications_for_job(job_id)


@app.post("/api/jobs/{job_id}/apply", response_model=ApplicationSubmitResponse, status_code=201)
async def apply_to_job(
    job_id: str,
    full_name: str = Form(...),
    email: str = Form(...),
    phone: str = Form(...),
    location: str = Form(""),
    experience_years: float = Form(0.0),
    portfolio_url: str = Form(""),
    cover_note: str = Form(""),
    resume: UploadFile = File(...),
    current_user: UserOut = Depends(auth.get_current_user),
):
    job = storage.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Selected job post was not found.")

    if not full_name.strip() or not email.strip() or not phone.strip():
        raise HTTPException(status_code=400, detail="Full name, email, and phone are required.")

    raw_bytes = await resume.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded resume file is empty.")

    filename = resume.filename or "resume.pdf"
    content_type = resume.content_type or "application/octet-stream"

    extracted_text: Optional[str] = None
    scoring = None
    try:
        extracted_text, _ = resume_parser.extract_resume_text(filename, raw_bytes)
        if extracted_text and len(extracted_text.strip()) >= 20:
            _, scoring = scorer.score_locally(extracted_text, job)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception:
        # Keep the application submission successful even if OCR extraction encounters an edge case
        extracted_text = None
        scoring = None

    application = storage.save_application(
        job=job,
        full_name=full_name,
        email=email,
        phone=phone,
        location=location,
        experience_years=experience_years,
        portfolio_url=portfolio_url,
        cover_note=cover_note,
        resume_filename=filename,
        resume_content_type=content_type,
        resume_bytes=raw_bytes,
        scoring=scoring,
        extracted_text=extracted_text,
        applicant_user_id=current_user.id,
    )
    _run_email_in_background(
        mail.send_application_received_email,
        candidate_email=email.strip(),
        candidate_name=full_name.strip(),
        job=job,
        application_id=application.id,
    )
    return ApplicationSubmitResponse(
        application=application,
        message=f"Application submitted successfully for {job.title}.",
    )


@app.get("/api/applications/{app_id}/resume")
def download_application_resume(
    app_id: str,
    _: UserOut = Depends(auth.require_recruiter),
):
    found = storage.get_application_resume(app_id)
    if not found:
        raise HTTPException(status_code=404, detail="Applicant resume not found.")
    filename, content_type, raw_bytes = found
    safe_name = _safe_filename(filename, "resume.pdf")
    return Response(
        content=raw_bytes,
        media_type=content_type,
        headers={"Content-Disposition": f'attachment; filename="{safe_name}"'},
    )


@app.get("/api/jobs/{job_id}/applications/download-all")
def download_all_job_resumes(
    job_id: str,
    _: UserOut = Depends(auth.require_recruiter),
):
    job = storage.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job post not found.")

    resumes = storage.list_application_resumes_for_job(job_id)
    if not resumes:
        raise HTTPException(status_code=404, detail="No applicant resumes found for this job.")

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        used_names = set()
        for idx, (full_name, orig_name, raw_bytes) in enumerate(resumes, start=1):
            candidate_slug = _safe_filename(full_name, f"candidate_{idx}")
            file_slug = _safe_filename(orig_name, "resume.pdf")
            entry_name = f"{idx:02d}_{candidate_slug}_{file_slug}"
            while entry_name in used_names:
                entry_name = f"{idx:02d}_{uuid.uuid4().hex[:4]}_{file_slug}"
            used_names.add(entry_name)
            zf.writestr(entry_name, raw_bytes)

    zip_slug = _safe_filename(job.title, job.id)
    return Response(
        content=buf.getvalue(),
        media_type="application/zip",
        headers={"Content-Disposition": f'attachment; filename="{zip_slug}_resumes.zip"'},
    )


@app.get("/api/jobs/{job_id}/pipeline", response_model=JobPipelineResponse)
def get_job_pipeline(
    job_id: str,
    _: UserOut = Depends(auth.require_recruiter),
):
    job = storage.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job post not found.")
    rounds = storage.get_job_pipeline_rounds(job_id)
    candidates = storage.list_pipeline_candidates(job_id)
    return JobPipelineResponse(job=job, rounds=rounds, candidates=candidates)


@app.put("/api/jobs/{job_id}/pipeline", response_model=JobPipelineResponse)
def update_job_pipeline(
    job_id: str,
    payload: PipelineUpdateRequest,
    _: UserOut = Depends(auth.require_recruiter),
):
    job = storage.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job post not found.")
    rounds = storage.save_job_pipeline_rounds(job_id, payload.rounds)
    candidates = storage.list_pipeline_candidates(job_id)
    return JobPipelineResponse(job=job, rounds=rounds, candidates=candidates)


@app.post("/api/jobs/{job_id}/pipeline/proceed", response_model=PipelineCandidateOut, status_code=201)
def proceed_to_pipeline(
    job_id: str,
    payload: ProceedCandidateRequest,
    _: UserOut = Depends(auth.require_recruiter),
):
    job = storage.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job post not found.")
    entry = storage.proceed_candidate_to_pipeline(job_id, payload)
    if entry.email:
        rounds = storage.get_job_pipeline_rounds(job_id)
        first_round = next(
            (r for r in rounds if r.id == entry.current_round_id),
            rounds[0] if rounds else None,
        )
        _run_email_in_background(
            mail.send_candidate_shortlisted_email,
            candidate_email=entry.email,
            candidate_name=entry.candidate_name,
            job=job,
            first_round=first_round,
        )
    return entry


@app.patch("/api/pipeline-candidates/{entry_id}", response_model=PipelineCandidateOut)
def patch_pipeline_candidate(
    entry_id: str,
    payload: PipelineCandidateUpdateRequest,
    _: UserOut = Depends(auth.require_recruiter),
):
    previous = storage.get_pipeline_candidate(entry_id)
    updated = storage.update_pipeline_candidate(entry_id, payload)
    if not updated:
        raise HTTPException(status_code=404, detail="Pipeline candidate not found.")
    if updated.email:
        job = storage.get_job(updated.job_id)
        if job:
            if updated.status == "rejected" and (not previous or previous.status != "rejected"):
                _run_email_in_background(
                    mail.send_candidate_rejected_email,
                    candidate_email=updated.email,
                    candidate_name=updated.candidate_name,
                    job=job,
                )
            elif updated.status == "hired" and (not previous or previous.status != "hired"):
                _run_email_in_background(
                    mail.send_pipeline_round_advanced_email,
                    candidate_email=updated.email,
                    candidate_name=updated.candidate_name,
                    job=job,
                    round_info=None,
                    is_hired=True,
                )
            elif (
                updated.status == "in_progress"
                and previous is not None
                and updated.current_round_id != previous.current_round_id
            ):
                rounds = storage.get_job_pipeline_rounds(updated.job_id)
                round_info = next(
                    (r for r in rounds if r.id == updated.current_round_id),
                    None,
                )
                _run_email_in_background(
                    mail.send_pipeline_round_advanced_email,
                    candidate_email=updated.email,
                    candidate_name=updated.candidate_name,
                    job=job,
                    round_info=round_info,
                    is_hired=False,
                    scheduled_at=updated.scheduled_at,
                    meeting_link=updated.meeting_link,
                )
            elif payload.notify_candidate:
                rounds = storage.get_job_pipeline_rounds(updated.job_id)
                round_info = next(
                    (r for r in rounds if r.id == updated.current_round_id),
                    None,
                )
                _run_email_in_background(
                    mail.send_interview_scheduled_email,
                    candidate_email=updated.email,
                    candidate_name=updated.candidate_name,
                    job=job,
                    round_info=round_info,
                    scheduled_at=updated.scheduled_at,
                    interviewer=updated.interviewer,
                    meeting_link=updated.meeting_link,
                )
    return updated


@app.delete("/api/pipeline-candidates/{entry_id}")
def remove_pipeline_candidate(
    entry_id: str,
    _: UserOut = Depends(auth.require_recruiter),
):
    if not storage.delete_pipeline_candidate(entry_id):
        raise HTTPException(status_code=404, detail="Pipeline candidate not found.")
    return {"deleted": True, "id": entry_id}


@app.get("/api/candidate/applications", response_model=List[CandidateApplicationTrackingOut])
def get_candidate_applications(
    current_user: UserOut = Depends(auth.require_candidate),
):
    return storage.list_candidate_application_history(current_user)


@app.get("/api/candidate/assessments", response_model=List[CandidateAssignedAssessmentOut])
def get_candidate_assessments(
    current_user: UserOut = Depends(auth.require_candidate),
):
    return storage.list_candidate_assigned_assessments(current_user)


@app.get(
    "/api/candidate/assessments/{assessment_id}",
    response_model=CandidateAssignedAssessmentOut,
)
def get_candidate_assessment_detail(
    assessment_id: str,
    current_user: UserOut = Depends(auth.require_candidate),
):
    assigned = storage.list_candidate_assigned_assessments(current_user)
    for item in assigned:
        if item.assessment_id == assessment_id:
            return item
    raise HTTPException(
        status_code=404,
        detail="Assigned assessment not found for your account.",
    )


@app.get(
    "/api/candidate/assessments/{assessment_id}/start",
    response_model=CandidateAssessmentAttemptPaperOut,
)
def start_candidate_assessment(
    assessment_id: str,
    current_user: UserOut = Depends(auth.require_candidate),
):
    paper, err = storage.get_candidate_assessment_paper(assessment_id, current_user)
    if err == "not_found":
        raise HTTPException(
            status_code=404,
            detail="Assigned assessment not found for your account.",
        )
    if err == "already_completed":
        raise HTTPException(
            status_code=409,
            detail="You have already completed this assessment.",
        )
    if err == "no_questions":
        raise HTTPException(
            status_code=400,
            detail="This assessment has no questions configured yet.",
        )
    if not paper:
        raise HTTPException(status_code=404, detail="Assessment paper unavailable.")
    return paper


@app.post(
    "/api/candidate/assessments/{assessment_id}/submit",
    response_model=AssessmentSubmitResultOut,
)
def submit_candidate_assessment_endpoint(
    assessment_id: str,
    payload: AssessmentSubmitRequest,
    current_user: UserOut = Depends(auth.require_candidate),
):
    result, err = storage.submit_candidate_assessment(assessment_id, current_user, payload)
    if err == "not_found":
        raise HTTPException(
            status_code=404,
            detail="Assigned assessment not found for your account.",
        )
    if err == "already_completed":
        raise HTTPException(
            status_code=409,
            detail="You have already submitted this assessment.",
        )
    if not result:
        raise HTTPException(status_code=500, detail="Unable to record assessment submission.")
    return result


@app.get("/api/assessments", response_model=List[AssessmentOut])
def get_assessments(_: UserOut = Depends(auth.require_recruiter)):
    return storage.list_assessments()


@app.get("/api/assessments/{assessment_id}", response_model=AssessmentOut)
def get_assessment_by_id(
    assessment_id: str,
    _: UserOut = Depends(auth.require_recruiter),
):
    item = storage.get_assessment(assessment_id)
    if not item:
        raise HTTPException(status_code=404, detail="Assessment not found.")
    return item


@app.post("/api/assessments", response_model=AssessmentOut, status_code=201)
def create_assessment(
    payload: AssessmentCreateRequest,
    current_user: UserOut = Depends(auth.require_recruiter),
):
    try:
        return storage.create_assessment(payload, created_by=current_user.email)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.put("/api/assessments/{assessment_id}", response_model=AssessmentOut)
def update_assessment_by_id(
    assessment_id: str,
    payload: AssessmentUpdateRequest,
    _: UserOut = Depends(auth.require_recruiter),
):
    try:
        updated = storage.update_assessment(assessment_id, payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    if not updated:
        raise HTTPException(status_code=404, detail="Assessment not found.")
    return updated


@app.delete("/api/assessments/{assessment_id}")
def delete_assessment_by_id(
    assessment_id: str,
    _: UserOut = Depends(auth.require_recruiter),
):
    if not storage.delete_assessment(assessment_id):
        raise HTTPException(status_code=404, detail="Assessment not found.")
    return {"deleted": True, "id": assessment_id}


@app.post(
    "/api/assessments/{assessment_id}/generate-questions",
    response_model=AssessmentGenerateResponse,
)
async def generate_assessment_questions(
    assessment_id: str,
    payload: AssessmentGenerateRequest,
    _: UserOut = Depends(auth.require_recruiter),
):
    existing = storage.get_assessment(assessment_id)
    if not existing:
        raise HTTPException(status_code=404, detail="Assessment not found.")

    generated, generator_used = await question_generator.generate_questions(
        prompt=payload.prompt,
        num_questions=payload.num_questions,
        question_type=payload.question_type,
        marks_per_question=payload.marks_per_question,
        existing_prompts=[q.prompt for q in existing.questions],
    )
    combined = [*existing.questions, *generated]
    updated = storage.update_assessment(
        assessment_id,
        AssessmentUpdateRequest(questions=combined),
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Assessment not found.")

    return AssessmentGenerateResponse(
        assessment=updated,
        added_question_ids=[q.id for q in generated],
        generator_used=generator_used,
    )


@app.get("/api/settings/email", response_model=EmailSettingsOut)
def get_email_settings(_: UserOut = Depends(auth.require_recruiter)):
    enabled, updated_at = storage.get_email_settings_record()
    smtp = mail.get_smtp_status()
    return EmailSettingsOut(
        email_enabled=enabled,
        smtp_configured=bool(smtp["smtp_configured"]),
        smtp_host=str(smtp["smtp_host"]),
        smtp_port=int(smtp["smtp_port"]),
        from_email=str(smtp["from_email"]),
        updated_at=updated_at,
    )


@app.put("/api/settings/email", response_model=EmailSettingsOut)
def update_email_settings(
    payload: EmailSettingsUpdateRequest,
    _: UserOut = Depends(auth.require_recruiter),
):
    enabled, updated_at = storage.set_email_enabled(payload.email_enabled)
    smtp = mail.get_smtp_status()
    return EmailSettingsOut(
        email_enabled=enabled,
        smtp_configured=bool(smtp["smtp_configured"]),
        smtp_host=str(smtp["smtp_host"]),
        smtp_port=int(smtp["smtp_port"]),
        from_email=str(smtp["from_email"]),
        updated_at=updated_at,
    )


@app.post("/api/settings/email/test", response_model=EmailTestResponse)
def test_email_settings(
    payload: EmailTestRequest,
    current_user: UserOut = Depends(auth.require_recruiter),
):
    enabled = storage.get_email_enabled()
    target_email = (payload.to_email or current_user.email).strip()
    result = mail.send_test_email(
        email_enabled=enabled,
        to_email=target_email,
        recipient_name=current_user.full_name,
    )
    return EmailTestResponse(
        sent=bool(result.get("sent")),
        detail=str(result.get("reason") or ""),
    )


@app.get("/api/document-templates/system-keys", response_model=List[DocumentSystemKey])
def get_document_system_keys(_: UserOut = Depends(auth.require_recruiter)):
    return [DocumentSystemKey(**item) for item in documents.SYSTEM_TEMPLATE_KEYS]


@app.get(
    "/api/document-templates/hired-candidates",
    response_model=List[HiredCandidateOption],
)
def get_hired_candidates(_: UserOut = Depends(auth.require_recruiter)):
    return storage.list_hired_candidates()


@app.get("/api/document-templates", response_model=List[DocumentTemplateOut])
def list_document_templates_endpoint(_: UserOut = Depends(auth.require_recruiter)):
    return storage.list_document_templates()


@app.post("/api/document-templates", response_model=DocumentTemplateOut, status_code=201)
async def upload_document_template(
    name: str = Form(...),
    category: str = Form("Offer Letter"),
    file: UploadFile = File(...),
    current_user: UserOut = Depends(auth.require_recruiter),
):
    if not name.strip():
        raise HTTPException(status_code=400, detail="Template name is required.")
    if not file.filename:
        raise HTTPException(status_code=400, detail="Template file is required.")

    raw_bytes = await file.read()
    if not raw_bytes:
        raise HTTPException(status_code=400, detail="Uploaded template file is empty.")

    try:
        extracted_text, file_type = documents.extract_template_text(
            file.filename, raw_bytes
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=400, detail=f"Could not parse template file: {exc}"
        ) from exc

    detected_keys = documents.extract_template_placeholders(extracted_text)
    return storage.create_document_template(
        name=name.strip(),
        category=category.strip() or "Offer Letter",
        filename=file.filename,
        file_type=file_type,
        detected_keys=detected_keys,
        extracted_text=extracted_text,
        file_bytes=raw_bytes,
        created_by=current_user.email,
    )


@app.delete("/api/document-templates/{template_id}")
def delete_document_template_endpoint(
    template_id: str,
    _: UserOut = Depends(auth.require_recruiter),
):
    if not storage.delete_document_template(template_id):
        raise HTTPException(status_code=404, detail="Document template not found.")
    return {"deleted": True, "id": template_id}


@app.post("/api/document-templates/{template_id}/generate")
def generate_document_endpoint(
    template_id: str,
    payload: DocumentGenerateRequest,
    _: UserOut = Depends(auth.require_recruiter),
):
    found = storage.get_document_template_with_bytes(template_id)
    if not found:
        raise HTTPException(status_code=404, detail="Document template not found.")
    tpl, raw_bytes = found

    merged_values: Dict[str, str] = {
        "offer_date": datetime.now(timezone.utc).strftime("%b %d, %Y"),
        "company_name": "Recruit AI",
    }

    if payload.pipeline_entry_id:
        hired_list = storage.list_hired_candidates()
        matched = next(
            (h for h in hired_list if h.pipeline_entry_id == payload.pipeline_entry_id),
            None,
        )
        if matched:
            merged_values.update(
                {
                    "candidate_name": matched.candidate_name,
                    "candidate_email": matched.email,
                    "candidate_phone": matched.phone,
                    "job_title": matched.job_title,
                    "department": matched.department,
                    "location": matched.location,
                    "employment_type": matched.employment_type,
                }
            )

    for k, v in (payload.values or {}).items():
        if v is not None:
            merged_values[str(k).strip()] = str(v)

    out_bytes, media_type, ext = documents.render_document_bytes(
        file_type=tpl.file_type,
        raw_bytes=raw_bytes,
        extracted_text=tpl.extracted_text,
        values=merged_values,
    )

    cand_slug = _safe_filename(
        merged_values.get("candidate_name") or "candidate", "candidate"
    )
    tpl_slug = _safe_filename(tpl.name, "document")
    download_name = f"{tpl_slug}_{cand_slug}.{ext}"

    return Response(
        content=out_bytes,
        media_type=media_type,
        headers={
            "Content-Disposition": f'attachment; filename="{download_name}"',
        },
    )


# ---------------------------------------------------------------------------
# AI Interviews (Admin Position Bot Config + Sessions + Candidate Interview Room)
# ---------------------------------------------------------------------------


def _to_room_out(s: AIInterviewSessionOut) -> AIInterviewRoomOut:
    idx = s.current_question_index
    cur_q = s.questions[idx] if 0 <= idx < len(s.questions) else None
    return AIInterviewRoomOut(
        id=s.id,
        job_id=s.job_id,
        job_title=s.job_title,
        candidate_name=s.candidate_name,
        candidate_email=s.candidate_email,
        status=s.status,
        bot_persona=s.bot_persona,
        difficulty=s.difficulty,
        duration_minutes=s.duration_minutes,
        total_questions=len(s.questions),
        current_question_index=s.current_question_index,
        current_question_prompt=cur_q.prompt if cur_q else None,
        current_question_topic=cur_q.topic if cur_q else None,
        messages=s.messages,
        ai_interview_score=s.ai_interview_score if s.status == "completed" else None,
        recommendation=s.recommendation if s.status == "completed" else None,
        evaluation=s.evaluation if s.status == "completed" else None,
        started_at=s.started_at,
        completed_at=s.completed_at,
    )


@app.get("/api/ai-interviews/configs", response_model=List[AIInterviewConfigOut])
def get_ai_interview_configs(
    _: UserOut = Depends(auth.require_recruiter),
):
    return storage.list_ai_interview_configs()


@app.put("/api/ai-interviews/configs/{job_id}", response_model=AIInterviewConfigOut)
def update_ai_interview_config(
    job_id: str,
    payload: AIInterviewConfigUpdateRequest,
    _: UserOut = Depends(auth.require_recruiter),
):
    job = storage.get_job(job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")
    return storage.upsert_ai_interview_config(job, payload)


@app.get("/api/ai-interviews", response_model=AIInterviewListResponse)
def list_ai_interviews(
    job_id: Optional[str] = None,
    status: Optional[str] = None,
    _: UserOut = Depends(auth.require_recruiter),
):
    all_sessions = storage.list_ai_interview_sessions(job_id=job_id)
    invited_count = sum(1 for s in all_sessions if s.status == "invited")
    in_progress_count = sum(1 for s in all_sessions if s.status == "in_progress")
    completed_count = sum(1 for s in all_sessions if s.status == "completed")

    filtered = (
        [s for s in all_sessions if s.status == status]
        if status in ("invited", "in_progress", "completed")
        else all_sessions
    )
    return AIInterviewListResponse(
        invited_count=invited_count,
        in_progress_count=in_progress_count,
        completed_count=completed_count,
        total_count=len(all_sessions),
        sessions=filtered,
    )


@app.post("/api/ai-interviews", response_model=AIInterviewSessionOut, status_code=201)
async def create_ai_interview(
    payload: AIInterviewCreateRequest,
    _: UserOut = Depends(auth.require_recruiter),
):
    job = storage.get_job(payload.job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")

    config = storage.get_ai_interview_config(job.id)
    if not config:
        raise HTTPException(status_code=404, detail="AI interview config not found.")

    candidate_name = payload.candidate_name.strip()
    candidate_email = payload.candidate_email.strip().lower()
    resume_score = payload.resume_score
    resume_text = payload.resume_text or ""

    if payload.application_id:
        apps = storage.list_applications_for_job(job.id)
        matched_app = next((a for a in apps if a.id == payload.application_id), None)
        if matched_app:
            candidate_name = matched_app.full_name.strip()
            candidate_email = matched_app.email.strip().lower()
            resume_score = matched_app.match_score
            if not resume_text and matched_app.extracted_text:
                resume_text = matched_app.extracted_text

    questions = await ai_interview.generate_interview_questions(
        job=job,
        config=config,
        resume_text=resume_text,
        override_focus_areas=payload.custom_focus_areas,
        override_num_questions=payload.num_questions,
        override_difficulty=payload.difficulty,
    )

    now = datetime.now(timezone.utc).isoformat()
    focus = (
        [s.strip() for s in payload.custom_focus_areas if s.strip()]
        if payload.custom_focus_areas is not None
        else list(config.focus_areas)
    ) or list(job.required_skills[:5])

    session = AIInterviewSessionOut(
        id=f"aiint-{uuid.uuid4().hex[:10]}",
        job_id=job.id,
        job_title=job.title,
        candidate_name=candidate_name,
        candidate_email=candidate_email,
        application_id=payload.application_id,
        resume_score=resume_score,
        status="invited",
        ai_interview_score=None,
        recommendation="Awaiting Response",
        moved_to_round_2=False,
        bot_persona=config.bot_persona,
        difficulty=payload.difficulty or config.difficulty,
        duration_minutes=config.duration_minutes,
        passing_score=config.passing_score,
        focus_areas=focus,
        questions=questions,
        messages=[],
        current_question_index=0,
        evaluation=None,
        invited_at=now,
        started_at=None,
        completed_at=None,
        updated_at=now,
    )
    return storage.save_ai_interview_session(session)


@app.get("/api/ai-interviews/{session_id}", response_model=AIInterviewSessionOut)
def get_ai_interview_detail(
    session_id: str,
    _: UserOut = Depends(auth.require_recruiter),
):
    session = storage.get_ai_interview_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="AI interview session not found.")
    return session


@app.post("/api/ai-interviews/{session_id}/resend", response_model=AIInterviewSessionOut)
def resend_ai_interview_link(
    session_id: str,
    _: UserOut = Depends(auth.require_recruiter),
):
    session = storage.get_ai_interview_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="AI interview session not found.")
    session.updated_at = datetime.now(timezone.utc).isoformat()
    return storage.save_ai_interview_session(session)


@app.post("/api/ai-interviews/{session_id}/move-round-2", response_model=AIInterviewSessionOut)
def move_ai_interview_to_round_2(
    session_id: str,
    _: UserOut = Depends(auth.require_recruiter),
):
    session = storage.get_ai_interview_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="AI interview session not found.")
    session.moved_to_round_2 = True
    session.updated_at = datetime.now(timezone.utc).isoformat()
    return storage.save_ai_interview_session(session)


@app.delete("/api/ai-interviews/{session_id}")
def delete_ai_interview(
    session_id: str,
    _: UserOut = Depends(auth.require_recruiter),
):
    if not storage.delete_ai_interview_session(session_id):
        raise HTTPException(status_code=404, detail="AI interview session not found.")
    return {"deleted": True, "id": session_id}


@app.get("/api/candidate/ai-interviews", response_model=List[AIInterviewRoomOut])
def get_candidate_ai_interviews(
    current_user: UserOut = Depends(auth.require_candidate),
):
    email_low = current_user.email.strip().lower()
    sessions = [
        s for s in storage.list_ai_interview_sessions()
        if s.candidate_email.strip().lower() == email_low
    ]
    return [_to_room_out(s) for s in sessions]


@app.get("/api/ai-interviews/room/{session_id}", response_model=AIInterviewRoomOut)
def get_ai_interview_room(session_id: str):
    session = storage.get_ai_interview_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="AI interview session not found.")
    return _to_room_out(session)


@app.post("/api/ai-interviews/room/{session_id}/start", response_model=AIInterviewRoomOut)
def start_ai_interview_room(session_id: str):
    session = storage.get_ai_interview_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="AI interview session not found.")

    if session.status == "invited":
        now = datetime.now(timezone.utc).isoformat()
        session.status = "in_progress"
        session.recommendation = "In Session"
        session.started_at = now
        session.updated_at = now
        session.current_question_index = 0

        if session.questions:
            first_q = session.questions[0]
            greeting = (
                f"Hi {session.candidate_name}! I'm your AI {session.bot_persona} for the {session.job_title} position. "
                f"We'll go through {len(session.questions)} questions together. Let's get started!\n\n"
                f"Question 1 of {len(session.questions)}: {first_q.prompt}"
            )
            session.messages.append(
                AIInterviewMessage(
                    id=f"msg-{uuid.uuid4().hex[:8]}",
                    sender="bot",
                    content=greeting,
                    question_id=first_q.id,
                    created_at=now,
                )
            )
        storage.save_ai_interview_session(session)

    return _to_room_out(session)


@app.post("/api/ai-interviews/room/{session_id}/answer", response_model=AIInterviewRoomOut)
async def submit_ai_interview_answer(
    session_id: str,
    payload: AIInterviewAnswerRequest,
):
    session = storage.get_ai_interview_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="AI interview session not found.")
    if session.status == "completed":
        return _to_room_out(session)

    now = datetime.now(timezone.utc).isoformat()
    if session.status == "invited":
        session.status = "in_progress"
        session.started_at = now

    q_idx = session.current_question_index
    current_q = session.questions[q_idx] if q_idx < len(session.questions) else None

    session.messages.append(
        AIInterviewMessage(
            id=f"msg-{uuid.uuid4().hex[:8]}",
            sender="candidate",
            content=payload.answer.strip(),
            question_id=current_q.id if current_q else None,
            created_at=now,
        )
    )

    next_idx = q_idx + 1
    if next_idx < len(session.questions):
        next_q = session.questions[next_idx]
        session.current_question_index = next_idx
        session.recommendation = "In Session"
        session.updated_at = now
        session.messages.append(
            AIInterviewMessage(
                id=f"msg-{uuid.uuid4().hex[:8]}",
                sender="bot",
                content=(
                    f"Thanks for sharing that! Let's move to the next question.\n\n"
                    f"Question {next_idx + 1} of {len(session.questions)}: {next_q.prompt}"
                ),
                question_id=next_q.id,
                created_at=now,
            )
        )
    else:
        job = storage.get_job(session.job_id)
        if not job:
            raise HTTPException(status_code=404, detail="Associated job not found.")
        evaluation = await ai_interview.evaluate_interview_session(
            job=job,
            questions=session.questions,
            messages=session.messages,
            passing_score=session.passing_score,
        )
        session.status = "completed"
        session.current_question_index = len(session.questions)
        session.ai_interview_score = evaluation.overall_score
        session.recommendation = evaluation.recommendation
        session.evaluation = evaluation
        session.completed_at = now
        session.updated_at = now
        session.messages.append(
            AIInterviewMessage(
                id=f"msg-{uuid.uuid4().hex[:8]}",
                sender="bot",
                content=(
                    f"Thank you, {session.candidate_name}! You've completed all {len(session.questions)} questions "
                    f"for the {session.job_title} AI Interview. Your responses have been evaluated and shared with the hiring team."
                ),
                question_id=None,
                created_at=now,
            )
        )

    storage.save_ai_interview_session(session)
    return _to_room_out(session)


@app.post("/api/ai-interviews/room/{session_id}/clarify", response_model=AIInterviewRoomOut)
def clarify_ai_interview_question(session_id: str):
    session = storage.get_ai_interview_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="AI interview session not found.")
    if session.status != "in_progress":
        return _to_room_out(session)

    idx = session.current_question_index
    cur_q = session.questions[idx] if 0 <= idx < len(session.questions) else None
    if not cur_q:
        return _to_room_out(session)

    now = datetime.now(timezone.utc).isoformat()
    hints = ", ".join(cur_q.expected_points[:3]) if cur_q.expected_points else cur_q.topic
    session.messages.append(
        AIInterviewMessage(
            id=f"msg-{uuid.uuid4().hex[:8]}",
            sender="bot",
            content=(
                f"Of course! For this {cur_q.topic} question, feel free to focus on a concrete example "
                f"from your past work—covering the context, key trade-offs ({hints}), and measurable outcome."
            ),
            question_id=cur_q.id,
            created_at=now,
        )
    )
    session.updated_at = now
    storage.save_ai_interview_session(session)
    return _to_room_out(session)


@app.post("/api/ai-interviews/room/{session_id}/end", response_model=AIInterviewRoomOut)
async def end_ai_interview_room(session_id: str):
    session = storage.get_ai_interview_session(session_id)
    if not session:
        raise HTTPException(status_code=404, detail="AI interview session not found.")
    if session.status == "completed":
        return _to_room_out(session)

    job = storage.get_job(session.job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Associated job not found.")

    now = datetime.now(timezone.utc).isoformat()
    evaluation = await ai_interview.evaluate_interview_session(
        job=job,
        questions=session.questions,
        messages=session.messages,
        passing_score=session.passing_score,
    )
    session.status = "completed"
    session.ai_interview_score = evaluation.overall_score
    session.recommendation = evaluation.recommendation
    session.evaluation = evaluation
    session.completed_at = now
    session.updated_at = now
    session.messages.append(
        AIInterviewMessage(
            id=f"msg-{uuid.uuid4().hex[:8]}",
            sender="bot",
            content=(
                f"Interview ended. Thank you, {session.candidate_name}! Your responses so far have been evaluated "
                f"and recorded for the hiring team."
            ),
            question_id=None,
            created_at=now,
        )
    )
    storage.save_ai_interview_session(session)
    return _to_room_out(session)


