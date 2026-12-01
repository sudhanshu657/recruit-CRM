import re
from datetime import datetime
from typing import Dict, List, Optional, Tuple

import httpx

from .models import (
    CandidateProfile,
    EducationEntry,
    ExperienceEntry,
    JobPost,
    ScoreBreakdown,
)

SKILL_ALIASES: Dict[str, List[str]] = {
    "javascript": ["javascript", "js", "ecmascript", "es6"],
    "typescript": ["typescript", "ts"],
    "react": ["react", "reactjs", "react.js"],
    "next.js": ["next.js", "nextjs", "next js"],
    "node.js": ["node.js", "nodejs", "node js"],
    "python": ["python", "python3"],
    "fastapi": ["fastapi", "fast api"],
    "django": ["django"],
    "flask": ["flask"],
    "sql": ["sql", "mysql", "sqlite", "t-sql"],
    "postgresql": ["postgresql", "postgres", "psql"],
    "mongodb": ["mongodb", "mongo"],
    "redis": ["redis"],
    "docker": ["docker", "dockerfile", "containers"],
    "kubernetes": ["kubernetes", "k8s"],
    "aws": ["aws", "amazon web services", "ec2", "s3", "lambda"],
    "gcp": ["gcp", "google cloud"],
    "azure": ["azure", "microsoft azure"],
    "git": ["git", "github", "gitlab"],
    "ci/cd": ["ci/cd", "cicd", "github actions", "jenkins"],
    "html": ["html", "html5"],
    "css": ["css", "css3", "scss", "sass"],
    "tailwind css": ["tailwind", "tailwind css", "tailwindcss"],
    "rest apis": ["rest", "rest api", "rest apis", "restful"],
    "graphql": ["graphql"],
    "pytorch": ["pytorch", "torch"],
    "tensorflow": ["tensorflow", "tf"],
    "transformers": ["transformers", "huggingface transformers"],
    "hugging face": ["hugging face", "huggingface", "hf"],
    "nlp": ["nlp", "natural language processing"],
    "llms": ["llm", "llms", "large language models", "qwen", "llama", "gpt", "gemini"],
    "rag": ["rag", "retrieval augmented generation"],
    "langchain": ["langchain"],
    "onnx": ["onnx", "onnxruntime"],
    "vector databases": ["vector database", "vector databases", "pinecone", "qdrant", "chroma", "faiss", "pgvector"],
    "pandas": ["pandas"],
    "numpy": ["numpy"],
    "scikit-learn": ["scikit-learn", "sklearn"],
    "power bi": ["power bi", "powerbi"],
    "tableau": ["tableau"],
    "excel": ["excel", "spreadsheets"],
    "statistics": ["statistics", "statistical analysis"],
    "data visualization": ["data visualization", "matplotlib", "seaborn", "plotly"],
    "pytest": ["pytest", "unit testing"],
    "jest": ["jest"],
    "playwright": ["playwright"],
    "accessibility": ["accessibility", "a11y", "wcag"],
    "agile": ["agile", "scrum", "kanban"],
    "product strategy": ["product strategy", "product vision"],
    "roadmapping": ["roadmap", "roadmapping"],
    "user research": ["user research", "customer interviews"],
    "stakeholder management": ["stakeholder management", "cross-functional"],
    "a/b testing": ["a/b testing", "ab testing", "experimentation"],
    "figma": ["figma"],
    "linux": ["linux", "bash", "shell"],
    "java": ["java"],
    "c++": ["c++"],
    "c#": ["c#", "csharp"],
    ".net": [".net", "dotnet", "asp.net"],
    "spring boot": ["spring boot", "springboot"],
    "expressjs": ["express", "expressjs", "express.js"],
    "redux": ["redux", "redux toolkit"],
    "go": ["golang", "go"],
}

_ALIAS_LOOKUP: Dict[str, List[str]] = {}
for _canonical, _aliases in SKILL_ALIASES.items():
    _group = list(dict.fromkeys([_canonical, *_aliases]))
    for _term in _group:
        _ALIAS_LOOKUP[_term] = _group

STOPWORDS = {
    "the", "and", "for", "with", "that", "this", "from", "will", "have", "your",
    "are", "our", "you", "work", "team", "role", "experience", "building", "using",
    "build", "maintain", "strong", "ability", "years", "including", "across",
}


def _normalize(text: str) -> str:
    return re.sub(r"\s+", " ", text.lower()).strip()


def _skill_in_text(skill: str, text_lower: str) -> bool:
    norm = _normalize(skill)
    candidates = _ALIAS_LOOKUP.get(norm, [norm])
    for term in candidates:
        escaped = re.escape(term)
        # Allow punctuation boundaries like Node.js / C++
        pattern = rf"(?<![a-z0-9]){escaped}(?![a-z0-9])"
        if re.search(pattern, text_lower):
            return True
    return False


def _extract_contact_and_name(lines: List[str], raw_text: str) -> Tuple[str, Optional[str], Optional[str]]:
    email_match = re.search(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", raw_text)
    phone_match = re.search(r"(?:\+?\d{1,3}[\s.-]?)?(?:\(?\d{3}\)?[\s.-]?)\d{3}[\s.-]?\d{4}", raw_text)
    email = email_match.group(0) if email_match else None
    phone = phone_match.group(0).strip() if phone_match else None

    name = "Candidate"
    for line in lines[:8]:
        clean = line.strip(" #*-•|")
        if not clean or len(clean) > 60:
            continue
        if "@" in clean or "http" in clean.lower() or re.search(r"\d{4}", clean):
            continue
        if clean.lower() in {"resume", "curriculum vitae", "cv", "profile", "summary"}:
            continue
        words = clean.split()
        if 1 <= len(words) <= 5 and all(re.match(r"^[A-Za-z.'-]+$", w) for w in words):
            name = clean
            break

    return name, email, phone


def _extract_experience_years(raw_text: str) -> float:
    explicit_matches = re.findall(
        r"(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:experience|exp)?",
        raw_text.lower(),
    )
    explicit_years = max((float(m) for m in explicit_matches), default=0.0)

    current_year = datetime.now().year
    ranges = re.findall(
        r"\b(20\d{2}|19\d{2})\s*[-–—to]+\s*(present|current|now|20\d{2}|19\d{2})\b",
        raw_text.lower(),
    )
    total_span = 0.0
    seen_spans = set()
    for start_s, end_s in ranges:
        start_y = int(start_s)
        end_y = current_year if end_s in {"present", "current", "now"} else int(end_s)
        if 1980 <= start_y <= end_y <= current_year + 1:
            span = (start_y, end_y)
            if span not in seen_spans:
                seen_spans.add(span)
                total_span += max(0.5, float(end_y - start_y))

    estimated = max(explicit_years, min(total_span, 35.0))
    return round(estimated, 1)


def _extract_sections(lines: List[str]) -> Tuple[List[ExperienceEntry], List[EducationEntry]]:
    exp_entries: List[ExperienceEntry] = []
    edu_entries: List[EducationEntry] = []

    edu_keywords = ("bachelor", "master", "b.tech", "b.e", "b.s", "m.s", "m.tech", "mba", "ph.d", "phd", "university", "college", "institute")
    role_keywords = ("engineer", "developer", "analyst", "manager", "scientist", "intern", "architect", "lead", "consultant", "designer")

    for line in lines:
        clean = line.strip(" -•*#")
        if not clean or len(clean) < 6:
            continue
        low = clean.lower()
        if any(k in low for k in edu_keywords) and len(edu_entries) < 4:
            year_match = re.search(r"\b(19\d{2}|20\d{2})\b", clean)
            edu_entries.append(
                EducationEntry(
                    degree=clean[:120],
                    institution="",
                    year=year_match.group(0) if year_match else "",
                )
            )
        elif (
            any(k in low for k in role_keywords)
            and re.search(r"\b(19\d{2}|20\d{2}|present|current)\b", low)
            and len(exp_entries) < 6
        ):
            exp_entries.append(
                ExperienceEntry(
                    role=clean[:120],
                    company="",
                    duration="",
                    highlights=[],
                )
            )

    return exp_entries, edu_entries


def _verdict_for_score(score: int) -> str:
    if score >= 80:
        return "Strong Match"
    if score >= 65:
        return "Good Fit"
    if score >= 45:
        return "Partial Match"
    return "Low Match"


def score_locally(resume_text: str, job: JobPost) -> Tuple[CandidateProfile, ScoreBreakdown]:
    text_lower = resume_text.lower()
    lines = [ln.strip() for ln in resume_text.splitlines() if ln.strip()]

    name, email, phone = _extract_contact_and_name(lines, resume_text)
    total_years = _extract_experience_years(resume_text)
    exp_entries, edu_entries = _extract_sections(lines)

    # Detect all known skills + job-specific skills
    detected_skills: List[str] = []
    seen_norm = set()

    for canonical in SKILL_ALIASES:
        if _skill_in_text(canonical, text_lower):
            display = canonical.title() if canonical.islower() and len(canonical) > 3 else canonical.upper() if len(canonical) <= 3 else canonical
            # Prefer clean display casing from known dict
            pretty_map = {
                "javascript": "JavaScript",
                "typescript": "TypeScript",
                "react": "React",
                "next.js": "Next.js",
                "node.js": "Node.js",
                "python": "Python",
                "fastapi": "FastAPI",
                "postgresql": "PostgreSQL",
                "mongodb": "MongoDB",
                "sql": "SQL",
                "html": "HTML",
                "css": "CSS",
                "tailwind css": "Tailwind CSS",
                "rest apis": "REST APIs",
                "graphql": "GraphQL",
                "pytorch": "PyTorch",
                "tensorflow": "TensorFlow",
                "hugging face": "Hugging Face",
                "nlp": "NLP",
                "llms": "LLMs",
                "rag": "RAG",
                "onnx": "ONNX",
                "aws": "AWS",
                "gcp": "GCP",
                "ci/cd": "CI/CD",
                "power bi": "Power BI",
                "a/b testing": "A/B Testing",
                "c++": "C++",
            }
            label = pretty_map.get(canonical, display)
            if canonical not in seen_norm:
                seen_norm.add(canonical)
                detected_skills.append(label)

    matched_required: List[str] = []
    missing_required: List[str] = []
    for req in job.required_skills:
        if _skill_in_text(req, text_lower):
            matched_required.append(req)
            if _normalize(req) not in seen_norm:
                seen_norm.add(_normalize(req))
                detected_skills.append(req)
        else:
            missing_required.append(req)

    matched_preferred: List[str] = []
    for pref in job.preferred_skills:
        if _skill_in_text(pref, text_lower):
            matched_preferred.append(pref)
            if _normalize(pref) not in seen_norm:
                seen_norm.add(_normalize(pref))
                detected_skills.append(pref)

    job_skill_norms = {_normalize(s) for s in job.required_skills + job.preferred_skills}
    extra_skills = [s for s in detected_skills if _normalize(s) not in job_skill_norms]

    # 1. Skills score (0-100)
    if job.required_skills:
        req_ratio = len(matched_required) / len(job.required_skills)
        if job.preferred_skills:
            pref_ratio = len(matched_preferred) / len(job.preferred_skills)
            skills_score = round((0.82 * req_ratio + 0.18 * pref_ratio) * 100)
        else:
            skills_score = round(req_ratio * 100)
    else:
        skills_score = min(100, 40 + len(detected_skills) * 8)

    # 2. Experience score (0-100)
    min_exp = job.min_experience_years
    if min_exp <= 0:
        experience_score = 90 if total_years >= 0 else 75
    elif total_years >= min_exp:
        experience_score = 100
    elif total_years > 0:
        ratio = total_years / min_exp
        experience_score = max(25, min(95, round(ratio * 95)))
    else:
        experience_score = 35

    # 3. Role & description alignment score (0-100)
    job_tokens = {
        tok
        for tok in re.findall(r"[a-z]{4,}", f"{job.title} {job.description} {job.education}".lower())
        if tok not in STOPWORDS
    }
    resume_tokens = set(re.findall(r"[a-z]{4,}", text_lower))
    if job_tokens:
        overlap = len(job_tokens & resume_tokens) / max(1, min(len(job_tokens), 25))
        role_fit_score = min(100, max(30, round(overlap * 100)))
    else:
        role_fit_score = 70

    overall_score = max(
        0,
        min(100, round(0.55 * skills_score + 0.30 * experience_score + 0.15 * role_fit_score)),
    )

    strengths: List[str] = []
    if matched_required:
        strengths.append(
            f"Matches {len(matched_required)} of {len(job.required_skills)} required skills ({', '.join(matched_required[:5])})."
        )
    if matched_preferred:
        strengths.append(f"Brings preferred skills: {', '.join(matched_preferred[:4])}.")
    if total_years >= min_exp and min_exp > 0:
        strengths.append(f"Meets experience requirement ({total_years} yrs vs {min_exp} yrs required).")

    gaps: List[str] = []
    if missing_required:
        gaps.append(f"Missing required skills: {', '.join(missing_required[:6])}.")
    if min_exp > 0 and total_years < min_exp:
        gaps.append(f"Estimated {total_years} yrs experience is below the {min_exp} yrs requirement.")
    if not strengths:
        strengths.append("Resume parsed cleanly; review raw extracted text for non-standard skill phrasing.")

    verdict = _verdict_for_score(overall_score)
    recommendation = (
        f"{name} achieved an overall match score of {overall_score}/100 ({verdict}) for {job.title}. "
        f"Skills alignment is {skills_score}/100 and experience alignment is {experience_score}/100."
    )

    summary_snippet = " ".join(lines[:3])[:260]
    candidate = CandidateProfile(
        name=name,
        email=email,
        phone=phone,
        location=None,
        summary=summary_snippet,
        total_experience_years=total_years,
        skills=detected_skills,
        experience_entries=exp_entries,
        education_entries=edu_entries,
    )

    scoring = ScoreBreakdown(
        overall_score=overall_score,
        skills_score=skills_score,
        experience_score=experience_score,
        role_fit_score=role_fit_score,
        verdict=verdict,
        matched_required_skills=matched_required,
        missing_required_skills=missing_required,
        matched_preferred_skills=matched_preferred,
        extra_skills=extra_skills[:12],
        strengths=strengths,
        gaps=gaps,
        recommendation=recommendation,
        engine_used="local-heuristic",
    )

    return candidate, scoring


async def test_kaggle_connection(kaggle_url: str) -> Tuple[bool, Optional[str], str]:
    clean_url = kaggle_url.strip().rstrip("/")
    if not clean_url.startswith(("http://", "https://")):
        return False, None, "URL must start with http:// or https://"

    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get(f"{clean_url}/health")
            resp.raise_for_status()
            payload = resp.json()
            return True, payload.get("model", "Qwen (Kaggle)"), "Connected to Kaggle Qwen server"
    except Exception as exc:
        return False, None, f"Could not reach Kaggle endpoint: {exc}"


def _dedupe_skills(items: List[str]) -> List[str]:
    seen = set()
    out: List[str] = []
    for raw in items:
        s = str(raw).strip()
        if not s:
            continue
        key = _normalize(s)
        if key not in seen:
            seen.add(key)
            out.append(s)
    return out


def _reconcile_required_skills(
    matched_raw: List[str],
    missing_raw: List[str],
    resume_text: str,
    required_skills: List[str],
) -> Tuple[List[str], List[str]]:
    text_lower = resume_text.lower()
    matched = _dedupe_skills(matched_raw)
    missing = _dedupe_skills(missing_raw)

    matched_keys = {_normalize(s) for s in matched}
    missing_keys = {_normalize(s) for s in missing}
    overlap = matched_keys & missing_keys

    for key in overlap:
        if _skill_in_text(key, text_lower):
            missing = [s for s in missing if _normalize(s) != key]
        else:
            matched = [s for s in matched if _normalize(s) != key]

    # Ensure every required skill from the job post appears in exactly one list
    final_matched_keys = {_normalize(s) for s in matched}
    final_missing_keys = {_normalize(s) for s in missing}
    for req in required_skills:
        rk = _normalize(req)
        if rk not in final_matched_keys and rk not in final_missing_keys:
            if _skill_in_text(req, text_lower):
                matched.append(req)
                final_matched_keys.add(rk)
            else:
                missing.append(req)
                final_missing_keys.add(rk)

    return matched, missing


def _clamp_int(value: object, default: int = 0) -> int:
    try:
        return max(0, min(100, int(round(float(value)))))  # type: ignore[arg-type]
    except Exception:
        return default


async def score_with_kaggle_qwen(
    resume_text: str,
    job: JobPost,
    kaggle_url: str,
) -> Tuple[CandidateProfile, ScoreBreakdown]:
    clean_url = kaggle_url.strip().rstrip("/")
    payload = {
        "resume_text": resume_text,
        "job": {
            "title": job.title,
            "department": job.department,
            "min_experience_years": job.min_experience_years,
            "education": job.education,
            "required_skills": job.required_skills,
            "preferred_skills": job.preferred_skills,
            "description": job.description,
        },
    }

    async with httpx.AsyncClient(timeout=120.0) as client:
        resp = await client.post(f"{clean_url}/score", json=payload)
        resp.raise_for_status()
        data = resp.json()

    cand_raw = data.get("candidate", {}) or {}
    score_raw = data.get("scoring", {}) or {}

    exp_entries = [
        ExperienceEntry(
            role=str(item.get("role", "")),
            company=str(item.get("company", "")),
            duration=str(item.get("duration", "")),
            highlights=[str(h) for h in (item.get("highlights") or [])],
        )
        for item in (cand_raw.get("experience_entries") or [])
        if isinstance(item, dict)
    ]

    edu_entries = [
        EducationEntry(
            degree=str(item.get("degree", "")),
            institution=str(item.get("institution", "")),
            year=str(item.get("year", "")),
        )
        for item in (cand_raw.get("education_entries") or [])
        if isinstance(item, dict)
    ]

    try:
        years = float(cand_raw.get("total_experience_years", 0.0) or 0.0)
    except Exception:
        years = 0.0

    candidate = CandidateProfile(
        name=str(cand_raw.get("name") or "Candidate"),
        email=cand_raw.get("email"),
        phone=cand_raw.get("phone"),
        location=cand_raw.get("location"),
        summary=str(cand_raw.get("summary") or ""),
        total_experience_years=round(max(0.0, years), 1),
        skills=[str(s) for s in (cand_raw.get("skills") or [])],
        experience_entries=exp_entries,
        education_entries=edu_entries,
    )

    overall = _clamp_int(score_raw.get("overall_score"), 0)
    matched_req, missing_req = _reconcile_required_skills(
        [str(s) for s in (score_raw.get("matched_required_skills") or [])],
        [str(s) for s in (score_raw.get("missing_required_skills") or [])],
        resume_text,
        job.required_skills,
    )
    scoring = ScoreBreakdown(
        overall_score=overall,
        skills_score=_clamp_int(score_raw.get("skills_score"), overall),
        experience_score=_clamp_int(score_raw.get("experience_score"), overall),
        role_fit_score=_clamp_int(score_raw.get("role_fit_score"), overall),
        verdict=str(score_raw.get("verdict") or _verdict_for_score(overall)),
        matched_required_skills=matched_req,
        missing_required_skills=missing_req,
        matched_preferred_skills=_dedupe_skills([str(s) for s in (score_raw.get("matched_preferred_skills") or [])]),
        extra_skills=_dedupe_skills([str(s) for s in (score_raw.get("extra_skills") or [])]),
        strengths=[str(s) for s in (score_raw.get("strengths") or [])],
        gaps=[str(s) for s in (score_raw.get("gaps") or [])],
        recommendation=str(score_raw.get("recommendation") or ""),
        engine_used="kaggle-qwen",
    )

    return candidate, scoring
