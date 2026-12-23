import { describe, expect, it } from "vitest";
import { sanitizeAuthRedirectPath } from "@/lib/auth/redirect";

describe("Auth redirect path sanitization", () => {
  it("allows valid internal relative paths with query params", () => {
    expect(sanitizeAuthRedirectPath("/app/dashboard")).toBe("/app/dashboard");
    expect(sanitizeAuthRedirectPath("/app/projects/123?tab=tasks")).toBe(
      "/app/projects/123?tab=tasks"
    );
    expect(sanitizeAuthRedirectPath("/onboarding/company")).toBe("/onboarding/company");
  });

  it("rejects external, protocol-relative, backslash, and control-char URLs", () => {
    expect(sanitizeAuthRedirectPath("https://evil.com")).toBe("/app/dashboard");
    expect(sanitizeAuthRedirectPath("//evil.com/phish")).toBe("/app/dashboard");
    expect(sanitizeAuthRedirectPath("/\\evil.com")).toBe("/app/dashboard");
    expect(sanitizeAuthRedirectPath("javascript:alert(1)")).toBe("/app/dashboard");
    expect(sanitizeAuthRedirectPath("/app/dashboard\nLocation: evil")).toBe("/app/dashboard");
    expect(sanitizeAuthRedirectPath(null)).toBe("/app/dashboard");
    expect(sanitizeAuthRedirectPath("")).toBe("/app/dashboard");
  });
});
