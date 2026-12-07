"""Document template system keys, placeholder extraction, and rendering."""

from .renderer import (
    SYSTEM_TEMPLATE_KEYS,
    extract_template_placeholders,
    extract_template_text,
    render_document_bytes,
)

__all__ = [
    "SYSTEM_TEMPLATE_KEYS",
    "extract_template_placeholders",
    "extract_template_text",
    "render_document_bytes",
]
