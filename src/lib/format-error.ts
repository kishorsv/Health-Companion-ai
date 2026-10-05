/**
 * User-friendly error message formatter.
 * Translates raw technical/network/database exceptions into clean, reassuring messages.
 * Logs full technical details to console.error for diagnostics.
 */

export function formatUserError(error: unknown, fallback = "Something went wrong. Please try again."): string {
  if (!error) return fallback;

  // Log full error behind the scenes
  console.error("[Diagnostics]", error);

  const rawMessage =
    typeof error === "string"
      ? error
      : error instanceof Error
      ? error.message
      : (error as { message?: string })?.message || "";

  const lower = rawMessage.toLowerCase();

  // Network & Connectivity
  if (lower.includes("failed to fetch") || lower.includes("networkerror") || lower.includes("internet")) {
    return "Unable to connect to the server. Please check your internet connection.";
  }
  if (lower.includes("abort") || lower.includes("timeout") || lower.includes("timed out")) {
    return "The request took too long to complete. Please try again.";
  }

  // Authentication & Session
  if (lower.includes("jwt") || lower.includes("unauthorized") || lower.includes("session expired") || lower.includes("not authenticated")) {
    return "Your session has expired. Please sign in again to continue.";
  }
  if (lower.includes("forbidden") || lower.includes("row-level security") || lower.includes("policy")) {
    return "You do not have permission to perform this action.";
  }

  // Rate Limiting
  if (lower.includes("429") || lower.includes("too many requests") || lower.includes("rate limit")) {
    return "Too many requests right now. Please wait a few seconds and try again.";
  }

  // Database details hiding
  if (
    lower.includes("pgrst") ||
    lower.includes("duplicate key") ||
    lower.includes("violates") ||
    lower.includes("relation") ||
    lower.includes("syntax error") ||
    lower.includes("connection terminated") ||
    lower.includes("failed to execute")
  ) {
    return "Unable to process your request due to a database service interruption. Please try again in a few moments.";
  }

  // Server 500
  if (lower.includes("500") || lower.includes("internal server error") || lower.includes("httperror")) {
    return "A temporary server issue occurred. Your data is secure; please try again.";
  }

  // If the message is already short, descriptive and clean (doesn't look like code or a trace)
  if (rawMessage.length > 0 && rawMessage.length < 120 && !rawMessage.includes(" at ") && !rawMessage.includes("{")) {
    return rawMessage;
  }

  return fallback;
}
