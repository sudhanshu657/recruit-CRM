import json
import os
import re
import uuid
from typing import List, Optional, Tuple

import httpx

from .models import (
    AIInterviewConfigOut,
    AIInterviewDifficulty,
    AIInterviewEvaluation,
    AIInterviewMessage,
    AIInterviewQuestion,
    JobPost,
)


def _skill_question_bank(skill: str, difficulty: AIInterviewDifficulty, role_title: str) -> Tuple[str, List[str]]:
    s = skill.strip()
    low = s.lower()

    if "react" in low or "next" in low:
        if difficulty == "Senior":
            return (
                f"In {s}, how do you diagnose and eliminate unnecessary re-renders and hydration bottlenecks in a large production app?",
                ["profiling", "memoization", "server components", "state", "bundle", "rendering"],
            )
        return (
            f"Can you walk me through how you structure components and manage state in {s} for a complex user flow?",
            ["hooks", "state", "props", "components", "effect", "context", "performance"],
        )

    if "python" in low or "fastapi" in low:
        if difficulty == "Senior":
            return (
                f"When building high-throughput APIs with {s}, how do you handle async concurrency, database connection pooling, and background tasks?",
                ["async", "await", "pool", "concurrency", "worker", "queue", "latency"],
            )
        return (
            f"How do you design clean request validation, error handling, and service layers in {s}?",
            ["pydantic", "validation", "dependency", "status", "exception", "api", "schema"],
        )

    if "sql" in low or "postgres" in low or "database" in low:
        return (
            f"Tell me about a time you optimized a slow {s} query or redesigned a schema. What metrics or tools did you use?",
            ["index", "explain", "join", "query", "normalization", "latency", "scan"],
        )

    if "typescript" in low or "javascript" in low:
        return (
            f"How do you leverage {s} type safety and patterns to prevent runtime bugs across frontend and API boundaries?",
            ["types", "interface", "generics", "union", "narrowing", "validation", "runtime"],
        )

    if "docker" in low or "kubernetes" in low or "aws" in low or "ci/cd" in low:
        return (
            f"Describe how you use {s} in your deployment workflow to keep releases reliable and easy to roll back.",
            ["container", "pipeline", "health", "build", "deploy", "environment", "monitoring"],
        )

    if "llm" in low or "ai" in low or "hugging" in low or "ml" in low:
        return (
            f"How do you evaluate output quality, latency, and fallback behavior when integrating {s} into a user-facing product?",
            ["latency", "evaluation", "prompt", "fallback", "accuracy", "cost", "context"],
        )

    return (
        f"For the {role_title} role, describe a challenging project where you used {s}. What trade-offs did you make?",
        [s.lower(), "architecture", "trade-off", "testing", "scale", "impact"],
    )


async def _try_gemini_questions(
    job: JobPost,
    focus_areas: List[str],
    difficulty: AIInterviewDifficulty,
    num_questions: int,
    custom_instructions: str,
    resume_text: str,
) -> Optional[List[AIInterviewQuestion]]:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None

    resume_snippet = resume_text[:1500].strip() if resume_text else "Not provided."
    prompt = (
        f"You are an AI technical interviewer conducting a {difficulty}-level first-round interview for '{job.title}' ({job.department}).\n"
        f"Required skills: {', '.join(job.required_skills)}\n"
        f"Focus areas: {', '.join(focus_areas)}\n"
        f"Custom instructions: {custom_instructions or 'None'}\n"
        f"Candidate resume excerpt:\n{resume_snippet}\n\n"
        f"Generate {num_questions} conversational, resume-aware interview questions.\n"
        "Return ONLY a valid JSON array of objects with keys:\n"
        '{"prompt": string, "topic": string, "expected_points": [string, string, string]}\n'
        "No markdown fences."
    )
    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"gemini-2.0-flash:generateContent?key={api_key}"
    )
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                url,
                json={"contents": [{"parts": [{"text": prompt}]}]},
            )
            if resp.status_code != 200:
                return None
            data = resp.json()
            text = (
                data.get("candidates", [{}])[0]
                .get("content", {})
                .get("parts", [{}])[0]
                .get("text", "")
            )
            cleaned = re.sub(r"^```(?:json)?|```$", "", text.strip(), flags=re.MULTILINE).strip()
            parsed = json.loads(cleaned)
            if not isinstance(parsed, list):
                return None
            out: List[AIInterviewQuestion] = []
            for item in parsed[:num_questions]:
                q_prompt = str(item.get("prompt") or "").strip()
                if not q_prompt:
                    continue
                out.append(
                    AIInterviewQuestion(
                        id=f"iq-{uuid.uuid4().hex[:8]}",
                        prompt=q_prompt,
                        topic=str(item.get("topic") or "Technical").strip(),
                        expected_points=[
                            str(p).strip().lower()
                            for p in (item.get("expected_points") or [])
                            if str(p).strip()
                        ],
                    )
                )
            return out if len(out) >= 2 else None
    except Exception:
        return None


async def generate_interview_questions(
    job: JobPost,
    config: AIInterviewConfigOut,
    resume_text: str = "",
    override_focus_areas: Optional[List[str]] = None,
    override_num_questions: Optional[int] = None,
    override_difficulty: Optional[AIInterviewDifficulty] = None,
) -> List[AIInterviewQuestion]:
    focus_areas = [
        s.strip()
        for s in (override_focus_areas if override_focus_areas is not None else config.focus_areas)
        if s.strip()
    ]
    if not focus_areas:
        focus_areas = list(job.required_skills[:5]) or [job.title]

    difficulty = override_difficulty or config.difficulty
    num_questions = override_num_questions or config.num_questions

    llm_questions = await _try_gemini_questions(
        job=job,
        focus_areas=focus_areas,
        difficulty=difficulty,
        num_questions=num_questions,
        custom_instructions=config.custom_instructions,
        resume_text=resume_text,
    )
    if llm_questions:
        return llm_questions

    questions: List[AIInterviewQuestion] = []
    # Question 1: Resume & role motivation / background opener
    if resume_text.strip():
        questions.append(
            AIInterviewQuestion(
                id=f"iq-{uuid.uuid4().hex[:8]}",
                prompt=(
                    f"Based on your background and resume, what recent project best prepares you for our "
                    f"{job.title} role, and what was your direct ownership?"
                ),
                topic="Background & Ownership",
                expected_points=["project", "ownership", "architecture", "impact", "team", "built"],
            )
        )
    else:
        questions.append(
            AIInterviewQuestion(
                id=f"iq-{uuid.uuid4().hex[:8]}",
                prompt=(
                    f"To kick things off, tell me about a recent project relevant to {job.title} "
                    f"that you're proud of and what your specific contribution was."
                ),
                topic="Background & Ownership",
                expected_points=["project", "built", "designed", "impact", "ownership", "metric"],
            )
        )

    # Skill-specific questions
    idx = 0
    while len(questions) < num_questions - 1 and idx < len(focus_areas):
        skill = focus_areas[idx]
        q_text, expected = _skill_question_bank(skill, difficulty, job.title)
        questions.append(
            AIInterviewQuestion(
                id=f"iq-{uuid.uuid4().hex[:8]}",
                prompt=q_text,
                topic=skill,
                expected_points=expected,
            )
        )
        idx += 1

    # Fill any remaining slots with behavioral / problem-solving questions
    general_pool = [
        (
            f"Imagine you inherit a production service for {job.title} with recurring latency spikes and zero tests. "
            f"How would you prioritize your first week?",
            "Problem Solving",
            ["logs", "metrics", "profiling", "tests", "monitoring", "reproduce", "root cause"],
        ),
        (
            "Tell me about a technical disagreement you had with a teammate or stakeholder. How did you resolve it?",
            "Collaboration & Communication",
            ["data", "trade-off", "listen", "aligned", "outcome", "compromise"],
        ),
        (
            f"What aspect of our {job.title} role excites you most, and how do you keep your skills sharp?",
            "Role Alignment",
            ["learning", "product", "growth", "impact", "curiosity"],
        ),
    ]
    g_idx = 0
    while len(questions) < num_questions:
        q_text, topic, expected = general_pool[g_idx % len(general_pool)]
        questions.append(
            AIInterviewQuestion(
                id=f"iq-{uuid.uuid4().hex[:8]}",
                prompt=q_text,
                topic=topic,
                expected_points=expected,
            )
        )
        g_idx += 1

    return questions[:num_questions]


def _recommendation_for_score(score: int, passing_score: int) -> str:
    if score >= max(85, passing_score + 12):
        return "Strong Hire"
    if score >= passing_score:
        return "Hire"
    if score >= max(50, passing_score - 15):
        return "Maybe"
    return "No Hire"


async def evaluate_interview_session(
    job: JobPost,
    questions: List[AIInterviewQuestion],
    messages: List[AIInterviewMessage],
    passing_score: int = 70,
) -> AIInterviewEvaluation:
    candidate_msgs = [m for m in messages if m.sender == "candidate"]

    # Try Gemini evaluation if key is present
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if api_key and candidate_msgs:
        transcript = "\n".join(
            f"{'AI Bot' if m.sender == 'bot' else 'Candidate'}: {m.content}"
            for m in messages
        )
        prompt = (
            f"Evaluate this first-round AI interview for '{job.title}' (required skills: {', '.join(job.required_skills)}).\n"
            f"Passing score threshold: {passing_score}/100.\n\n"
            f"Transcript:\n{transcript[:6000]}\n\n"
            "Return ONLY valid JSON with keys:\n"
            '{"overall_score": int, "technical_score": int, "communication_score": int, '
            '"problem_solving_score": int, "recommendation": "Strong Hire"|"Hire"|"Maybe"|"No Hire", '
            '"strengths": [string], "gaps": [string], "summary": string}'
        )
        url = (
            "https://generativelanguage.googleapis.com/v1beta/models/"
            f"gemini-2.0-flash:generateContent?key={api_key}"
        )
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    url,
                    json={"contents": [{"parts": [{"text": prompt}]}]},
                )
                if resp.status_code == 200:
                    data = resp.json()
                    text = (
                        data.get("candidates", [{}])[0]
                        .get("content", {})
                        .get("parts", [{}])[0]
                        .get("text", "")
                    )
                    cleaned = re.sub(r"^```(?:json)?|```$", "", text.strip(), flags=re.MULTILINE).strip()
                    parsed = json.loads(cleaned)
                    overall = max(0, min(100, int(parsed.get("overall_score", 75))))
                    return AIInterviewEvaluation(
                        overall_score=overall,
                        technical_score=max(0, min(100, int(parsed.get("technical_score", overall)))),
                        communication_score=max(0, min(100, int(parsed.get("communication_score", overall)))),
                        problem_solving_score=max(0, min(100, int(parsed.get("problem_solving_score", overall)))),
                        recommendation=str(parsed.get("recommendation") or _recommendation_for_score(overall, passing_score)),
                        strengths=[str(s) for s in (parsed.get("strengths") or [])[:5]],
                        gaps=[str(g) for g in (parsed.get("gaps") or [])[:5]],
                        summary=str(parsed.get("summary") or "").strip(),
                        engine_used="gemini",
                    )
        except Exception:
            pass

    # Deterministic, transparent built-in AI evaluation
    if not candidate_msgs:
        return AIInterviewEvaluation(
            overall_score=0,
            technical_score=0,
            communication_score=0,
            problem_solving_score=0,
            recommendation="No Hire",
            strengths=[],
            gaps=["No interview responses were submitted."],
            summary="The interview session ended without candidate responses.",
            engine_used="built-in-ai",
        )

    total_words = 0
    matched_topics: List[str] = []
    missed_topics: List[str] = []
    tech_hits = 0
    tech_possible = 0

    for idx, q in enumerate(questions):
        ans = candidate_msgs[idx].content if idx < len(candidate_msgs) else ""
        ans_low = ans.lower()
        words = len(ans.split())
        total_words += words

        expected = q.expected_points or []
        hits = sum(1 for kw in expected if kw.lower() in ans_low)
        tech_hits += hits
        tech_possible += max(1, len(expected))

        if words >= 18 and (hits >= 1 or not expected):
            matched_topics.append(q.topic)
        else:
            missed_topics.append(q.topic)

    avg_words = total_words / max(1, len(candidate_msgs))
    depth_score = min(100, int(45 + min(avg_words, 60) * 0.85))
    keyword_ratio = tech_hits / max(1, tech_possible)
    technical_score = max(35, min(98, int(52 + keyword_ratio * 46)))
    communication_score = max(40, min(98, int(50 + min(avg_words, 55) * 0.85)))
    problem_solving_score = max(38, min(97, int((technical_score * 0.6) + (depth_score * 0.4))))
    overall = max(
        0,
        min(
            100,
            round(technical_score * 0.45 + problem_solving_score * 0.30 + communication_score * 0.25),
        ),
    )

    strengths = [
        f"Demonstrated solid clarity in {t}" for t in matched_topics[:3]
    ]
    if avg_words >= 25:
        strengths.append("Provided structured, detailed explanations with concrete context.")
    if not strengths:
        strengths.append("Completed all interview prompts.")

    gaps = [f"Could provide deeper technical specifics on {t}" for t in missed_topics[:3]]
    if avg_words < 15:
        gaps.append("Responses were brief; deeper examples would strengthen confidence.")

    rec = _recommendation_for_score(overall, passing_score)
    summary = (
        f"Candidate completed {len(candidate_msgs)}/{len(questions)} AI interview questions for {job.title} "
        f"with an overall score of {overall}/100 ({rec})."
    )

    return AIInterviewEvaluation(
        overall_score=overall,
        technical_score=technical_score,
        communication_score=communication_score,
        problem_solving_score=problem_solving_score,
        recommendation=rec,
        strengths=strengths,
        gaps=gaps,
        summary=summary,
        engine_used="built-in-ai",
    )
