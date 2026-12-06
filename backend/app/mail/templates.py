"""HTML and plain-text email templates for Recruit AI notifications."""

from html import escape
from typing import Optional, Tuple

from ..models import JobPost, PipelineRound


def _wrap_html(title: str, subtitle: str, body_html: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>{escape(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:600px;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background:linear-gradient(135deg,#4f46e5,#6366f1);padding:24px 28px;color:#ffffff;">
              <p style="margin:0;font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;opacity:0.9;">Recruit AI</p>
              <h1 style="margin:6px 0 0;font-size:20px;font-weight:800;line-height:1.3;">{escape(title)}</h1>
              <p style="margin:4px 0 0;font-size:13px;opacity:0.9;">{escape(subtitle)}</p>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              {body_html}
            </td>
          </tr>
          <tr>
            <td style="border-top:1px solid #f1f5f9;background-color:#f8fafc;padding:16px 28px;font-size:12px;color:#64748b;">
              Sent automatically by Recruit AI · Smart Job Matching &amp; Candidate Scoring
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def build_job_posted_email(
    recruiter_name: str,
    job: JobPost,
) -> Tuple[str, str, str]:
    """Template 1: Sent to the recruiter when they publish a new job post."""
    skills_preview = ", ".join(job.required_skills[:8]) if job.required_skills else "Not specified"
    subject = f"New Job Published: {job.title} ({job.department})"

    text_body = (
        f"Hi {recruiter_name},\n\n"
        f"Your new job post has been published on Recruit AI:\n\n"
        f"Role: {job.title}\n"
        f"Department: {job.department}\n"
        f"Location: {job.location}\n"
        f"Employment Type: {job.employment_type}\n"
        f"Minimum Experience: {job.min_experience_years:g} yrs\n"
        f"Required Skills: {skills_preview}\n"
        f"Job ID: {job.id}\n\n"
        f"Candidates can now view and apply to this position from the Candidate Portal.\n\n"
        f"— Recruit AI"
    )

    body_html = f"""
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;">Hi <strong>{escape(recruiter_name)}</strong>,</p>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">
        Your new job opening is now live on <strong>Recruit AI</strong> and visible to candidates in the portal.
      </p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:12px;background-color:#f8fafc;padding:16px;margin-bottom:20px;">
        <tr><td style="padding:4px 0;font-size:13px;"><strong>Role:</strong> {escape(job.title)}</td></tr>
        <tr><td style="padding:4px 0;font-size:13px;"><strong>Department:</strong> {escape(job.department)}</td></tr>
        <tr><td style="padding:4px 0;font-size:13px;"><strong>Location:</strong> {escape(job.location)} ({escape(job.employment_type)})</td></tr>
        <tr><td style="padding:4px 0;font-size:13px;"><strong>Min Experience:</strong> {job.min_experience_years:g} years</td></tr>
        <tr><td style="padding:4px 0;font-size:13px;"><strong>Key Skills:</strong> {escape(skills_preview)}</td></tr>
        <tr><td style="padding:4px 0;font-size:12px;color:#64748b;"><strong>Job ID:</strong> {escape(job.id)}</td></tr>
      </table>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#475569;">
        You can manage candidate responses, customize hiring rounds, and link technical assessments from your Recruiter Workspace.
      </p>
    """
    html_body = _wrap_html(
        "Job Post Published",
        f"{job.title} · {job.department}",
        body_html,
    )
    return subject, text_body, html_body


def build_application_received_email(
    candidate_name: str,
    job: JobPost,
    application_id: str,
) -> Tuple[str, str, str]:
    """Template 2: Sent to the candidate after applying for a job."""
    subject = f"Application Received: {job.title} ({job.department})"

    text_body = (
        f"Hi {candidate_name},\n\n"
        f"Thank you for applying for {job.title} ({job.department}) on Recruit AI!\n\n"
        f"Application Reference: {application_id}\n"
        f"Location: {job.location}\n"
        f"Employment Type: {job.employment_type}\n\n"
        f"Our recruiting team will review your resume and update your stage in My Applications. "
        f"If you are shortlisted for an assessment or interview round, you will see it in your Candidate Portal.\n\n"
        f"Best of luck,\n"
        f"Recruit AI Hiring Team"
    )

    body_html = f"""
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;">Hi <strong>{escape(candidate_name)}</strong>,</p>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">
        We have received your application for <strong>{escape(job.title)}</strong>. Thank you for your interest!
      </p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e2e8f0;border-radius:12px;background-color:#f8fafc;padding:16px;margin-bottom:20px;">
        <tr><td style="padding:4px 0;font-size:13px;"><strong>Position:</strong> {escape(job.title)}</td></tr>
        <tr><td style="padding:4px 0;font-size:13px;"><strong>Department:</strong> {escape(job.department)}</td></tr>
        <tr><td style="padding:4px 0;font-size:13px;"><strong>Location:</strong> {escape(job.location)} ({escape(job.employment_type)})</td></tr>
        <tr><td style="padding:4px 0;font-size:12px;color:#64748b;"><strong>Reference ID:</strong> {escape(application_id)}</td></tr>
      </table>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#475569;">
        You can track your live hiring pipeline status and any assigned technical assessments anytime under <strong>My Applications</strong> and <strong>My Assessments</strong>.
      </p>
    """
    html_body = _wrap_html(
        "Application Confirmed",
        f"Thank you for applying to {job.title}",
        body_html,
    )
    return subject, text_body, html_body


def build_test_email(recipient_name: str) -> Tuple[str, str, str]:
    """Diagnostic test email triggered from Recruiter Settings."""
    subject = "Recruit AI — Email Notifications Connected"
    text_body = (
        f"Hi {recipient_name},\n\n"
        f"This is a test email confirming that your Recruit AI SMTP email integration is configured and working.\n\n"
        f"— Recruit AI"
    )
    body_html = f"""
      <p style="margin:0 0 14px;font-size:14px;line-height:1.6;">Hi <strong>{escape(recipient_name)}</strong>,</p>
      <p style="margin:0;font-size:14px;line-height:1.6;color:#334155;">
        Your <strong>Recruit AI</strong> email notification system is configured and working properly.
        Recruiter job-post confirmations and candidate application emails will now be delivered automatically when enabled.
      </p>
    """
    html_body = _wrap_html(
        "Email Integration Verified",
        "SMTP configuration test succeeded",
        body_html,
    )
    return subject, text_body, html_body


def build_candidate_shortlisted_email(
    candidate_name: str,
    job: JobPost,
    first_round: Optional[PipelineRound],
) -> Tuple[str, str, str]:
    """Template 3: Sent when a candidate is proceeded/shortlisted into the hiring pipeline."""
    round_title = first_round.title if first_round else "Initial Screening"
    round_type = first_round.round_type if first_round else "Screening"
    round_desc = (first_round.description if first_round else "") or ""

    subject = f"Shortlisted for {job.title} — Next Step: {round_title}"

    text_body = (
        f"Hi {candidate_name},\n\n"
        f"Great news! You have been shortlisted for the {job.title} ({job.department}) role at Recruit AI.\n\n"
        f"Your First Pipeline Round:\n"
        f"- Stage: {round_title} ({round_type})\n"
        + (f"- Details: {round_desc}\n" if round_desc else "")
        + (
            f"- Linked Assessment: {first_round.assessment_title} (available in My Assessments)\n"
            if first_round and first_round.assessment_title
            else ""
        )
        + "\nOur recruiting team will contact you soon with schedule details and next steps. "
        "You can also track your live status in My Applications.\n\n"
        "Congratulations and best of luck!\n"
        "— Recruit AI Hiring Team"
    )

    desc_row = (
        f'<tr><td style="padding:4px 0;font-size:13px;color:#475569;"><strong>Details:</strong> {escape(round_desc)}</td></tr>'
        if round_desc
        else ""
    )
    asmt_row = (
        f'<tr><td style="padding:4px 0;font-size:13px;color:#4f46e5;"><strong>Assessment Ready:</strong> {escape(first_round.assessment_title)} (open My Assessments in your portal)</td></tr>'
        if first_round and first_round.assessment_title
        else ""
    )

    body_html = f"""
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;">Hi <strong>{escape(candidate_name)}</strong>,</p>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">
        Congratulations! You have been <strong>shortlisted</strong> for the following role, and our team will contact you shortly with next steps.
      </p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e0e7ff;border-radius:12px;background-color:#eef2ff;padding:16px;margin-bottom:20px;">
        <tr><td style="padding:4px 0;font-size:13px;"><strong>Role:</strong> {escape(job.title)} ({escape(job.department)})</td></tr>
        <tr><td style="padding:4px 0;font-size:13px;"><strong>First Round:</strong> {escape(round_title)} ({escape(round_type)})</td></tr>
        {desc_row}
        {asmt_row}
      </table>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#475569;">
        Please keep an eye on your inbox and your <strong>Candidate Portal</strong> for interview scheduling and assessment updates.
      </p>
    """
    html_body = _wrap_html(
        "You Have Been Shortlisted!",
        f"{job.title} · First Round: {round_title}",
        body_html,
    )
    return subject, text_body, html_body


def build_pipeline_round_advanced_email(
    candidate_name: str,
    job: JobPost,
    round_info: Optional[PipelineRound],
    *,
    is_hired: bool = False,
    scheduled_at: str = "",
    meeting_link: str = "",
) -> Tuple[str, str, str]:
    """Template 4: Sent when a candidate moves to a new round or is selected/hired."""
    if is_hired:
        subject = f"Congratulations! Selected for {job.title} ({job.department})"
        text_body = (
            f"Hi {candidate_name},\n\n"
            f"Congratulations! We are thrilled to let you know that you have been SELECTED for the {job.title} ({job.department}) position.\n\n"
            f"Our HR & hiring team will reach out shortly with your formal offer details and onboarding next steps.\n\n"
            f"Warm congratulations,\n"
            f"— Recruit AI Hiring Team"
        )
        body_html = f"""
          <p style="margin:0 0 16px;font-size:14px;line-height:1.6;">Hi <strong>{escape(candidate_name)}</strong>,</p>
          <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#065f46;">
            <strong>Congratulations!</strong> We are delighted to share that you have been <strong>selected</strong> for the <strong>{escape(job.title)}</strong> role ({escape(job.department)}).
          </p>
          <div style="border:1px solid #a7f3d0;border-radius:12px;background-color:#ecfdf5;padding:16px;margin-bottom:20px;font-size:13px;color:#065f46;">
            Our team will contact you shortly with your offer letter and onboarding schedule. Thank you for bringing your talent and energy to every round!
          </div>
        """
        html_body = _wrap_html(
            "Congratulations — You're Selected!",
            f"{job.title} · Final Offer Stage",
            body_html,
        )
        return subject, text_body, html_body

    round_title = round_info.title if round_info else "Next Interview Round"
    round_type = round_info.round_type if round_info else "Interview"
    round_desc = (round_info.description if round_info else "") or ""

    subject = f"Congratulations! Advanced to {round_title} — {job.title}"
    text_body = (
        f"Hi {candidate_name},\n\n"
        f"Congratulations! You have cleared the previous stage and moved forward to the next round for {job.title} ({job.department}).\n\n"
        f"Current Stage: {round_title} ({round_type})\n"
        + (f"Stage Details: {round_desc}\n" if round_desc else "")
        + (
            f"Assigned Assessment: {round_info.assessment_title} (open My Assessments in your portal)\n"
            if round_info and round_info.assessment_title
            else ""
        )
        + (f"Scheduled Time: {scheduled_at}\n" if scheduled_at else "")
        + (f"Meeting Link: {meeting_link}\n" if meeting_link else "")
        + "\nOur team will share any additional details shortly. Keep up the great momentum!\n\n"
        "— Recruit AI Hiring Team"
    )

    extra_rows = ""
    if round_desc:
        extra_rows += f'<tr><td style="padding:4px 0;font-size:13px;color:#475569;"><strong>Details:</strong> {escape(round_desc)}</td></tr>'
    if round_info and round_info.assessment_title:
        extra_rows += f'<tr><td style="padding:4px 0;font-size:13px;color:#4f46e5;"><strong>Assigned Assessment:</strong> {escape(round_info.assessment_title)} (check My Assessments)</td></tr>'
    if scheduled_at:
        extra_rows += f'<tr><td style="padding:4px 0;font-size:13px;"><strong>Scheduled:</strong> {escape(scheduled_at)}</td></tr>'
    if meeting_link:
        extra_rows += f'<tr><td style="padding:4px 0;font-size:13px;"><strong>Meeting Link:</strong> {escape(meeting_link)}</td></tr>'

    body_html = f"""
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;">Hi <strong>{escape(candidate_name)}</strong>,</p>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">
        <strong>Congratulations!</strong> You have progressed to the next stage of the hiring pipeline for <strong>{escape(job.title)}</strong>.
      </p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #d1fae5;border-radius:12px;background-color:#f0fdf4;padding:16px;margin-bottom:20px;">
        <tr><td style="padding:4px 0;font-size:13px;"><strong>New Round:</strong> {escape(round_title)} ({escape(round_type)})</td></tr>
        {extra_rows}
      </table>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#475569;">
        Log in to your <strong>Candidate Portal</strong> anytime to view your updated timeline or start any assigned assessment. Best of luck!
      </p>
    """
    html_body = _wrap_html(
        "Congratulations — Next Round Unlocked!",
        f"{job.title} · {round_title}",
        body_html,
    )
    return subject, text_body, html_body


def build_candidate_rejected_email(
    candidate_name: str,
    job: JobPost,
) -> Tuple[str, str, str]:
    """Template 5: Respectful, encouraging email when a candidate is not selected."""
    subject = f"Update on Your Application for {job.title} ({job.department})"

    text_body = (
        f"Hi {candidate_name},\n\n"
        f"Thank you sincerely for taking the time to apply and participate in our hiring process for the {job.title} ({job.department}) role.\n\n"
        f"After careful review, we have decided to move forward with other candidates for this specific opening. "
        f"Please do not take this decision personally — hiring decisions often come down to very narrow role-specific timing and team needs, "
        f"and this outcome does not diminish your skills, hard work, or potential.\n\n"
        f"Every interview and application is a stepping stone forward. Keep sharpening your craft, stay confident in what you bring to the table, "
        f"and we warmly encourage you to apply for future openings at Recruit AI that match your strengths.\n\n"
        f"Wishing you continued growth and success ahead,\n"
        f"— Recruit AI Hiring Team"
    )

    body_html = f"""
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;">Hi <strong>{escape(candidate_name)}</strong>,</p>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">
        Thank you sincerely for your time, effort, and interest in the <strong>{escape(job.title)}</strong> ({escape(job.department)}) role.
      </p>
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#334155;">
        After thoughtful consideration, we will not be moving forward with your candidacy for this particular opening.
      </p>
      <div style="border:1px solid #e2e8f0;border-radius:12px;background-color:#f8fafc;padding:16px;margin-bottom:20px;font-size:13px;line-height:1.65;color:#334155;">
        <strong>Please don&apos;t take this personally:</strong> Hiring choices often depend on narrow team timing and specific project fits—not your overall value or talent. Keep believing in your skills, keep building, and know that the right opportunity is ahead.
      </div>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#475569;">
        We would love to stay connected and welcome you to apply again whenever a new role on <strong>Recruit AI</strong> excites you. Wishing you every success!
      </p>
    """
    html_body = _wrap_html(
        "Application Update & Thank You",
        f"{job.title} · {job.department}",
        body_html,
    )
    return subject, text_body, html_body


def build_interview_scheduled_email(
    candidate_name: str,
    job: JobPost,
    round_info: Optional[PipelineRound],
    *,
    scheduled_at: str = "",
    interviewer: str = "",
    meeting_link: str = "",
) -> Tuple[str, str, str]:
    """Template 6: Sent when a recruiter clicks 'Schedule & Send' for a round."""
    round_title = round_info.title if round_info else "Interview Round"
    round_type = round_info.round_type if round_info else "Interview"

    subject = f"Interview Scheduled: {round_title} — {job.title} ({job.department})"

    text_lines = [
        f"Hi {candidate_name},",
        "",
        f"Your {round_title} ({round_type}) for the {job.title} ({job.department}) role has been scheduled.",
        "",
        "Interview Details:",
        f"- Role: {job.title} ({job.department})",
        f"- Round: {round_title} ({round_type})",
    ]
    if scheduled_at:
        text_lines.append(f"- Date & Time: {scheduled_at}")
    if interviewer:
        text_lines.append(f"- Interviewer: {interviewer}")
    if meeting_link:
        text_lines.append(f"- Meeting / Assessment Link: {meeting_link}")
    text_lines.extend(
        [
            "",
            "Kindly join on time using the link above. If you have any questions, please reach out to our recruiting team.",
            "",
            "Best of luck,",
            "— Recruit AI Hiring Team",
        ]
    )
    text_body = "\n".join(text_lines)

    detail_rows = (
        f'<tr><td style="padding:4px 0;font-size:13px;"><strong>Role:</strong> {escape(job.title)} ({escape(job.department)})</td></tr>'
        f'<tr><td style="padding:4px 0;font-size:13px;"><strong>Round:</strong> {escape(round_title)} ({escape(round_type)})</td></tr>'
    )
    if scheduled_at:
        detail_rows += f'<tr><td style="padding:4px 0;font-size:13px;"><strong>Date &amp; Time:</strong> {escape(scheduled_at)}</td></tr>'
    if interviewer:
        detail_rows += f'<tr><td style="padding:4px 0;font-size:13px;"><strong>Interviewer:</strong> {escape(interviewer)}</td></tr>'
    if meeting_link:
        safe_link = escape(meeting_link)
        detail_rows += f'<tr><td style="padding:4px 0;font-size:13px;"><strong>Meeting Link:</strong> <a href="{safe_link}" style="color:#4f46e5;font-weight:600;text-decoration:underline;">{safe_link}</a></td></tr>'

    join_cta = ""
    if meeting_link:
        safe_link = escape(meeting_link)
        join_cta = f"""
        <div style="margin-top:20px;text-align:center;">
          <a href="{safe_link}" style="display:inline-block;background-color:#4f46e5;color:#ffffff;font-size:13px;font-weight:700;text-decoration:none;padding:12px 24px;border-radius:10px;">
            Join Interview / Open Link →
          </a>
        </div>"""

    body_html = f"""
      <p style="margin:0 0 16px;font-size:14px;line-height:1.6;">Hi <strong>{escape(candidate_name)}</strong>,</p>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">
        Your <strong>{escape(round_title)}</strong> for the <strong>{escape(job.title)}</strong> role has been scheduled. Kindly join on time using the details below.
      </p>
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #e0e7ff;border-radius:12px;background-color:#eef2ff;padding:16px;margin-bottom:16px;">
        {detail_rows}
      </table>
      {join_cta}
      <p style="margin:18px 0 0;font-size:13px;line-height:1.6;color:#475569;">
        Please test your audio/video and internet connection a few minutes before the scheduled start time. Best of luck!
      </p>
    """
    html_body = _wrap_html(
        "Interview Scheduled",
        f"{job.title} · {round_title}",
        body_html,
    )
    return subject, text_body, html_body
