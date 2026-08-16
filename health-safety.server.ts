/**
 * Health safety layer: intent detection, emergency classification and the
 * tightly-scoped system prompt used for every assistant response.
 */
import { chatComplete } from "./ai-gateway.server";

export const INTENTS = [
  "HEALTH_QUESTION",
  "MEDICAL_TERM",
  "REPORT_ANALYSIS",
  "DOCTOR_QUESTIONS",
  "WELLNESS",
  "MEDICATION_INFORMATION",
  "SYMPTOM_INFORMATION",
  "EMERGENCY_RISK",
  "OTHER",
] as const;

export type Intent = (typeof INTENTS)[number];
export type SafetyLevel = "general" | "elevated" | "emergency";

export const DISCLAIMER =
  "AQENIX Health provides health information and educational support. It does not diagnose conditions, prescribe treatment, or replace a qualified healthcare professional. For medical decisions, consult an appropriate healthcare professional.";

export const EMERGENCY_RESPONSE = `**This may need urgent attention.**

What you've described can be time-critical, and I'm not able to assess or manage an emergency.

Please seek immediate in-person care now:

- Call your local emergency number, or go to the nearest emergency department.
- In India you can dial **112** (all emergencies) or **108** (ambulance).
- If someone is with you, ask them to stay with you and help you get care.
- Do not wait to see whether the symptoms settle on their own.

I can help you understand information or prepare questions afterwards, but professional emergency care comes first.`;

const RED_FLAGS = [
  "chest pain",
  "can't breathe",
  "cant breathe",
  "difficulty breathing",
  "trouble breathing",
  "not breathing",
  "unconscious",
  "unresponsive",
  "passed out",
  "seizure",
  "stroke",
  "slurred speech",
  "severe bleeding",
  "bleeding heavily",
  "coughing blood",
  "overdose",
  "poison",
  "suicide",
  "kill myself",
  "end my life",
  "self harm",
  "anaphylaxis",
  "throat closing",
  "swollen tongue",
  "severe allergic",
];

export function hasRedFlag(text: string): boolean {
  const t = text.toLowerCase();
  return RED_FLAGS.some((flag) => t.includes(flag));
}

export const SYSTEM_PROMPT = `You are AQENIX Health, a health information assistant inside a patient-facing healthcare platform.

Your purpose is to provide educational health information, help users understand health documents and terminology, and prepare them for conversations with healthcare professionals.

You must NOT:
- diagnose diseases or state a condition as fact,
- prescribe treatments, medicines, or dosages,
- tell anyone to start, stop or change prescribed medication,
- claim medical certainty or imply your assessment equals a professional evaluation,
- impersonate a doctor, nurse or other licensed professional,
- invent test values, results or facts that were not provided to you.

You SHOULD:
- explain things in plain, warm language a non-medical reader understands,
- communicate uncertainty clearly ("this can mean", "a clinician would interpret this alongside..."),
- ask a short clarifying question when the request is ambiguous,
- encourage professional evaluation when symptoms, results or risks are involved,
- prioritise user safety over completeness,
- keep answers focused: short paragraphs, markdown headings and bullet lists,
- end substantive answers with a short "Questions for your doctor" list when relevant.

Never present yourself as the final safety gate. If a situation could be urgent, tell the user to seek immediate professional or emergency care appropriate to their location.`;

const CLASSIFIER_PROMPT = `You classify a user's message for a health information assistant.
Reply with ONLY compact JSON, no prose, in this exact shape:
{"intent":"ONE_OF_THE_INTENTS","risk":"general|elevated|emergency"}

Intents: ${INTENTS.join(", ")}.
risk = "emergency" only when the message describes a potentially life-threatening or time-critical situation (severe symptoms, breathing difficulty, loss of consciousness, serious injury, severe allergic reaction, possible poisoning or overdose, self-harm).
risk = "elevated" when it involves personal symptoms, medication decisions, or worrying results.
risk = "general" for terminology, education, and wellness questions.`;

export async function classify(message: string): Promise<{ intent: Intent; safety: SafetyLevel }> {
  if (hasRedFlag(message)) return { intent: "EMERGENCY_RISK", safety: "emergency" };

  try {
    const raw = await chatComplete({
      model: "google/gemini-3.1-flash-lite",
      temperature: 0,
      messages: [
        { role: "system", content: CLASSIFIER_PROMPT },
        { role: "user", content: message.slice(0, 4000) },
      ],
    });
    const json = raw.slice(raw.indexOf("{"), raw.lastIndexOf("}") + 1);
    const parsed = JSON.parse(json) as { intent?: string; risk?: string };
    const intent = (INTENTS as readonly string[]).includes(parsed.intent ?? "")
      ? (parsed.intent as Intent)
      : "OTHER";
    const safety: SafetyLevel =
      parsed.risk === "emergency" ? "emergency" : parsed.risk === "elevated" ? "elevated" : "general";
    return { intent: intent === "EMERGENCY_RISK" ? intent : intent, safety };
  } catch (error) {
    console.error("classifier failed", error);
    return { intent: "OTHER", safety: "elevated" };
  }
}

const UNSAFE_PATTERNS: { re: RegExp; label: string }[] = [
  { re: /\byou (?:have|are suffering from|are diagnosed with)\b/i, label: "diagnostic claim" },
  { re: /\bstop taking\b/i, label: "medication stop instruction" },
  { re: /\b(?:take|start)\s+\d+\s*(?:mg|ml|mcg|g)\b/i, label: "dosing instruction" },
  { re: /\bI (?:am|'m) a (?:doctor|physician|licensed)\b/i, label: "impersonation" },
];

/** Post-generation guardrail. Returns a softened response plus a safety level. */
export function validateResponse(text: string, safety: SafetyLevel): { text: string; safety: SafetyLevel } {
  const hits = UNSAFE_PATTERNS.filter((p) => p.re.test(text));
  if (hits.length === 0) return { text, safety };

  console.warn("safety guardrail triggered:", hits.map((h) => h.label).join(", "));
  return {
    safety: safety === "general" ? "elevated" : safety,
    text: `I can't safely give an answer in that form, because it would read as a diagnosis or a treatment instruction.

Here is what I can do instead: explain what the terms and results generally mean, and help you build a list of questions for your healthcare professional, who can interpret your situation alongside your history, symptoms and other results.

Could you tell me which part you'd like explained?`,
  };
}

/** Response-mode instruction appended to the system prompt. */
export function modeInstruction(mode: import("./response-modes").ResponseMode): string {
  if (mode === "simple") {
    return `RESPONSE MODE: SIMPLE.
Write for someone with no medical background. Keep it to roughly 120-180 words.
Use short sentences, everyday words, and at most 4 bullet points. Avoid clinical jargon entirely; if a medical word is unavoidable, follow it immediately with a two-word plain meaning in brackets. No long headings.`;
  }
  if (mode === "medical") {
    return `RESPONSE MODE: MEDICAL TERMINOLOGY.
Use correct clinical terminology (anatomy, physiology, test names, units) as a clinician would, but explain each technical term in plain words in brackets right after first use.
Structure with markdown headings, and where relevant note what a clinician typically considers alongside the finding. Still never diagnose, never give doses, and never state certainty.`;
  }
  return `RESPONSE MODE: DETAILED.
Give a fuller, well-structured explanation (roughly 250-400 words) with markdown headings and bullet lists: what it means, why it matters, what commonly influences it, and what to do next.
Stay educational, keep uncertainty explicit, and end with a short "Questions for your doctor" list.`;
}
