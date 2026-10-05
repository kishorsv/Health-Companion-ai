import { describe, it, expect } from "vitest";
import { formatUserError } from "../lib/format-error";

describe("User-Friendly Error Formatter", () => {
  it("translates raw 500 internal server error into friendly message", () => {
    const error = new Error("500 Internal Server Error");
    const formatted = formatUserError(error);

    expect(formatted).toBe("A temporary server issue occurred. Your data is secure; please try again.");
    expect(formatted).not.toContain("500");
  });

  it("masks raw database / Postgres syntax errors", () => {
    const error = new Error('PGRST116: JSON object requested, multiple (or no) rows returned');
    const formatted = formatUserError(error);

    expect(formatted).toBe(
      "Unable to process your request due to a database service interruption. Please try again in a few moments."
    );
    expect(formatted).not.toContain("PGRST");
  });

  it("handles network failure and offline disconnection", () => {
    const error = new Error("Failed to fetch");
    const formatted = formatUserError(error);

    expect(formatted).toBe("Unable to connect to the server. Please check your internet connection.");
  });

  it("handles timeout and request abort errors", () => {
    const error = new Error("The user aborted a request / timed out");
    const formatted = formatUserError(error);

    expect(formatted).toBe("The request took too long to complete. Please try again.");
  });

  it("handles expired session or JWT error", () => {
    const error = new Error("JWT expired / user not authenticated");
    const formatted = formatUserError(error);

    expect(formatted).toBe("Your session has expired. Please sign in again to continue.");
  });

  it("handles rate limiting (429)", () => {
    const error = new Error("429 Too many requests");
    const formatted = formatUserError(error);

    expect(formatted).toBe("Too many requests right now. Please wait a few seconds and try again.");
  });

  it("preserves friendly custom messages that are not technical traces", () => {
    const friendly = "Please enter a valid blood pressure reading.";
    const formatted = formatUserError(friendly);

    expect(formatted).toBe(friendly);
  });
});
