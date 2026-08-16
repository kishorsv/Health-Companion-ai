import { ShieldCheck, TriangleAlert, Info } from "lucide-react";

export const DISCLAIMER_TEXT =
  "AQENIX Health provides health information and educational support. It does not diagnose conditions, prescribe treatment, or replace a qualified healthcare professional. For medical decisions, consult an appropriate healthcare professional.";

export function DisclaimerBar() {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/60 px-3 py-2 text-xs leading-relaxed text-muted-foreground">
      <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-primary" />
      <span>{DISCLAIMER_TEXT}</span>
    </div>
  );
}

export function SafetyNotice({ level }: { level: string }) {
  if (level === "emergency") {
    return (
      <div className="mt-3 flex items-start gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs font-medium text-destructive">
        <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
        <span>
          This looks potentially urgent. AQENIX cannot assess emergencies — please seek immediate
          professional or emergency care.
        </span>
      </div>
    );
  }
  if (level === "elevated") {
    return (
      <div className="mt-3 flex items-start gap-2 rounded-lg border border-caution bg-caution/40 px-3 py-2 text-xs text-caution-foreground">
        <Info className="mt-0.5 size-3.5 shrink-0" />
        <span>
          This is general information, not a diagnosis or treatment plan. A healthcare professional can
          interpret it alongside your history, symptoms and other results.
        </span>
      </div>
    );
  }
  return null;
}
