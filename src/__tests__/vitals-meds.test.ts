import { describe, it, expect } from "vitest";
import { z } from "zod";

describe("Vitals and Medications Input Validation", () => {
  const vitalInputSchema = z.object({
    metric_type: z.string().min(1).max(50),
    value: z.number().optional().nullable(),
    unit: z.string().max(20).optional().nullable(),
    systolic: z.number().optional().nullable(),
    diastolic: z.number().optional().nullable(),
    meal_context: z.string().max(40).optional().nullable(),
    measured_at: z.string().optional().nullable(),
    notes: z.string().max(500).optional().nullable(),
  });

  const medicationInputSchema = z.object({
    name: z.string().min(1).max(200),
    dosage: z.string().max(100).optional().nullable(),
    frequency: z.string().max(100).optional().nullable(),
    route: z.string().max(50).optional().nullable(),
    prescribed_by: z.string().max(200).optional().nullable(),
    start_date: z.string().optional().nullable(),
    end_date: z.string().optional().nullable(),
    instructions: z.string().max(500).optional().nullable(),
    reminder_time: z.string().max(20).optional().nullable(),
    status: z.enum(["active", "paused", "completed", "discontinued"]).default("active"),
  });

  it("validates blood pressure readings with systolic and diastolic fields", () => {
    const validBP = {
      metric_type: "blood_pressure",
      systolic: 120,
      diastolic: 80,
      unit: "mmHg",
    };

    const parsed = vitalInputSchema.safeParse(validBP);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.systolic).toBe(120);
      expect(parsed.data.diastolic).toBe(80);
    }
  });

  it("rejects empty metric types for vitals", () => {
    const invalidVital = {
      metric_type: "",
      value: 98.6,
    };

    const parsed = vitalInputSchema.safeParse(invalidVital);
    expect(parsed.success).toBe(false);
  });

  it("validates active medication with reminders", () => {
    const validMed = {
      name: "Metformin",
      dosage: "500mg",
      frequency: "Twice daily with meals",
      reminder_time: "08:00 AM",
      status: "active" as const,
    };

    const parsed = medicationInputSchema.safeParse(validMed);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.name).toBe("Metformin");
      expect(parsed.data.status).toBe("active");
    }
  });

  it("rejects invalid medication status enum", () => {
    const invalidMed = {
      name: "Aspirin",
      status: "invalid_status",
    };

    const parsed = medicationInputSchema.safeParse(invalidMed);
    expect(parsed.success).toBe(false);
  });

  it("validates doctor prescription inputs with prescribed items", () => {
    const prescriptionSchema = z.object({
      patient_id: z.string().uuid(),
      doctor_name: z.string().min(1),
      medications: z.array(
        z.object({
          name: z.string().min(1),
          dosage: z.string().min(1),
          frequency: z.string().min(1),
        })
      ),
    });

    const validRx = {
      patient_id: "550e8400-e29b-41d4-a716-446655440000",
      doctor_name: "Dr. Sarah Mitchell",
      medications: [
        { name: "Amoxicillin", dosage: "500mg", frequency: "Three times daily" },
      ],
    };

    const parsed = prescriptionSchema.safeParse(validRx);
    expect(parsed.success).toBe(true);
  });
});
