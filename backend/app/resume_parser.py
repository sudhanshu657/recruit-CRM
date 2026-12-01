import io
import os
import tempfile
from pathlib import Path
from typing import Tuple

from docx import Document
from liteparse import LiteParse, models as liteparse_models
from pypdf import PdfReader

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tif", ".tiff"}
PDF_EXTENSIONS = {".pdf"}
DOCX_EXTENSIONS = {".docx"}
TEXT_EXTENSIONS = {".txt", ".md", ".rtf"}


def is_ocria_nano_installed() -> bool:
    try:
        installed = liteparse_models.list()
        return any(m.name == "ocria-nano" and m.complete for m in installed)
    except Exception:
        return False


def _build_liteparse_parser() -> LiteParse:
    ocr_backend = "ocria-nano" if is_ocria_nano_installed() else "tesseract"
    return LiteParse(
        ocr_backend=ocr_backend,
        ocr_enabled=True,
        output_format="markdown",
        quiet=True,
    )


def _extract_with_pypdf(data: bytes) -> str:
    reader = PdfReader(io.BytesIO(data))
    pages = [page.extract_text() or "" for page in reader.pages]
    return "\n\n".join(p.strip() for p in pages if p.strip())


def _extract_with_docx(data: bytes) -> str:
    doc = Document(io.BytesIO(data))
    parts = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
    for table in doc.tables:
        for row in table.rows:
            cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
            if cells:
                parts.append(" | ".join(cells))
    return "\n".join(parts)


def extract_resume_text(filename: str, data: bytes) -> Tuple[str, str]:
    """Extract text from an uploaded resume file.

    Returns (extracted_text, parser_used_label).
    """
    ext = Path(filename or "").suffix.lower()

    if ext in TEXT_EXTENSIONS:
        for encoding in ("utf-8", "utf-16", "latin-1"):
            try:
                return data.decode(encoding).strip(), "plain-text"
            except UnicodeDecodeError:
                continue
        return data.decode("utf-8", errors="replace").strip(), "plain-text"

    if ext in DOCX_EXTENSIONS:
        text = _extract_with_docx(data)
        if not text:
            raise ValueError("Could not extract any readable text from the DOCX file.")
        return text, "python-docx"

    if ext in PDF_EXTENSIONS or ext in IMAGE_EXTENSIONS:
        has_ocria = is_ocria_nano_installed()
        parser_label = "liteparse (OCRia-nano-1)" if has_ocria else "liteparse"
        tmp_path = None
        try:
            with tempfile.NamedTemporaryFile(delete=False, suffix=ext) as tmp:
                tmp.write(data)
                tmp_path = tmp.name

            parser = _build_liteparse_parser()
            result = parser.parse(tmp_path)
            text = (getattr(result, "text", None) or "").strip()
            if text:
                return text, parser_label
        except Exception as exc:
            if ext in PDF_EXTENSIONS:
                fallback_text = _extract_with_pypdf(data)
                if fallback_text:
                    return fallback_text, "pypdf (fallback)"
            raise RuntimeError(f"Failed to parse {ext} file with LiteParse: {exc}") from exc
        finally:
            if tmp_path and os.path.exists(tmp_path):
                try:
                    os.remove(tmp_path)
                except OSError:
                    pass

        if ext in PDF_EXTENSIONS:
            fallback_text = _extract_with_pypdf(data)
            if fallback_text:
                return fallback_text, "pypdf (fallback)"

        raise ValueError(f"No readable text could be extracted from '{filename}'.")

    raise ValueError(
        f"Unsupported file format '{ext or 'unknown'}'. Please upload PDF, PNG, JPG, DOCX, or TXT."
    )
