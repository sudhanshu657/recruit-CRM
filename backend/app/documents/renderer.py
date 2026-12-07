"""Template placeholder extraction and DOCX/PDF document rendering."""

import io
import re
from typing import Dict, List, Tuple

from docx import Document
from pypdf import PdfReader

SYSTEM_TEMPLATE_KEYS: List[Dict[str, str]] = [
    {
        "key": "candidate_name",
        "token": "{{candidate_name}}",
        "label": "Candidate Name",
        "source": "hired_candidate",
    },
    {
        "key": "candidate_email",
        "token": "{{candidate_email}}",
        "label": "Candidate Email",
        "source": "hired_candidate",
    },
    {
        "key": "candidate_phone",
        "token": "{{candidate_phone}}",
        "label": "Phone Number",
        "source": "hired_candidate",
    },
    {
        "key": "job_title",
        "token": "{{job_title}}",
        "label": "Job Role",
        "source": "job",
    },
    {
        "key": "department",
        "token": "{{department}}",
        "label": "Department",
        "source": "job",
    },
    {
        "key": "location",
        "token": "{{location}}",
        "label": "Work Location",
        "source": "job",
    },
    {
        "key": "employment_type",
        "token": "{{employment_type}}",
        "label": "Employment Type",
        "source": "job",
    },
    {
        "key": "date_of_joining",
        "token": "{{date_of_joining}}",
        "label": "Date of Joining",
        "source": "custom",
    },
    {
        "key": "offer_date",
        "token": "{{offer_date}}",
        "label": "Offer Date",
        "source": "custom",
    },
    {
        "key": "compensation",
        "token": "{{compensation}}",
        "label": "Compensation / CTC",
        "source": "custom",
    },
    {
        "key": "company_name",
        "token": "{{company_name}}",
        "label": "Company Name",
        "source": "custom",
    },
]

_PLACEHOLDER_PATTERN = re.compile(r"\{\{\s*([a-zA-Z0-9_]+)\s*\}\}")


def _replace_placeholders(text: str, values: Dict[str, str]) -> str:
    def _sub(match: re.Match[str]) -> str:
        key = match.group(1).strip()
        if key in values:
            return str(values[key])
        return match.group(0)

    return _PLACEHOLDER_PATTERN.sub(_sub, text)


def _iter_paragraph_text_from_docx(raw_bytes: bytes) -> str:
    doc = Document(io.BytesIO(raw_bytes))
    chunks: List[str] = []
    for p in doc.paragraphs:
        if p.text.strip():
            chunks.append(p.text)
    for table in doc.tables:
        for row in table.rows:
            for cell in row.cells:
                for p in cell.paragraphs:
                    if p.text.strip():
                        chunks.append(p.text)
    return "\n".join(chunks)


def extract_template_text(filename: str, raw_bytes: bytes) -> Tuple[str, str]:
    """Return (extracted_text, file_type) from .docx, .pdf, or .txt/.md bytes."""
    lower = (filename or "").lower()
    if lower.endswith(".docx"):
        return _iter_paragraph_text_from_docx(raw_bytes), "docx"
    if lower.endswith(".pdf"):
        reader = PdfReader(io.BytesIO(raw_bytes))
        pages = [page.extract_text() or "" for page in reader.pages]
        return "\n".join(pages).strip(), "pdf"
    if lower.endswith(".txt") or lower.endswith(".md"):
        return raw_bytes.decode("utf-8", errors="replace"), "txt"
    raise ValueError("Unsupported template format. Please upload a .docx, .pdf, or .txt file.")


def extract_template_placeholders(text: str) -> List[str]:
    seen: List[str] = []
    for match in _PLACEHOLDER_PATTERN.finditer(text or ""):
        key = match.group(1).strip()
        if key and key not in seen:
            seen.append(key)
    return seen


def _replace_in_paragraph(paragraph, values: Dict[str, str]) -> None:
    full_text = paragraph.text
    if "{{" not in full_text:
        return
    updated = _replace_placeholders(full_text, values)
    if updated == full_text:
        return
    if paragraph.runs:
        paragraph.runs[0].text = updated
        for run in paragraph.runs[1:]:
            run.text = ""
    else:
        paragraph.text = updated


def _replace_in_table(table, values: Dict[str, str]) -> None:
    for row in table.rows:
        for cell in row.cells:
            for p in cell.paragraphs:
                _replace_in_paragraph(p, values)
            for nested in cell.tables:
                _replace_in_table(nested, values)


def render_document_bytes(
    *,
    file_type: str,
    raw_bytes: bytes,
    extracted_text: str,
    values: Dict[str, str],
) -> Tuple[bytes, str, str]:
    """
    Fill all {{key}} placeholders and return (output_bytes, media_type, extension).
    - .docx templates preserve original Word formatting, tables, headers, and footers.
    - .pdf / .txt templates render into a clean formatted .docx document.
    """
    docx_mime = (
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    )
    if file_type == "docx" and raw_bytes:
        doc = Document(io.BytesIO(raw_bytes))
        for p in doc.paragraphs:
            _replace_in_paragraph(p, values)
        for table in doc.tables:
            _replace_in_table(table, values)
        for section in doc.sections:
            for p in section.header.paragraphs:
                _replace_in_paragraph(p, values)
            for t in section.header.tables:
                _replace_in_table(t, values)
            for p in section.footer.paragraphs:
                _replace_in_paragraph(p, values)
            for t in section.footer.tables:
                _replace_in_table(t, values)
        out = io.BytesIO()
        doc.save(out)
        return out.getvalue(), docx_mime, "docx"

    filled_text = _replace_placeholders(extracted_text, values)
    doc = Document()
    for line in filled_text.splitlines():
        doc.add_paragraph(line)
    out = io.BytesIO()
    doc.save(out)
    return out.getvalue(), docx_mime, "docx"
