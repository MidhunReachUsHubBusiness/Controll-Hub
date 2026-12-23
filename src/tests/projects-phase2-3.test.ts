import { describe, expect, it } from "vitest";
import {
  calculateMilestoneProgress,
  isProjectOverdue,
  summarizeProjects,
} from "@/lib/projects/metrics";
import { milestoneSchema, projectSchema } from "@/lib/validations/projects";
import { hasPermission } from "@/lib/auth/rbac";
import { PERMISSIONS } from "@/lib/auth/constants";
import type { Project } from "@/types/phase2";

describe("Phase 2.3 Project Management Module", () => {
  it("calculates milestone progress, overdue status, and portfolio summary", () => {
    expect(calculateMilestoneProgress([])).toBe(0);
    expect(
      calculateMilestoneProgress([
        { status: "completed" },
        { status: "in_progress" },
        { status: "completed" },
        { status: "pending" },
      ])
    ).toBe(50);

    expect(
      isProjectOverdue(
        { status: "active", end_date: "2026-12-20", is_archived: false },
        "2026-12-23"
      )
    ).toBe(true);
    expect(
      isProjectOverdue(
        { status: "completed", end_date: "2026-12-20", is_archived: false },
        "2026-12-23"
      )
    ).toBe(false);

    const sampleProjects: Project[] = [
      {
        id: "p1",
        tenant_id: "t1",
        project_number: "PRJ-001",
        name: "Cloud Migration",
        description: null,
        project_type: "client",
        customer_id: "c1",
        owner_membership_id: "m1",
        manager_membership_id: "m1",
        manager_employee_id: "e1",
        status: "active",
        priority: "high",
        start_date: "2026-11-01",
        end_date: "2026-12-10",
        budget: 50000,
        estimated_cost: 35000,
        progress: 75,
        is_archived: false,
        notes: null,
        created_at: "2026-11-01T00:00:00Z",
        updated_at: "2026-12-01T00:00:00Z",
      },
      {
        id: "p2",
        tenant_id: "t1",
        project_number: "PRJ-002",
        name: "Internal Portal",
        description: null,
        project_type: "internal",
        customer_id: null,
        owner_membership_id: "m1",
        manager_membership_id: "m1",
        manager_employee_id: null,
        status: "completed",
        priority: "medium",
        start_date: "2026-10-01",
        end_date: "2026-11-30",
        budget: 10000,
        estimated_cost: 9000,
        progress: 100,
        is_archived: false,
        notes: null,
        created_at: "2026-10-01T00:00:00Z",
        updated_at: "2026-11-30T00:00:00Z",
      },
    ];

    const summary = summarizeProjects(sampleProjects, "2026-12-23");
    expect(summary.total).toBe(2);
    expect(summary.active).toBe(1);
    expect(summary.completed).toBe(1);
    expect(summary.overdue).toBe(1);
    expect(summary.totalBudget).toBe(60000);
    expect(summary.totalEstimatedCost).toBe(44000);
  });

  it("validates project date ranges and milestones", () => {
    const invalidDates = projectSchema.safeParse({
      projectNumber: "PRJ-003",
      name: "Bad Dates",
      projectType: "internal",
      status: "planning",
      priority: "low",
      startDate: "2026-12-30",
      endDate: "2026-12-01",
      progress: 0,
    });
    expect(invalidDates.success).toBe(false);

    const validMilestone = milestoneSchema.safeParse({
      projectId: "550e8400-e29b-41d4-a716-446655440000",
      title: "Architecture Sign-off",
      dueDate: "2026-12-31",
    });
    expect(validMilestone.success).toBe(true);
  });

  it("enforces granular project RBAC permissions", () => {
    const viewerPerms = [PERMISSIONS.PROJECTS_VIEW];
    expect(hasPermission(viewerPerms, PERMISSIONS.PROJECTS_VIEW)).toBe(true);
    expect(hasPermission(viewerPerms, PERMISSIONS.PROJECTS_CREATE)).toBe(false);
    expect(hasPermission(viewerPerms, PERMISSIONS.PROJECTS_ARCHIVE)).toBe(false);
    expect(hasPermission(viewerPerms, PERMISSIONS.PROJECTS_MANAGE_MEMBERS)).toBe(false);
    expect(hasPermission(viewerPerms, PERMISSIONS.PROJECTS_MANAGE_MILESTONES)).toBe(false);
    expect(hasPermission(viewerPerms, PERMISSIONS.PROJECTS_VIEW_REPORTS)).toBe(false);
  });
});
