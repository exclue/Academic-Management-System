import "server-only";

interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text?: string;
}

export async function sendEmail({ to, subject, html, text }: SendEmailInput) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.EMAIL_FROM?.trim() || "StudyFlow <noreply@studyflow.app>";

  if (!apiKey) {
    if (process.env.NODE_ENV !== "production") {
      console.info(
        `[StudyFlow Email Fallback] To: ${to} | Subject: ${subject}\n${text ?? html}`
      );
    }
    return { delivered: false, reason: "RESEND_API_KEY is not configured" };
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject,
        html,
        text,
      }),
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error("[StudyFlow Email Error]", response.status, errorText);
      return { delivered: false, reason: "Email provider returned an error" };
    }

    return { delivered: true };
  } catch (error) {
    console.error("[StudyFlow Email Exception]", error);
    return { delivered: false, reason: "Failed to contact email provider" };
  }
}
