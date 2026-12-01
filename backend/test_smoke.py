import io
from datetime import datetime, timezone
from docx import Document

from backend.app import scorer
from backend.app.main import (
    build_bulk_report,
    create_job,
    delete_job,
    get_jobs,
    get_templates,
    health,
)
from backend.app.models import JobCreateRequest, ParseAndScoreResponse
from backend.app.resume_parser import extract_resume_text


def main() -> None:
    h = health()
    assert h["status"] == "ok", h
    print("HEALTH:", h)

    templates = get_templates()
    assert len(templates) == 6
    print("TEMPLATES:", len(templates))

    jobs = get_jobs()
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
        )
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

        # Verify bulk ranking & Top 3 selection across 4 candidate resumes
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
        assert (
            report.all_ranked[0].result.scoring.overall_score
            >= report.all_ranked[1].result.scoring.overall_score
            >= report.all_ranked[2].result.scoring.overall_score
            >= report.all_ranked[3].result.scoring.overall_score
        )
        print(
            "BULK TOP 3:",
            [(m.rank, m.result.candidate.name, m.result.scoring.overall_score) for m in report.top_matches],
        )
        print("ALL SMOKE CHECKS PASSED")
    finally:
        deleted = delete_job(created.id)
        assert deleted["deleted"] is True


if __name__ == "__main__":
    main()
