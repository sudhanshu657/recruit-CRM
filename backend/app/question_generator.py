import json
import os
import re
import uuid
from typing import Dict, List, Optional, Tuple

import httpx

from .models import AIGenerateQuestionType, AssessmentQuestion, QuestionType

# Curated technical question bank organized by topic keywords
_CURATED_BANK: Dict[str, List[dict]] = {
    "sql": [
        {
            "prompt": "Which SQL clause is used to filter aggregated groups created by GROUP BY?",
            "single_options": ["WHERE", "HAVING", "ORDER BY", "DISTINCT"],
            "single_correct": [1],
            "multi_prompt": "Select all SQL clauses used when aggregating and filtering grouped query results:",
            "multi_options": ["GROUP BY", "HAVING", "WHERE", "TRUNCATE"],
            "multi_correct": [0, 1, 2],
        },
        {
            "prompt": "Which type of SQL JOIN returns all rows from the left table and matched rows from the right table?",
            "single_options": ["INNER JOIN", "LEFT JOIN", "RIGHT JOIN", "CROSS JOIN"],
            "single_correct": [1],
            "multi_prompt": "Which of the following are valid SQL JOIN types?",
            "multi_options": ["INNER JOIN", "LEFT OUTER JOIN", "CROSS JOIN", "LINK JOIN"],
            "multi_correct": [0, 1, 2],
        },
        {
            "prompt": "What is the primary purpose of a database index in SQL?",
            "single_options": [
                "Encrypt column values automatically",
                "Speed up data retrieval operations on indexed columns",
                "Prevent NULL values from being inserted",
                "Compress table rows on disk",
            ],
            "single_correct": [1],
            "multi_prompt": "Select all true statements about SQL indexes:",
            "multi_options": [
                "Improves SELECT query lookup speed",
                "Can slow down INSERT and UPDATE operations",
                "Automatically removes duplicate tables",
                "B-Tree is a common index data structure",
            ],
            "multi_correct": [0, 1, 3],
        },
        {
            "prompt": "Which SQL constraint uniquely identifies each record in a table and disallows NULL values?",
            "single_options": ["FOREIGN KEY", "CHECK", "PRIMARY KEY", "DEFAULT"],
            "single_correct": [2],
            "multi_prompt": "Select all valid SQL table constraints:",
            "multi_options": ["PRIMARY KEY", "UNIQUE", "FOREIGN KEY", "ORDER BY"],
            "multi_correct": [0, 1, 2],
        },
        {
            "prompt": "Which SQL window function assigns a unique sequential integer to each row within a partition without gaps?",
            "single_options": ["RANK()", "DENSE_RANK()", "ROW_NUMBER()", "NTILE()"],
            "single_correct": [2],
            "multi_prompt": "Which of the following are SQL window/ranking functions?",
            "multi_options": ["ROW_NUMBER()", "RANK()", "DENSE_RANK()", "GROUP_CONCAT()"],
            "multi_correct": [0, 1, 2],
        },
        {
            "prompt": "Which SQL command removes all rows from a table quickly without logging individual row deletions?",
            "single_options": ["DELETE", "TRUNCATE", "DROP", "REMOVE"],
            "single_correct": [1],
            "multi_prompt": "Select all statements that accurately compare DELETE and TRUNCATE in SQL:",
            "multi_options": [
                "DELETE supports a WHERE clause",
                "TRUNCATE removes all rows in a table",
                "DROP deletes both data and table structure",
                "TRUNCATE modifies individual rows by primary key",
            ],
            "multi_correct": [0, 1, 2],
        },
        {
            "prompt": "What does the COALESCE(a, b, c) function return in SQL?",
            "single_options": [
                "The sum of all arguments",
                "The first non-NULL expression in the list",
                "The last expression even if NULL",
                "A concatenated string of all values",
            ],
            "single_correct": [1],
            "multi_prompt": "Which SQL functions or operators handle NULL values?",
            "multi_options": ["COALESCE()", "IS NULL", "IS NOT NULL", "COUNT(*) ignores NULLs in rows"],
            "multi_correct": [0, 1, 2],
        },
    ],
    "python": [
        {
            "prompt": "Which Python data structure is ordered, mutable, and allows duplicate elements?",
            "single_options": ["tuple", "set", "list", "frozenset"],
            "single_correct": [2],
            "multi_prompt": "Select all mutable built-in collection types in Python:",
            "multi_options": ["list", "dict", "set", "tuple"],
            "multi_correct": [0, 1, 2],
        },
        {
            "prompt": "What does the Python `with` statement primarily ensure when working with resources like files?",
            "single_options": [
                "Runs code in parallel threads",
                "Guarantees cleanup via context manager __exit__",
                "Caches file contents in memory",
                "Converts binary files to UTF-8",
            ],
            "single_correct": [1],
            "multi_prompt": "Select all accurate statements about Python context managers:",
            "multi_options": [
                "Implement __enter__ and __exit__",
                "Can be created using @contextlib.contextmanager",
                "Ensure resources are released even if an exception occurs",
                "Require asyncio to function",
            ],
            "multi_correct": [0, 1, 2],
        },
        {
            "prompt": "In FastAPI, which library is used under the hood for request/response schema validation?",
            "single_options": ["Marshmallow", "Pydantic", "SQLAlchemy", "Jinja2"],
            "single_correct": [1],
            "multi_prompt": "Select all key features built into FastAPI:",
            "multi_options": [
                "Automatic OpenAPI/Swagger docs",
                "Pydantic type validation",
                "Async endpoint support",
                "Built-in browser DOM rendering",
            ],
            "multi_correct": [0, 1, 2],
        },
        {
            "prompt": "What is the time complexity on average for looking up a key in a Python dict?",
            "single_options": ["O(1)", "O(log n)", "O(n)", "O(n log n)"],
            "single_correct": [0],
            "multi_prompt": "Select all valid Python dictionary methods:",
            "multi_options": [".get()", ".items()", ".setdefault()", ".append()"],
            "multi_correct": [0, 1, 2],
        },
    ],
    "react": [
        {
            "prompt": "Which React Hook is used to synchronize a component with an external system or side effect after render?",
            "single_options": ["useMemo", "useEffect", "useRef", "useId"],
            "single_correct": [1],
            "multi_prompt": "Select all built-in React Hooks:",
            "multi_options": ["useState", "useEffect", "useMemo", "useRouteGuard"],
            "multi_correct": [0, 1, 2],
        },
        {
            "prompt": "Why should each item in a rendered React list have a stable `key` prop?",
            "single_options": [
                "To encrypt component props",
                "To help React identify which items changed, were added, or removed",
                "To automatically sort array elements",
                "To enable CSS grid styling",
            ],
            "single_correct": [1],
            "multi_prompt": "Select all best practices for React rendering performance:",
            "multi_options": [
                "Use stable unique IDs for list keys",
                "Avoid mutating state objects directly",
                "Use useMemo for expensive derived calculations",
                "Call setState unconditionally inside render",
            ],
            "multi_correct": [0, 1, 2],
        },
        {
            "prompt": "In Next.js App Router, which directive marks a file as a Client Component?",
            "single_options": ["'use server'", "'use client'", "'use browser'", "'use static'"],
            "single_correct": [1],
            "multi_prompt": "Select all features provided by Next.js App Router:",
            "multi_options": [
                "File-system based routing",
                "Server and Client Components",
                "Nested layouts",
                "Built-in SQL database engine",
            ],
            "multi_correct": [0, 1, 2],
        },
    ],
    "java": [
        {
            "prompt": "Which Java collection class provides O(1) average lookup and does not guarantee insertion order?",
            "single_options": ["TreeMap", "HashMap", "LinkedList", "ArrayList"],
            "single_correct": [1],
            "multi_prompt": "Select all interfaces/classes in the Java Collections Framework:",
            "multi_options": ["List", "Set", "Map", "ThreadPool"],
            "multi_correct": [0, 1, 2],
        },
        {
            "prompt": "What does the `final` keyword mean when applied to a Java class?",
            "single_options": [
                "The class cannot be instantiated",
                "The class cannot be subclassed/inherited",
                "All methods become asynchronous",
                "Fields are automatically serialized",
            ],
            "single_correct": [1],
            "multi_prompt": "Select all valid uses of the `final` keyword in Java:",
            "multi_options": [
                "Preventing variable reassignment",
                "Preventing method overriding",
                "Preventing class inheritance",
                "Releasing heap memory manually",
            ],
            "multi_correct": [0, 1, 2],
        },
    ],
    "general": [
        {
            "prompt": "Which HTTP method is idempotent and typically used to replace or update an existing resource?",
            "single_options": ["POST", "PUT", "CONNECT", "TRACE"],
            "single_correct": [1],
            "multi_prompt": "Select all HTTP status code ranges and their meanings:",
            "multi_options": [
                "2xx indicates success",
                "4xx indicates client error",
                "5xx indicates server error",
                "3xx indicates database timeout",
            ],
            "multi_correct": [0, 1, 2],
        },
        {
            "prompt": "Which data structure operates in First-In, First-Out (FIFO) order?",
            "single_options": ["Stack", "Queue", "Binary Heap", "Hash Table"],
            "single_correct": [1],
            "multi_prompt": "Select all linear data structures:",
            "multi_options": ["Array", "Linked List", "Queue", "Binary Search Tree"],
            "multi_correct": [0, 1, 2],
        },
    ],
}


def _topic_keywords(prompt: str) -> List[str]:
    low = prompt.lower()
    matched: List[str] = []
    if any(k in low for k in ("sql", "database", "mysql", "postgres", "query", "join", "table", "index")):
        matched.append("sql")
    if any(k in low for k in ("python", "fastapi", "django", "flask", "pandas")):
        matched.append("python")
    if any(k in low for k in ("react", "next", "frontend", "typescript", "javascript", "ui", "hook")):
        matched.append("react")
    if any(k in low for k in ("java", "spring", "jvm", "oop")):
        matched.append("java")
    matched.append("general")
    return matched


def _resolve_q_type(requested: AIGenerateQuestionType, index: int) -> QuestionType:
    if requested == "single_choice":
        return "single_choice"
    if requested == "multiple_choice":
        return "multiple_choice"
    return "single_choice" if index % 2 == 0 else "multiple_choice"


def _build_local_ai_questions(
    *,
    prompt: str,
    num_questions: int,
    question_type: AIGenerateQuestionType,
    marks_per_question: int,
    existing_prompts: List[str],
) -> List[AssessmentQuestion]:
    existing_norm = {p.strip().lower() for p in existing_prompts if p.strip()}
    topics = _topic_keywords(prompt)
    pool: List[dict] = []
    for t in topics:
        pool.extend(_CURATED_BANK.get(t, []))

    generated: List[AssessmentQuestion] = []
    used_prompts = set(existing_norm)

    for item in pool:
        if len(generated) >= num_questions:
            break
        q_type = _resolve_q_type(question_type, len(generated))
        q_prompt = (
            item["prompt"]
            if q_type == "single_choice"
            else item.get("multi_prompt", item["prompt"])
        )
        if q_prompt.strip().lower() in used_prompts:
            continue

        options = (
            item["single_options"]
            if q_type == "single_choice"
            else item.get("multi_options", item["single_options"])
        )
        correct = (
            item["single_correct"]
            if q_type == "single_choice"
            else item.get("multi_correct", item["single_correct"])
        )
        used_prompts.add(q_prompt.strip().lower())
        generated.append(
            AssessmentQuestion(
                id=f"q-{uuid.uuid4().hex[:8]}",
                prompt=q_prompt,
                question_type=q_type,
                options=list(options),
                correct_options=list(correct),
                marks=marks_per_question,
            )
        )

    # Synthesize additional topic-focused questions if more are needed
    clean_topic = re.sub(r"\s+", " ", prompt.strip()).rstrip(".")
    aspect_templates = [
        ("core concept and execution flow", "Applying the documented specification directly", "Ignoring input edge cases", "Hardcoding environment values", "Bypassing validation checks"),
        ("error handling and edge cases", "Validating inputs and returning clear diagnostics", "Silently ignoring failures", "Skipping boundary checks", "Disabling logging completely"),
        ("performance and scalability", "Analyzing bottlenecks and optimizing hot paths", "Duplicating state unnecessarily", "Running blocking I/O on main loop", "Removing all indexes and caches"),
        ("security and data integrity", "Enforcing least-privilege and strict validation", "Storing plain-text secrets", "Trusting unvalidated client input", "Disabling authentication checks"),
        ("maintainability and testing", "Writing modular units with automated tests", "Duplicating business logic everywhere", "Skipping regression checks", "Using global mutable state"),
    ]

    idx_counter = 0
    while len(generated) < num_questions:
        aspect, good1, bad1, bad2, bad3 = aspect_templates[idx_counter % len(aspect_templates)]
        idx_counter += 1
        q_type = _resolve_q_type(question_type, len(generated))
        variant_num = len(generated) + 1
        if q_type == "single_choice":
            q_prompt = f"Regarding {clean_topic} ({aspect}) [Set {variant_num}], which approach represents best engineering practice?"
            options = [good1, bad1, bad2, bad3]
            correct = [0]
        else:
            q_prompt = f"When working with {clean_topic} ({aspect}) [Set {variant_num}], select all recommended practices:"
            options = [
                good1,
                "Document assumptions and verify edge cases",
                bad1,
                bad2,
            ]
            correct = [0, 1]

        generated.append(
            AssessmentQuestion(
                id=f"q-{uuid.uuid4().hex[:8]}",
                prompt=q_prompt,
                question_type=q_type,
                options=options,
                correct_options=correct,
                marks=marks_per_question,
            )
        )

    return generated


async def _try_gemini_generation(
    *,
    prompt: str,
    num_questions: int,
    question_type: AIGenerateQuestionType,
    marks_per_question: int,
) -> Optional[List[AssessmentQuestion]]:
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if not api_key:
        return None

    type_instruction = (
        "All questions must be single_choice (exactly 1 correct option index)."
        if question_type == "single_choice"
        else "All questions must be multiple_choice (at least 2 correct option indices)."
        if question_type == "multiple_choice"
        else "Mix single_choice and multiple_choice questions."
    )

    system_prompt = (
        f"Generate {num_questions} technical assessment questions on the topic: {prompt}.\n"
        f"{type_instruction}\n"
        "Return ONLY valid JSON array of objects, each with keys:\n"
        '{"prompt": string, "question_type": "single_choice"|"multiple_choice", '
        '"options": [string, string, string, string], "correct_options": [int]}\n'
        "No markdown fences or extra commentary."
    )

    url = (
        "https://generativelanguage.googleapis.com/v1beta/models/"
        f"gemini-2.0-flash:generateContent?key={api_key}"
    )
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                url,
                json={"contents": [{"parts": [{"text": system_prompt}]}]},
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

            out: List[AssessmentQuestion] = []
            for idx, raw in enumerate(parsed[:num_questions]):
                opts = [str(o).strip() for o in (raw.get("options") or []) if str(o).strip()]
                if len(opts) < 2 or not str(raw.get("prompt") or "").strip():
                    continue
                qt = raw.get("question_type")
                if qt not in ("single_choice", "multiple_choice"):
                    qt = _resolve_q_type(question_type, idx)
                corr = sorted({int(c) for c in (raw.get("correct_options") or []) if 0 <= int(c) < len(opts)})
                if not corr:
                    corr = [0]
                if qt == "single_choice":
                    corr = [corr[0]]
                out.append(
                    AssessmentQuestion(
                        id=f"q-{uuid.uuid4().hex[:8]}",
                        prompt=str(raw["prompt"]).strip(),
                        question_type=qt,
                        options=opts,
                        correct_options=corr,
                        marks=marks_per_question,
                    )
                )
            return out if len(out) == num_questions else None
    except Exception:
        return None


async def generate_questions(
    *,
    prompt: str,
    num_questions: int,
    question_type: AIGenerateQuestionType,
    marks_per_question: int,
    existing_prompts: Optional[List[str]] = None,
) -> Tuple[List[AssessmentQuestion], str]:
    llm_result = await _try_gemini_generation(
        prompt=prompt,
        num_questions=num_questions,
        question_type=question_type,
        marks_per_question=marks_per_question,
    )
    if llm_result:
        return llm_result, "gemini"

    local_result = _build_local_ai_questions(
        prompt=prompt,
        num_questions=num_questions,
        question_type=question_type,
        marks_per_question=marks_per_question,
        existing_prompts=existing_prompts or [],
    )
    return local_result, "built-in-ai"
