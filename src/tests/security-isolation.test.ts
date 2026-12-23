import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { sanitizeAuditMetadata } from "@/lib/audit/logger";
import { getPublicEnv, getServerAdminEnv } from "@/lib/env";

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
      results.push(full);
    }
  }
  return results;
}

describe("Security boundaries", () => {
  it("redacts sensitive keys in audit metadata", () => {
    const sanitized = sanitizeAuditMetadata({
      roleKey: "company_admin",
      password: "secret-password",
      access_token: "jwt-123",
      nested: {
        service_role_key: "sb_secret_xyz",
        department: "Engineering",
      },
    });

    expect(sanitized.roleKey).toBe("company_admin");
    expect(sanitized.password).toBe("[REDACTED]");
    expect(sanitized.access_token).toBe("[REDACTED]");
    expect((sanitized.nested as Record<string, unknown>).service_role_key).toBe("[REDACTED]");
    expect((sanitized.nested as Record<string, unknown>).department).toBe("Engineering");
  });

  it("blocks getServerAdminEnv when window is defined", () => {
    const originalWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {};
    try {
      expect(() => getServerAdminEnv()).toThrow(/SECURITY VIOLATION/);
    } finally {
      if (originalWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = originalWindow;
      }
    }
  });

  it("validates NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", () => {
    const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const prevKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test_key";
    try {
      const env = getPublicEnv();
      expect(env.NEXT_PUBLIC_SUPABASE_URL).toBe("https://example.supabase.co");
      expect(env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY).toBe("sb_publishable_test_key");
    } finally {
      process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = prevKey;
    }
  });

  it("ensures no client component imports createAdminClient or SUPABASE_SERVICE_ROLE_KEY", () => {
    const srcDir = path.resolve(process.cwd(), "src");
    const files = collectTsFiles(srcDir);

    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      const isClientComponent =
        content.startsWith('"use client"') || content.startsWith("'use client'");
      if (isClientComponent) {
        expect(content).not.toContain("supabase/admin");
        expect(content).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
      }
    }
  });
});
