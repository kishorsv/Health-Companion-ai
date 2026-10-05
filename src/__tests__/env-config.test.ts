import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("Environment and Security Configuration", () => {
  it("has a valid .env.example with required variables documented", () => {
    const envExamplePath = path.resolve(process.cwd(), ".env.example");
    expect(fs.existsSync(envExamplePath)).toBe(true);

    const envContent = fs.readFileSync(envExamplePath, "utf-8");
    expect(envContent).toContain("VITE_SUPABASE_URL");
    expect(envContent).toContain("VITE_SUPABASE_ANON_KEY");
    expect(envContent).toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect(envContent).toContain("AI_API_KEY");
  });

  it("ensures .env and secrets are in .gitignore to prevent committing secrets", () => {
    const gitignorePath = path.resolve(process.cwd(), ".gitignore");
    expect(fs.existsSync(gitignorePath)).toBe(true);

    const gitignoreContent = fs.readFileSync(gitignorePath, "utf-8");
    expect(gitignoreContent).toContain(".env");
    expect(gitignoreContent).toContain(".env.local");
  });
});
