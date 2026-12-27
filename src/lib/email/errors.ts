/**
 * Converts raw SMTP / mailer errors into plain-English explanations
 * that a non-technical super admin can immediately understand and act on.
 */
export function toPlainEnglishEmailError(rawError: unknown): string {
  const msg = String(
    rawError instanceof Error ? rawError.message : rawError ?? "Unknown error"
  ).trim();
  const lower = msg.toLowerCase();

  if (lower.includes("simulated mock failure")) {
    return "Simulated bounce (mock mode): email matched a test failure pattern. Edit the email and resend.";
  }
  if (
    lower.includes("550") ||
    lower.includes("user unknown") ||
    lower.includes("no such user") ||
    lower.includes("mailbox unavailable") ||
    lower.includes("recipient rejected") ||
    lower.includes("address rejected")
  ) {
    return "The recipient email address does not exist or rejected the mail. Check for typos (Edit & Resend).";
  }
  if (
    lower.includes("552") ||
    lower.includes("mailbox full") ||
    lower.includes("quota exceeded") ||
    lower.includes("over quota")
  ) {
    return "The student's inbox is full. Ask them to clear space or share an alternate email.";
  }
  if (
    lower.includes("421") ||
    lower.includes("450") ||
    lower.includes("rate limit") ||
    lower.includes("too many") ||
    lower.includes("daily limit") ||
    lower.includes("limit exceeded")
  ) {
    return "Mail server rate limit reached. Wait a few minutes and click 'Retry All Failed'.";
  }
  if (
    lower.includes("eauth") ||
    lower.includes("535") ||
    lower.includes("invalid login") ||
    lower.includes("authentication failed")
  ) {
    return "SMTP login failed. Check SMTP_USER and SMTP_PASS (use an App Password if using Gmail).";
  }
  if (
    lower.includes("etimedout") ||
    lower.includes("econnrefused") ||
    lower.includes("enotfound") ||
    lower.includes("socket")
  ) {
    return "Could not connect to the mail server. Check internet/SMTP_HOST/SMTP_PORT and retry.";
  }
  if (lower.includes("invalid email") || lower.includes("no recipients")) {
    return "Invalid email address format. Edit the student's email and resend.";
  }

  // Fallback keeps message short and readable
  return `Delivery failed: ${msg.slice(0, 140)}`;
}
