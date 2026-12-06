"""Centralized SMTP email dispatcher for Recruit AI."""

from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
import logging
import os
import smtplib
from pathlib import Path
from typing import Dict, Optional

from dotenv import load_dotenv
import httpx

from ..models import JobPost, PipelineRound
from .templates import (
    build_application_received_email,
    build_candidate_rejected_email,
    build_candidate_shortlisted_email,
    build_interview_scheduled_email,
    build_job_posted_email,
    build_pipeline_round_advanced_email,
    build_test_email,
)

BASE_DIR = Path(__file__).resolve().parent.parent.parent
load_dotenv(BASE_DIR / ".env")

logger = logging.getLogger(__name__)


def _smtp_config() -> Dict[str, object]:
    host = os.getenv("SMTP_HOST", "").strip()
    port_raw = os.getenv("SMTP_PORT", "587").strip()
    try:
        port = int(port_raw)
    except ValueError:
        port = 587
    username = os.getenv("SMTP_USER", "").strip()
    password = os.getenv("SMTP_PASSWORD", "").strip()
    from_email = os.getenv("SMTP_FROM_EMAIL", "").strip() or username
    from_name = os.getenv("SMTP_FROM_NAME", "Recruit AI").strip() or "Recruit AI"
    use_tls = os.getenv("SMTP_USE_TLS", "true").strip().lower() not in {"0", "false", "no"}
    use_ssl = os.getenv("SMTP_USE_SSL", "false").strip().lower() in {"1", "true", "yes"}
    return {
        "host": host,
        "port": port,
        "username": username,
        "password": password,
        "from_email": from_email,
        "from_name": from_name,
        "use_tls": use_tls,
        "use_ssl": use_ssl,
    }


def _brevo_config() -> Dict[str, str]:
    api_key = os.getenv("BREVO_API_KEY", "").strip()
    from_email = (
        os.getenv("BREVO_SENDER_EMAIL", "").strip()
        or os.getenv("SMTP_FROM_EMAIL", "").strip()
        or os.getenv("SMTP_USER", "").strip()
    )
    from_name = (
        os.getenv("BREVO_SENDER_NAME", "").strip()
        or os.getenv("SMTP_FROM_NAME", "Recruit AI").strip()
        or "Recruit AI"
    )
    return {
        "api_key": api_key,
        "from_email": from_email,
        "from_name": from_name,
    }


def get_smtp_status() -> Dict[str, object]:
    """Return non-sensitive mail transport status for the Settings UI."""
    brevo = _brevo_config()
    if brevo["api_key"] and brevo["from_email"]:
        return {
            "smtp_configured": True,
            "smtp_host": "api.brevo.com",
            "smtp_port": 443,
            "from_email": brevo["from_email"],
        }

    cfg = _smtp_config()
    configured = bool(cfg["host"] and cfg["from_email"] and cfg["password"])
    return {
        "smtp_configured": configured,
        "smtp_host": str(cfg["host"]),
        "smtp_port": int(cfg["port"]),
        "from_email": str(cfg["from_email"]),
    }


def _send_brevo_message(
    to_email: str,
    subject: str,
    text_body: str,
    html_body: str,
    brevo: Dict[str, str],
) -> Dict[str, object]:
    try:
        resp = httpx.post(
            "https://api.brevo.com/v3/smtp/email",
            headers={
                "api-key": brevo["api_key"],
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
            json={
                "sender": {
                    "name": brevo["from_name"],
                    "email": brevo["from_email"],
                },
                "to": [{"email": to_email}],
                "subject": subject,
                "htmlContent": html_body,
                "textContent": text_body,
            },
            timeout=12.0,
        )
        if 200 <= resp.status_code < 300:
            return {"sent": True, "reason": "ok"}
        return {
            "sent": False,
            "reason": f"Brevo API error ({resp.status_code}): {resp.text[:200]}",
        }
    except Exception as exc:
        logger.warning("Brevo email send failed for %s: %s", to_email, exc)
        return {"sent": False, "reason": str(exc)}


def _send_smtp_message(
    to_email: str,
    subject: str,
    text_body: str,
    html_body: str,
) -> Dict[str, object]:
    brevo = _brevo_config()
    if brevo["api_key"]:
        if not brevo["from_email"]:
            return {
                "sent": False,
                "reason": "BREVO_API_KEY is set, but sender email is missing (set SMTP_FROM_EMAIL or BREVO_SENDER_EMAIL).",
            }
        return _send_brevo_message(to_email, subject, text_body, html_body, brevo)

    cfg = _smtp_config()
    host = str(cfg["host"])
    port = int(cfg["port"])
    username = str(cfg["username"])
    password = str(cfg["password"])
    from_email = str(cfg["from_email"])
    from_name = str(cfg["from_name"])
    use_tls = bool(cfg["use_tls"])
    use_ssl = bool(cfg["use_ssl"])

    if not host or not from_email or not password:
        return {
            "sent": False,
            "reason": "SMTP is not configured (set SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD in backend/.env).",
        }

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = f"{from_name} <{from_email}>"
    msg["To"] = to_email
    msg.attach(MIMEText(text_body, "plain", "utf-8"))
    msg.attach(MIMEText(html_body, "html", "utf-8"))

    try:
        if use_ssl:
            with smtplib.SMTP_SSL(host, port, timeout=12) as server:
                if username and password:
                    server.login(username, password)
                server.sendmail(from_email, [to_email], msg.as_string())
        else:
            with smtplib.SMTP(host, port, timeout=12) as server:
                server.ehlo()
                if use_tls:
                    server.starttls()
                    server.ehlo()
                if username and password:
                    server.login(username, password)
                server.sendmail(from_email, [to_email], msg.as_string())
        return {"sent": True, "reason": "ok"}
    except Exception as exc:
        logger.warning("Email send failed for %s: %s", to_email, exc)
        return {"sent": False, "reason": str(exc)}


def send_job_posted_email(
    *,
    email_enabled: bool,
    recruiter_email: str,
    recruiter_name: str,
    job: JobPost,
) -> Dict[str, object]:
    if not email_enabled:
        return {"sent": False, "reason": "Email notifications are disabled in Settings."}
    subject, text_body, html_body = build_job_posted_email(recruiter_name, job)
    return _send_smtp_message(recruiter_email, subject, text_body, html_body)


def send_application_received_email(
    *,
    email_enabled: bool,
    candidate_email: str,
    candidate_name: str,
    job: JobPost,
    application_id: str,
) -> Dict[str, object]:
    if not email_enabled:
        return {"sent": False, "reason": "Email notifications are disabled in Settings."}
    subject, text_body, html_body = build_application_received_email(
        candidate_name, job, application_id
    )
    return _send_smtp_message(candidate_email, subject, text_body, html_body)


def send_test_email(
    *,
    email_enabled: bool,
    to_email: str,
    recipient_name: str,
) -> Dict[str, object]:
    if not email_enabled:
        return {"sent": False, "reason": "Enable email notifications first before sending a test email."}
    subject, text_body, html_body = build_test_email(recipient_name)
    return _send_smtp_message(to_email, subject, text_body, html_body)


def send_candidate_shortlisted_email(
    *,
    email_enabled: bool,
    candidate_email: str,
    candidate_name: str,
    job: JobPost,
    first_round: Optional[PipelineRound],
) -> Dict[str, object]:
    if not email_enabled:
        return {"sent": False, "reason": "Email notifications are disabled in Settings."}
    subject, text_body, html_body = build_candidate_shortlisted_email(
        candidate_name, job, first_round
    )
    return _send_smtp_message(candidate_email, subject, text_body, html_body)


def send_pipeline_round_advanced_email(
    *,
    email_enabled: bool,
    candidate_email: str,
    candidate_name: str,
    job: JobPost,
    round_info: Optional[PipelineRound],
    is_hired: bool = False,
    scheduled_at: str = "",
    meeting_link: str = "",
) -> Dict[str, object]:
    if not email_enabled:
        return {"sent": False, "reason": "Email notifications are disabled in Settings."}
    subject, text_body, html_body = build_pipeline_round_advanced_email(
        candidate_name,
        job,
        round_info,
        is_hired=is_hired,
        scheduled_at=scheduled_at,
        meeting_link=meeting_link,
    )
    return _send_smtp_message(candidate_email, subject, text_body, html_body)


def send_candidate_rejected_email(
    *,
    email_enabled: bool,
    candidate_email: str,
    candidate_name: str,
    job: JobPost,
) -> Dict[str, object]:
    if not email_enabled:
        return {"sent": False, "reason": "Email notifications are disabled in Settings."}
    subject, text_body, html_body = build_candidate_rejected_email(
        candidate_name, job
    )
    return _send_smtp_message(candidate_email, subject, text_body, html_body)


def send_interview_scheduled_email(
    *,
    email_enabled: bool,
    candidate_email: str,
    candidate_name: str,
    job: JobPost,
    round_info: Optional[PipelineRound],
    scheduled_at: str = "",
    interviewer: str = "",
    meeting_link: str = "",
) -> Dict[str, object]:
    if not email_enabled:
        return {"sent": False, "reason": "Email notifications are disabled in Settings."}
    subject, text_body, html_body = build_interview_scheduled_email(
        candidate_name,
        job,
        round_info,
        scheduled_at=scheduled_at,
        interviewer=interviewer,
        meeting_link=meeting_link,
    )
    return _send_smtp_message(candidate_email, subject, text_body, html_body)
