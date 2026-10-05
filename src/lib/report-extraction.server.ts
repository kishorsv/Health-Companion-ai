import { chatComplete } from "./ai-gateway.server";

export interface ExtractedReport {
  title: string;
  report_type: string;
  report_date: string;
  extracted_text: string;
  labs: Array<{
    test_name: string;
    value: string;
    unit: string | null;
    reference_range: string | null;
    flag: string | null;
    category: string | null;
  }>;
}

export async function extractReport(options: {
  base64: string;
  mime: string;
  filename: string;
}): Promise<ExtractedReport> {
  const text = Buffer.from(options.base64, "base64").toString("utf-8");
  const cleanText =
    text.replace(/[\x00-\x09\x0B-\x1F\x7F-\x9F]/g, " ").slice(0, 10000).trim() ||
    `Uploaded report: ${options.filename}`;

  try {
    const prompt = `Analyze this medical document or report text and extract structured information in JSON format with fields:
- "title": a concise descriptive title
- "report_type": report type (e.g., "Blood Test", "Lipid Profile", "Imaging", "General Report")
- "report_date": date mentioned in YYYY-MM-DD or today's date
- "extracted_text": full clean readable text from the document
- "labs": array of test objects, each with: "test_name", "value", "unit", "reference_range", "flag" ("normal", "high", "low"), "category"

Document filename: ${options.filename}
Document content:
${cleanText.slice(0, 4000)}

Return only valid JSON matching the schema.`;

    const response = await chatComplete({
      model: "google/gemini-2.5-flash",
      messages: [{ role: "user", content: prompt }],
      temperature: 0.1,
    });

    const jsonMatch = response.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      const parsed = JSON.parse(jsonMatch[0]);
      return {
        title: parsed.title || options.filename.replace(/\.[^/.]+$/, ""),
        report_type: parsed.report_type || "Medical Report",
        report_date: parsed.report_date || new Date().toISOString().split("T")[0],
        extracted_text: parsed.extracted_text || cleanText,
        labs: Array.isArray(parsed.labs) ? parsed.labs : [],
      };
    }
  } catch (err) {
    console.warn("AI report extraction fallback:", err);
  }

  return {
    title: options.filename.replace(/\.[^/.]+$/, "").replace(/[-_]/g, " "),
    report_type: "Medical Document",
    report_date: new Date().toISOString().split("T")[0],
    extracted_text: cleanText,
    labs: [],
  };
}

export async function summariseReport(
  extracted: Partial<ExtractedReport>,
  languageNote: string
): Promise<{ summary: string; safety: "normal" | "caution" | "emergency" }> {
  try {
    const response = await chatComplete({
      model: "google/gemini-2.5-flash",
      messages: [
        {
          role: "user",
          content: `Summarise the following medical report in plain language for a patient. ${languageNote}
Do not diagnose. Provide:
1. What this test/report was for
2. Key observations
3. Whether values appear routine or warrant discussing with their doctor.

Report Title: ${extracted.title || "Report"}
Report Date: ${extracted.report_date || "Unknown"}
Content:
${(extracted.extracted_text || "").slice(0, 3000)}`,
        },
      ],
      temperature: 0.2,
    });

    return {
      summary: response,
      safety: "normal",
    };
  } catch (err) {
    return {
      summary: `This report titled "${extracted.title || "Medical Report"}" was uploaded on ${extracted.report_date || new Date().toLocaleDateString()}. Please review the specific values with your doctor.`,
      safety: "normal",
    };
  }
}

export async function generateAppointmentQuestions(
  extracted: Partial<ExtractedReport>,
  languageNote: string
): Promise<string[]> {
  try {
    const response = await chatComplete({
      model: "google/gemini-2.5-flash",
      messages: [
        {
          role: "user",
          content: `Based on this medical report, generate 3 to 5 helpful, insightful questions the patient can ask their doctor at their next appointment. ${languageNote}
Return the questions as a JSON array of strings.

Report Title: ${extracted.title || "Report"}
Content:
${(extracted.extracted_text || "").slice(0, 3000)}`,
        },
      ],
      temperature: 0.2,
    });

    const match = response.match(/\[[\s\S]*\]/);
    if (match) {
      const parsed = JSON.parse(match[0]);
      if (Array.isArray(parsed)) return parsed.map(String);
    }
  } catch (err) {
    // fallback
  }

  return [
    "What do these results indicate regarding my overall health?",
    "Are any follow-up tests or lifestyle adjustments recommended?",
    "Should we recheck these values in the future, and if so, when?",
  ];
}

export async function answerAboutReport(
  report: {
    title: string;
    report_date: string;
    extracted_text: string;
    labs?: Array<{
      test_name: string;
      value: string;
      unit?: string | null;
      reference_range?: string | null;
      flag?: string | null;
      category?: string | null;
    }>;
  },
  question: string,
  languageNote: string,
  history: Array<{ role: "user" | "assistant"; content: string }>
): Promise<string> {
  try {
    const labSummary =
      report.labs && report.labs.length > 0
        ? `\nKey Lab Tests:\n` +
          report.labs
            .map(
              (l) =>
                `- ${l.test_name}: ${l.value} ${l.unit || ""} (Ref: ${
                  l.reference_range || "N/A"
                }, Flag: ${l.flag || "normal"})`
            )
            .join("\n")
        : "";

    const messages = [
      {
        role: "system" as const,
        content: `You are an empathetic, knowledgeable health information assistant answering a patient's questions about their uploaded medical report. ${languageNote}
Provide plain-language educational explanations. Never give an official medical diagnosis or prescribe medication. Always remind them to verify with their doctor.

Report Title: ${report.title}
Report Date: ${report.report_date}
${labSummary}
Report Content:
${report.extracted_text.slice(0, 4000)}`,
      },
      ...history.slice(-6).map((h) => ({ role: h.role, content: h.content })),
      { role: "user" as const, content: question },
    ];

    return await chatComplete({
      model: "google/gemini-2.5-flash",
      messages,
      temperature: 0.3,
    });
  } catch (err) {
    return "I am currently unable to analyze this question due to an AI service interruption. Please consult your physician directly.";
  }
}

export async function extractDocumentText(options: {
  base64: string;
  mime: string;
  filename: string;
}): Promise<{ title?: string; document_date?: string; extracted_text: string }> {
  const text = Buffer.from(options.base64, "base64").toString("utf-8");
  const cleanText =
    text.replace(/[\x00-\x09\x0B-\x1F\x7F-\x9F]/g, " ").slice(0, 10000).trim() ||
    `Document: ${options.filename}`;
  return {
    title: options.filename.replace(/\.[^/.]+$/, "").replace(/[-_]/g, " "),
    document_date: new Date().toISOString().split("T")[0],
    extracted_text: cleanText,
  };
}

export async function answerAboutDocuments(
  corpus: string,
  question: string,
  languageNote: string,
  history: Array<{ role: "user" | "assistant"; content: string }>
): Promise<string> {
  try {
    const messages = [
      {
        role: "system" as const,
        content: `You are an AI health assistant helping a user understand their saved health documents. ${languageNote}
Answer questions strictly based on the provided documents. If information is not present, clearly state that. Never offer a diagnosis.

Document Corpus:
${corpus.slice(0, 5000)}`,
      },
      ...history.slice(-6).map((h) => ({ role: h.role, content: h.content })),
      { role: "user" as const, content: question },
    ];

    return await chatComplete({
      model: "google/gemini-2.5-flash",
      messages,
      temperature: 0.3,
    });
  } catch (err) {
    return "I cannot review your documents at this moment. Please check your AI connection or consult your healthcare provider.";
  }
}
