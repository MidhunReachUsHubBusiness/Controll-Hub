import { describe, expect, it } from "vitest";
import {
  leaveRequestSchema,
  timeEntrySchema,
  validateCheckInAllowed,
  validateCheckOutAllowed,
} from "@/lib/validations/attendance";
import { employeeSchema } from "@/lib/validations/employees";
import { leadSchema } from "@/lib/validations/crm";
import { projectSchema, taskSchema } from "@/lib/validations/projects";
import { formatMinutes, getWorkDateInTimeZone } from "@/lib/utils";

describe("Phase 2 Business Logic & Validations", () => {
  it("prevents duplicate check-ins and invalid check-outs", () => {
    expect(() => validateCheckInAllowed(null)).not.toThrow();
    expect(() => validateCheckInAllowed({ id: "rec-1" })).toThrow(/already checked in/i);

    expect(() => validateCheckOutAllowed(null, "2026-12-23T17:00:00Z")).toThrow(
      /no active check-in/i
    );
    expect(() =>
      validateCheckOutAllowed(
        { id: "rec-1", check_in_at: "2026-12-23T09:00:00Z", check_out_at: "2026-12-23T17:00:00Z" },
        "2026-12-23T18:00:00Z"
      )
    ).toThrow(/already checked out/i);
    expect(() =>
      validateCheckOutAllowed(
        { id: "rec-1", check_in_at: "2026-12-23T09:00:00Z", check_out_at: null },
        "2026-12-23T08:00:00Z"
      )
    ).toThrow(/after check-in/i);
    expect(() =>
      validateCheckOutAllowed(
        { id: "rec-1", check_in_at: "2026-12-23T09:00:00Z", check_out_at: null },
        "2026-12-23T17:30:00Z"
      )
    ).not.toThrow();
  });

  it("computes timezone-aware work dates and formats minutes", () => {
    const utcMidnight = new Date("2026-12-23T01:00:00Z");
    expect(getWorkDateInTimeZone("America/New_York", utcMidnight)).toBe("2026-12-22");
    expect(getWorkDateInTimeZone("Asia/Kolkata", utcMidnight)).toBe("2026-12-23");
    expect(formatMinutes(135)).toBe("2h 15m");
  });

  it("validates employee, lead, project, task, time entry, and leave schemas", () => {
    expect(
      employeeSchema.safeParse({
        employeeNumber: "EMP-001",
        firstName: "Jane",
        lastName: "Doe",
        workEmail: "jane@acme.io",
        jobTitle: "Software Engineer",
        departmentId: "550e8400-e29b-41d4-a716-446655440000",
        employmentType: "full_time",
        status: "active",
        joiningDate: "2026-01-15",
      }).success
    ).toBe(true);

    expect(
      leadSchema.safeParse({
        companyName: "Beta Corp",
        contactName: "Sam Lee",
        email: "sam@beta.io",
        source: "referral",
        priority: "high",
        estimatedValue: 25000,
      }).success
    ).toBe(true);

    expect(
      projectSchema.safeParse({
        projectNumber: "PRJ-001",
        name: "Core API Rebuild",
        projectType: "internal",
        status: "active",
        priority: "high",
        progress: 50,
      }).success
    ).toBe(true);

    expect(
      taskSchema.safeParse({
        projectId: "550e8400-e29b-41d4-a716-446655440000",
        title: "Implement RBAC tests",
        status: "in_progress",
        priority: "high",
        assigneeMembershipIds: [],
      }).success
    ).toBe(true);

    expect(
      timeEntrySchema.safeParse({
        projectId: "550e8400-e29b-41d4-a716-446655440000",
        entryDate: "2026-12-23",
        durationMinutes: 120,
        isBillable: true,
        isManual: false,
      }).success
    ).toBe(true);

    expect(
      leaveRequestSchema.safeParse({
        leaveTypeId: "550e8400-e29b-41d4-a716-446655440000",
        startDate: "2026-12-28",
        endDate: "2026-12-25",
        totalDays: 2,
      }).success
    ).toBe(false);
  });
});
