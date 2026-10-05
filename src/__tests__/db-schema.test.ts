import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Database Migration Schemas", () => {
  const migrationsDir = path.resolve(process.cwd(), "supabase/migrations");

  it("has migration files present in supabase/migrations", () => {
    expect(fs.existsSync(migrationsDir)).toBe(true);
    const files = fs.readdirSync(migrationsDir);
    expect(files.length).toBeGreaterThanOrEqual(2);
  });

  it("initial schema enables RLS and configures core tables", () => {
    const initialSql = fs
      .readFileSync(path.join(migrationsDir, "20261004000001_initial_schema.sql"), "utf-8")
      .toLowerCase();

    expect(initialSql).toContain("create table if not exists public.profiles");
    expect(initialSql).toContain("create table if not exists public.health_profiles");
    expect(initialSql).toContain("create table if not exists public.doctors");
    expect(initialSql).toContain("create table if not exists public.appointment_requests");
    expect(initialSql).toContain("create table if not exists public.conversations");
    expect(initialSql).toContain("create table if not exists public.messages");
    expect(initialSql).toContain("create table if not exists public.reports");
    expect(initialSql).toContain("create table if not exists public.vault_documents");

    // Check RLS enabled
    expect(initialSql).toContain("alter table public.profiles enable row level security;");
    expect(initialSql).toContain("alter table public.health_profiles enable row level security;");
    expect(initialSql).toContain("alter table public.appointment_requests enable row level security;");
    expect(initialSql).toContain("alter table public.conversations enable row level security;");
    expect(initialSql).toContain("alter table public.messages enable row level security;");
    expect(initialSql).toContain("alter table public.reports enable row level security;");
    expect(initialSql).toContain("alter table public.vault_documents enable row level security;");
  });

  it("vitals, medications, symptoms, and notifications schema enables RLS and realtime", () => {
    const vitalsSql = fs
      .readFileSync(
        path.join(migrationsDir, "20261004000002_add_vitals_medications_symptoms_notifications.sql"),
        "utf-8"
      )
      .toLowerCase();

    expect(vitalsSql).toContain("create table if not exists public.vitals");
    expect(vitalsSql).toContain("create table if not exists public.medications");
    expect(vitalsSql).toContain("create table if not exists public.symptoms");
    expect(vitalsSql).toContain("create table if not exists public.notifications");

    // Check RLS enabled
    expect(vitalsSql).toContain("alter table public.vitals enable row level security;");
    expect(vitalsSql).toContain("alter table public.medications enable row level security;");
    expect(vitalsSql).toContain("alter table public.symptoms enable row level security;");
    expect(vitalsSql).toContain("alter table public.notifications enable row level security;");

    // Realtime publication
    expect(vitalsSql).toContain("alter publication supabase_realtime add table public.notifications;");
    expect(vitalsSql).toContain("alter publication supabase_realtime add table public.vitals;");
    expect(vitalsSql).toContain("alter publication supabase_realtime add table public.medications;");
    expect(vitalsSql).toContain("alter publication supabase_realtime add table public.appointment_requests;");
  });

  it("performance migration establishes compound indexes and doctor authorization policies", () => {
    const perfSql = fs
      .readFileSync(
        path.join(migrationsDir, "20261004000003_performance_and_consistency.sql"),
        "utf-8"
      )
      .toLowerCase();

    expect(perfSql).toContain("idx_appointment_requests_doctor_status");
    expect(perfSql).toContain("idx_vitals_user_recorded");
    expect(perfSql).toContain("idx_medications_user_active");
    expect(perfSql).toContain("idx_notifications_user_unread_perf");
    expect(perfSql).toContain("idx_reports_user_type_date");
    expect(perfSql).toContain("doctors can view appointments assigned to them");
  });

  it("prescriptions and caregiver access migration configures tables, RLS, and realtime", () => {
    const rxSql = fs
      .readFileSync(
        path.join(migrationsDir, "20261004000004_prescriptions_and_caregiver_access.sql"),
        "utf-8"
      )
      .toLowerCase();

    expect(rxSql).toContain("create table if not exists public.prescriptions");
    expect(rxSql).toContain("create table if not exists public.caregiver_access");
    expect(rxSql).toContain("alter table public.prescriptions enable row level security;");
    expect(rxSql).toContain("alter table public.caregiver_access enable row level security;");
    expect(rxSql).toContain("patients can view own prescriptions");
    expect(rxSql).toContain("doctors can view and manage prescriptions for their patients");
    expect(rxSql).toContain("alter publication supabase_realtime add table public.prescriptions;");
  });
});
