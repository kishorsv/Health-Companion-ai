/** Client-safe response mode metadata for the AI health assistant. */

export const RESPONSE_MODES = ["simple", "detailed", "medical"] as const;
export type ResponseMode = (typeof RESPONSE_MODES)[number];

export const MODE_META: Record<ResponseMode, { label: string; hint: string }> = {
  simple: {
    label: "Simple",
    hint: "Short, everyday language — no jargon.",
  },
  detailed: {
    label: "Detailed",
    hint: "Fuller explanation with context and next steps.",
  },
  medical: {
    label: "Medical terms",
    hint: "Clinical terminology, each term explained in plain words.",
  },
};

export function isResponseMode(value: unknown): value is ResponseMode {
  return typeof value === "string" && (RESPONSE_MODES as readonly string[]).includes(value);
}
