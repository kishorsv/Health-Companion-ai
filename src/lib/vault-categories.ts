/** Client-safe shared metadata for the Health Vault. */

export const VAULT_CATEGORIES = [
  { value: "medical_report", label: "Medical report" },
  { value: "lab_report", label: "Lab report" },
  { value: "prescription", label: "Prescription" },
  { value: "vaccination", label: "Vaccination record" },
  { value: "doctor_note", label: "Doctor note" },
  { value: "allergy", label: "Allergy record" },
  { value: "medical_history", label: "Medical history" },
  { value: "insurance", label: "Insurance document" },
  { value: "other", label: "Other health document" },
] as const;

export type VaultCategory = (typeof VAULT_CATEGORIES)[number]["value"];

export const VAULT_CATEGORY_VALUES = VAULT_CATEGORIES.map((c) => c.value) as [VaultCategory, ...VaultCategory[]];

export function categoryLabel(value: string): string {
  return VAULT_CATEGORIES.find((c) => c.value === value)?.label ?? "Other health document";
}

export const VAULT_ACCEPT =
  "application/pdf,image/png,image/jpeg,image/webp,image/heic,text/plain";

export const VAULT_ALLOWED_MIME = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/heic",
  "text/plain",
] as const;

export const VAULT_MAX_BYTES = 12 * 1024 * 1024;
