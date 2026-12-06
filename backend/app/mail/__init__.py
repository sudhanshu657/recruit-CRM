"""Centralized email notification package for Recruit AI."""

from .service import (
    get_smtp_status,
    send_application_received_email,
    send_candidate_rejected_email,
    send_candidate_shortlisted_email,
    send_interview_scheduled_email,
    send_job_posted_email,
    send_pipeline_round_advanced_email,
    send_test_email,
)

__all__ = [
    "get_smtp_status",
    "send_application_received_email",
    "send_candidate_rejected_email",
    "send_candidate_shortlisted_email",
    "send_interview_scheduled_email",
    "send_job_posted_email",
    "send_pipeline_round_advanced_email",
    "send_test_email",
]
