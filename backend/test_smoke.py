import asyncio
import io
import uuid
import zipfile
from datetime import datetime, timezone
from docx import Document
from fastapi import HTTPException

from backend.app import auth, scorer, storage
from backend.app.main import (
    auth_me,
    build_bulk_report,
    create_assessment,
    create_job,
    delete_assessment_by_id,
    delete_document_template_endpoint,
    delete_job,
    download_all_job_resumes,
    download_application_resume,
    generate_assessment_questions,
    generate_document_endpoint,
    get_application_counts,
    get_assessment_by_id,
    get_assessments,
        get_candidate_applications,
    get_candidate_assessment_detail,
    get_candidate_assessments,
    get_email_settings,
    get_job_applications,
    get_job_pipeline,
    get_jobs,
    get_templates,
    health,
    login,
    patch_pipeline_candidate,
    proceed_to_pipeline,
    remove_pipeline_candidate,
    signup,
    start_candidate_assessment,
    submit_candidate_assessment_endpoint,
    update_assessment_by_id,
    update_email_settings,
    update_job_pipeline,
    upload_document_template,
)
from backend.app.models import (
    AssessmentAnswerSubmission,
    AssessmentCreateRequest,
    AssessmentGenerateRequest,
    AssessmentQuestion,
    AssessmentSubmitRequest,
    AssessmentUpdateRequest,
    DocumentGenerateRequest,
    EmailSettingsUpdateRequest,
    JobCreateRequest,
    LoginRequest,
    ParseAndScoreResponse,
    PipelineCandidateUpdateRequest,
    PipelineRound,
    PipelineUpdateRequest,
    ProceedCandidateRequest,
    SignupRequest,
)
from backend.app.resume_parser import extract_resume_text


def main() -> None:
    h = health()
    assert h["status"] == "ok", h
    print("HEALTH:", h)

    # Verify auth: signup (recruiter & candidate), hashed password, login, and role guard
    suffix = uuid.uuid4().hex[:6]
    recruiter_email = f"recruiter_{suffix}@example.com"
    candidate_email = f"candidate_{suffix}@example.com"
    created_user_ids = []

    try:
        rec_auth = signup(
            SignupRequest(
                full_name="Test Recruiter",
                email=recruiter_email,
                phone="+1 555-111-2222",
                password="secret123",
                role="recruiter",
            )
        )
        created_user_ids.append(rec_auth.user.id)
        assert rec_auth.user.role == "recruiter"

        cand_auth = signup(
            SignupRequest(
                full_name="Test Candidate",
                email=candidate_email,
                phone="+1 555-333-4444",
                password="secret123",
                role="candidate",
            )
        )
        created_user_ids.append(cand_auth.user.id)
        assert cand_auth.user.role == "candidate"

        # Duplicate email rejected
        try:
            signup(
                SignupRequest(
                    full_name="Dup",
                    email=recruiter_email,
                    phone="+1 555-111-2222",
                    password="secret123",
                    role="recruiter",
                )
            )
            raise AssertionError("Expected 409 for duplicate email")
        except HTTPException as exc:
            assert exc.status_code == 409

        # Login + wrong password check
        logged_in = login(LoginRequest(email=recruiter_email, password="secret123"))
        assert logged_in.user.id == rec_auth.user.id
        decoded = auth.decode_access_token(logged_in.access_token)
        assert decoded["sub"] == rec_auth.user.id
        assert auth_me(logged_in.user).email == recruiter_email

        try:
            login(LoginRequest(email=recruiter_email, password="wrongpassword"))
            raise AssertionError("Expected 401 for wrong password")
        except HTTPException as exc:
            assert exc.status_code == 401

        # Role enforcement: candidate blocked from recruiter routes, recruiter allowed
        assert auth.require_recruiter(rec_auth.user).id == rec_auth.user.id
        try:
            auth.require_recruiter(cand_auth.user)
            raise AssertionError("Expected 403 for candidate accessing recruiter dependency")
        except HTTPException as exc:
            assert exc.status_code == 403
        try:
            auth.require_candidate(rec_auth.user)
            raise AssertionError("Expected 403 for recruiter accessing candidate dependency")
        except HTTPException as exc:
            assert exc.status_code == 403
        print("AUTH & ROLE CHECKS PASSED")

        templates = get_templates(rec_auth.user)
        assert len(templates) == 6
        print("TEMPLATES:", len(templates))

        jobs = get_jobs(rec_auth.user)
        assert len(jobs) >= 2
        print("JOBS:", len(jobs))

        created = create_job(
            JobCreateRequest(
                title="Full-Stack Smoke Test Role",
                department="Engineering",
                min_experience_years=2.0,
                required_skills=["Next.js", "ReactJS", "TypeScript", "Python", "FastAPI", "SQL", "REST APIs"],
                preferred_skills=["Tailwind", "Docker"],
                description="Build full-stack AI apps using Next.js, React, Python, and FastAPI.",
            ),
            rec_auth.user,
        )
        assert created.id.startswith("job-")

        try:
            doc = Document()
            doc.add_paragraph("Alex Rivera")
            doc.add_paragraph("alex.rivera@example.com")
            doc.add_paragraph(
                "Full-Stack Engineer with 4 years of experience in Next.js, React, TypeScript, "
                "Python, FastAPI, SQL, Docker, and Tailwind CSS."
            )
            buf = io.BytesIO()
            doc.save(buf)
            extracted, parser_used = extract_resume_text("alex_resume.docx", buf.getvalue())
            assert "Alex Rivera" in extracted
            print("DOCX PARSER:", parser_used)

            candidate, score = scorer.score_locally(extracted, created)
            assert "ReactJS" in score.matched_required_skills, score.matched_required_skills
            assert "Tailwind" in score.matched_preferred_skills, score.matched_preferred_skills
            print("SCORE:", score.overall_score, score.verdict, "matched:", score.matched_required_skills)

            sample_resumes = [
                ("junior_dev.txt", "Sam Lee\nsam@example.com\nJunior developer with 1 year of HTML, CSS, JavaScript."),
                (
                    "top_match.txt",
                    "Priya Sharma\npriya@example.com\nSenior Full-Stack Engineer with 5 years of experience in Next.js, React, TypeScript, Python, FastAPI, REST APIs, SQL, Tailwind CSS, Docker.",
                ),
                (
                    "mid_match.txt",
                    "Chris Kim\nchris@example.com\nBackend Engineer with 3 years of Python, FastAPI, SQL, REST APIs, Docker experience.",
                ),
                (
                    "frontend_only.txt",
                    "Maya Lin\nmaya@example.com\nFrontend Engineer with 2 years of React, Next.js, TypeScript, Tailwind CSS experience.",
                ),
            ]

            scored_items = []
            for fname, raw_text in sample_resumes:
                text, p_used = extract_resume_text(fname, raw_text.encode("utf-8"))
                cand, sc = scorer.score_locally(text, created)
                scored_items.append(
                    ParseAndScoreResponse(
                        result_id=f"res-{fname}",
                        job_id=created.id,
                        job_title=created.title,
                        filename=fname,
                        raw_text=text,
                        parser_used=p_used,
                        candidate=cand,
                        scoring=sc,
                        created_at=datetime.now(timezone.utc).isoformat(),
                    )
                )

            report = build_bulk_report(
                job=created,
                scored_items=scored_items,
                failed_files=[],
                total_uploaded=len(sample_resumes),
                top_n=3,
            )
            assert report.total_uploaded == 4
            assert report.total_scored == 4
            assert len(report.top_matches) == 3
            assert report.top_matches[0].rank == 1
            assert report.top_matches[0].result.candidate.name == "Priya Sharma"
            print(
                "BULK TOP 3:",
                [(m.rank, m.result.candidate.name, m.result.scoring.overall_score) for m in report.top_matches],
            )

            app_resume_bytes = (
                "Priya Sharma\npriya@example.com\n+91 9876543210\n"
                "4 years experience with Next.js, React, TypeScript, Python, FastAPI, SQL, REST APIs."
            ).encode("utf-8")
            _, app_score = scorer.score_locally(app_resume_bytes.decode("utf-8"), created)
            saved_app = storage.save_application(
                job=created,
                full_name="Priya Sharma",
                email="priya@example.com",
                phone="+91 9876543210",
                location="Bengaluru",
                experience_years=4.0,
                portfolio_url="https://github.com/priya",
                cover_note="Excited to apply!",
                resume_filename="priya_resume.txt",
                resume_content_type="text/plain",
                resume_bytes=app_resume_bytes,
                scoring=app_score,
                extracted_text=app_resume_bytes.decode("utf-8"),
                applicant_user_id=cand_auth.user.id,
            )
            apps_for_job = get_job_applications(created.id, rec_auth.user)
            assert len(apps_for_job) == 1
            assert apps_for_job[0].id == saved_app.id
            counts = get_application_counts(rec_auth.user)
            assert counts.get(created.id) == 1

            single_dl = download_application_resume(saved_app.id, rec_auth.user)
            assert single_dl.body == app_resume_bytes

            zip_dl = download_all_job_resumes(created.id, rec_auth.user)
            with zipfile.ZipFile(io.BytesIO(zip_dl.body), "r") as zf:
                names = zf.namelist()
                assert len(names) == 1
                assert zf.read(names[0]) == app_resume_bytes
            print("APPLICATIONS & ZIP EXPORT:", len(apps_for_job), "zip entries:", names)

            # Verify Hiring Pipeline workflow: default rounds -> customize rounds -> proceed -> schedule/move/hire -> remove
            default_pipe = get_job_pipeline(created.id, rec_auth.user)
            assert len(default_pipe.rounds) == 4, default_pipe.rounds
            assert default_pipe.candidates == []

            custom_rounds = [
                PipelineRound(id="round-phone", title="Phone Screening", round_type="Phone Call", description="Quick intro call"),
                PipelineRound(
                    id="round-tech",
                    title="Technical Assessment",
                    round_type="Technical",
                    description="System & coding check",
                    assessment_id="asmt-demo1234",
                    assessment_title="SQL Technical Set",
                ),
                PipelineRound(id="round-hr", title="HR & Offer", round_type="HR Round", description="Final culture & offer"),
            ]
            updated_pipe = update_job_pipeline(created.id, PipelineUpdateRequest(rounds=custom_rounds), rec_auth.user)
            assert updated_pipe.rounds[1].assessment_id == "asmt-demo1234"
            assert updated_pipe.rounds[1].assessment_title == "SQL Technical Set"
            assert [r.id for r in updated_pipe.rounds] == ["round-phone", "round-tech", "round-hr"]

            # Verify candidate initially sees "applied" with NO pipeline rounds revealed yet
            cand_hist_applied = get_candidate_applications(cand_auth.user)
            assert len(cand_hist_applied) == 1
            assert cand_hist_applied[0].application_id == saved_app.id
            assert cand_hist_applied[0].stage_status == "applied"
            assert cand_hist_applied[0].rounds == []

            proceeded = proceed_to_pipeline(
                created.id,
                ProceedCandidateRequest(
                    candidate_name="Priya Sharma",
                    email="priya@example.com",
                    phone="+91 9876543210",
                    match_score=88,
                    source="application",
                    source_id=saved_app.id,
                ),
                rec_auth.user,
            )
            assert proceeded.current_round_id == "round-phone"
            assert proceeded.status == "in_progress"

            # Proceeding same candidate again should be idempotent
            proceeded_again = proceed_to_pipeline(
                created.id,
                ProceedCandidateRequest(
                    candidate_name="Priya Sharma",
                    email="priya@example.com",
                    phone="+91 9876543210",
                    match_score=88,
                    source="application",
                    source_id=saved_app.id,
                ),
                rec_auth.user,
            )
            assert proceeded_again.id == proceeded.id

            moved = patch_pipeline_candidate(
                proceeded.id,
                PipelineCandidateUpdateRequest(
                    current_round_id="round-tech",
                    status="in_progress",
                    scheduled_at="2026-12-10T11:30",
                    interviewer="Alex Rivera",
                    meeting_link="https://meet.google.com/abc-defg-hij",
                    notes="Strong FastAPI fundamentals",
                ),
                rec_auth.user,
            )
            assert moved.current_round_id == "round-tech"
            assert moved.interviewer == "Alex Rivera"

            cand_hist_moved = get_candidate_applications(cand_auth.user)
            assert cand_hist_moved[0].stage_status == "in_progress"
            assert len(cand_hist_moved[0].rounds) == 3
            assert cand_hist_moved[0].current_round_id == "round-tech"
            assert cand_hist_moved[0].current_round_title == "Technical Assessment"
            assert cand_hist_moved[0].interviewer == "Alex Rivera"

            # Verify candidate assigned assessments when current round has linked assessment
            linked_asmt = create_assessment(
                AssessmentCreateRequest(
                    title="Round 2 SQL Screening",
                    duration_minutes=20,
                    passing_marks=5,
                    description="Answer all SQL questions.",
                    questions=[
                        AssessmentQuestion(
                            prompt="Which keyword sorts query results?",
                            question_type="single_choice",
                            options=["SORT BY", "ORDER BY", "GROUP BY", "ALIGN BY"],
                            correct_options=[1],
                            marks=5,
                        )
                    ],
                ),
                rec_auth.user,
            )
            try:
                update_job_pipeline(
                    created.id,
                    PipelineUpdateRequest(
                        rounds=[
                            PipelineRound(id="round-phone", title="Phone Screening", round_type="Phone Call"),
                            PipelineRound(
                                id="round-tech",
                                title="Technical Assessment",
                                round_type="Technical",
                                assessment_id=linked_asmt.id,
                                assessment_title=linked_asmt.title,
                            ),
                            PipelineRound(id="round-hr", title="HR & Offer", round_type="HR Round"),
                        ]
                    ),
                    rec_auth.user,
                )
                cand_asmts = get_candidate_assessments(cand_auth.user)
                assert len(cand_asmts) == 1
                assert cand_asmts[0].assessment_id == linked_asmt.id
                assert cand_asmts[0].round_title == "Technical Assessment"
                asmt_detail = get_candidate_assessment_detail(linked_asmt.id, cand_auth.user)
                assert asmt_detail.question_count == 1
                paper = start_candidate_assessment(linked_asmt.id, cand_auth.user)
                assert len(paper.questions) == 1
                assert not hasattr(paper.questions[0], "correct_options")
                sub_res = submit_candidate_assessment_endpoint(
                    linked_asmt.id,
                    AssessmentSubmitRequest(
                        answers=[
                            AssessmentAnswerSubmission(
                                question_id=paper.questions[0].id,
                                selected_options=[1],
                            )
                        ],
                        time_taken_seconds=42,
                    ),
                    cand_auth.user,
                )
                assert sub_res.score_obtained == 5
                assert sub_res.passed is True
                cand_asmts_after = get_candidate_assessments(cand_auth.user)
                assert cand_asmts_after[0].status == "completed"
                assert cand_asmts_after[0].score_obtained == 5
                assert cand_asmts_after[0].passed is True
            finally:
                storage.delete_assessment_submissions(linked_asmt.id)
                delete_assessment_by_id(linked_asmt.id, rec_auth.user)

            hired = patch_pipeline_candidate(
                proceeded.id,
                PipelineCandidateUpdateRequest(current_round_id="round-hr", status="hired"),
                rec_auth.user,
            )
            assert hired.status == "hired"

            cand_hist_hired = get_candidate_applications(cand_auth.user)
            assert cand_hist_hired[0].stage_status == "hired"

            removed_pipe_cand = remove_pipeline_candidate(proceeded.id, rec_auth.user)
            assert removed_pipe_cand["deleted"] is True
            print("HIRING PIPELINE & CANDIDATE TRACKING:", len(updated_pipe.rounds), "rounds, applied->in_progress->hired OK")

            # Verify Recruiter Assessment Library: create metadata first -> then add questions on dedicated route
            asmt = create_assessment(
                AssessmentCreateRequest(
                    title="SQL Question",
                    description="Write the test carefully",
                    duration_minutes=15,
                    passing_marks=10,
                ),
                rec_auth.user,
            )
            try:
                assert asmt.id.startswith("asmt-")
                assert asmt.passing_marks == 10
                assert asmt.total_marks == 0
                assert asmt.questions == []

                fetched_asmt = get_assessment_by_id(asmt.id, rec_auth.user)
                assert fetched_asmt.title == "SQL Question"
                all_asmts = get_assessments(rec_auth.user)
                assert any(a.id == asmt.id for a in all_asmts)

                updated_asmt = update_assessment_by_id(
                    asmt.id,
                    AssessmentUpdateRequest(
                        questions=[
                            AssessmentQuestion(
                                prompt="Which SQL clause is used to filter grouped rows?",
                                question_type="single_choice",
                                options=["WHERE", "HAVING", "GROUP BY", "ORDER BY"],
                                correct_options=[1],
                                marks=5,
                            ),
                            AssessmentQuestion(
                                prompt="Select all valid SQL JOIN types:",
                                question_type="multiple_choice",
                                options=["INNER JOIN", "LEFT JOIN", "CROSS JOIN", "MERGE JOINED"],
                                correct_options=[0, 1, 2],
                                marks=10,
                            ),
                        ]
                    ),
                    rec_auth.user,
                )
                assert updated_asmt.passing_marks == 10
                assert updated_asmt.total_marks == 15
                assert len(updated_asmt.questions) == 2

                ai_res = asyncio.run(
                    generate_assessment_questions(
                        asmt.id,
                        AssessmentGenerateRequest(
                            prompt="SQL joins and indexing",
                            num_questions=3,
                            question_type="mixed",
                            marks_per_question=1,
                        ),
                        rec_auth.user,
                    )
                )
                assert len(ai_res.added_question_ids) == 3
                assert len(ai_res.assessment.questions) == 5
                assert ai_res.assessment.total_marks == 18
                print("ASSESSMENTS LIBRARY:", asmt.id, "total_marks:", ai_res.assessment.total_marks, "2-step + AI gen OK")
            finally:
                del_asmt = delete_assessment_by_id(asmt.id, rec_auth.user)
                assert del_asmt["deleted"] is True

            # Verify Email Settings persistence + all centralized email templates
            from backend.app.mail.templates import (
                build_application_received_email,
                build_candidate_rejected_email,
                build_candidate_shortlisted_email,
                build_interview_scheduled_email,
                build_job_posted_email,
                build_pipeline_round_advanced_email,
            )

            orig_email_settings = get_email_settings(rec_auth.user)
            try:
                toggled = update_email_settings(
                    EmailSettingsUpdateRequest(email_enabled=not orig_email_settings.email_enabled),
                    rec_auth.user,
                )
                assert toggled.email_enabled == (not orig_email_settings.email_enabled)
                subj1, txt1, html1 = build_job_posted_email(rec_auth.user.full_name, created)
                assert created.title in subj1 and created.id in txt1 and "Job Post Published" in html1
                subj2, txt2, html2 = build_application_received_email(
                    cand_auth.user.full_name, created, "app-test123"
                )
                assert created.title in subj2 and "app-test123" in txt2 and "Application Confirmed" in html2
                sample_round = PipelineRound(
                    id="r1",
                    title="Technical Screening",
                    round_type="Technical",
                    description="Core problem solving",
                )
                subj3, txt3, html3 = build_candidate_shortlisted_email(
                    cand_auth.user.full_name, created, sample_round
                )
                assert "Technical Screening" in subj3 and "shortlisted" in txt3.lower() and "Shortlisted" in html3
                subj4, txt4, html4 = build_pipeline_round_advanced_email(
                    cand_auth.user.full_name, created, sample_round, is_hired=False
                )
                assert "Congratulations" in subj4 and "Technical Screening" in txt4 and "Next Round" in html4
                subj5, txt5, html5 = build_candidate_rejected_email(
                    cand_auth.user.full_name, created
                )
                assert created.title in subj5 and "personally" in txt5.lower() and "Thank You" in html5
                subj6, txt6, html6 = build_interview_scheduled_email(
                    cand_auth.user.full_name,
                    created,
                    sample_round,
                    scheduled_at="Dec 10, 2026 at 11:00 AM IST",
                    interviewer="Rahul Verma",
                    meeting_link="https://meet.google.com/abc-defg-hij",
                )
                assert "Interview Scheduled" in subj6 and "Rahul Verma" in txt6 and "meet.google.com/abc-defg-hij" in html6
                print("EMAIL SETTINGS & 6 TEMPLATES OK")
            finally:
                update_email_settings(
                    EmailSettingsUpdateRequest(email_enabled=orig_email_settings.email_enabled),
                    rec_auth.user,
                )

            # Verify Document Template upload + {{key}} auto-fill generation
            from fastapi import UploadFile

            tpl_doc = Document()
            tpl_doc.add_paragraph(
                "Offer for {{candidate_name}} as {{job_title}} joining {{date_of_joining}}."
            )
            tpl_buf = io.BytesIO()
            tpl_doc.save(tpl_buf)
            tpl_buf.seek(0)
            up_file = UploadFile(filename="offer_tpl.docx", file=tpl_buf)
            created_tpl = asyncio.run(
                upload_document_template(
                    name="Standard Offer Letter",
                    category="Offer Letter",
                    file=up_file,
                    current_user=rec_auth.user,
                )
            )
            try:
                assert "candidate_name" in created_tpl.detected_keys
                assert "date_of_joining" in created_tpl.detected_keys
                gen_resp = generate_document_endpoint(
                    created_tpl.id,
                    DocumentGenerateRequest(
                        values={
                            "candidate_name": "Priya Sharma",
                            "job_title": created.title,
                            "date_of_joining": "Jan 15, 2027",
                        }
                    ),
                    rec_auth.user,
                )
                filled_doc = Document(io.BytesIO(gen_resp.body))
                filled_text = "\n".join(p.text for p in filled_doc.paragraphs)
                assert "Priya Sharma" in filled_text
                assert created.title in filled_text
                assert "Jan 15, 2027" in filled_text
                print("DOCUMENT TEMPLATES OK:", created_tpl.id)
            finally:
                del_tpl = delete_document_template_endpoint(created_tpl.id, rec_auth.user)
                assert del_tpl["deleted"] is True

            print("ALL SMOKE CHECKS PASSED")
        finally:
            db_url = storage._database_url()
            if db_url:
                import psycopg
                with psycopg.connect(db_url) as conn:
                    with conn.cursor() as cur:
                        cur.execute("DELETE FROM pipeline_candidates WHERE job_id = %s", (created.id,))
                        cur.execute("DELETE FROM job_pipelines WHERE job_id = %s", (created.id,))
                        cur.execute("DELETE FROM applications WHERE job_id = %s", (created.id,))
                    conn.commit()
            deleted = delete_job(created.id, rec_auth.user)
            assert deleted["deleted"] is True
    finally:
        db_url = storage._database_url()
        if db_url and created_user_ids:
            import psycopg
            with psycopg.connect(db_url) as conn:
                with conn.cursor() as cur:
                    cur.execute("DELETE FROM users WHERE id = ANY(%s)", (created_user_ids,))
                conn.commit()


if __name__ == "__main__":
    main()
