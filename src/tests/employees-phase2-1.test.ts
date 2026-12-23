import { describe, expect, it } from "vitest";
import {
  redactSensitiveEmployeeFields,
  wouldCreateReportingCycle,
} from "@/lib/employees/hierarchy";
import { hasPermission } from "@/lib/auth/rbac";
import { PERMISSIONS } from "@/lib/auth/constants";
import { employeeSchema, employeeSelfUpdateSchema } from "@/lib/validations/employees";
import type { Employee } from "@/types/phase2";

describe("Phase 2.1 Employee Management", () => {
  it("prevents self-reporting and circular reporting hierarchies", () => {
    const nodes = [
      { id: "e1", manager_employee_id: null },
      { id: "e2", manager_employee_id: "e1" },
      { id: "e3", manager_employee_id: "e2" },
    ];

    // Self-reporting
    expect(wouldCreateReportingCycle(nodes, "e1", "e1")).toBe(true);
    // 2-node & 3-node cycle (e1 -> e3 where e3 -> e2 -> e1)
    expect(wouldCreateReportingCycle(nodes, "e1", "e2")).toBe(true);
    expect(wouldCreateReportingCycle(nodes, "e1", "e3")).toBe(true);
    // Valid reporting (e3 -> e1 or clearing manager)
    expect(wouldCreateReportingCycle(nodes, "e3", "e1")).toBe(false);
    expect(wouldCreateReportingCycle(nodes, "e2", null)).toBe(false);
  });

  it("redacts sensitive HR fields when user lacks employees.view_sensitive", () => {
    const sample: Employee = {
      id: "e1",
      tenant_id: "t1",
      membership_id: null,
      auth_user_id: null,
      employee_number: "EMP-001",
      first_name: "Alice",
      last_name: "Smith",
      work_email: "alice@acme.io",
      personal_email: "alice.personal@gmail.com",
      phone: "+1-555-0199",
      job_title: "Staff Engineer",
      department_id: "d1",
      manager_employee_id: null,
      employment_type: "full_time",
      status: "active",
      joining_date: "2025-01-10",
      probation_end_date: null,
      termination_date: null,
      work_location: "Remote",
      emergency_contact_name: "Bob Smith",
      emergency_contact_phone: "+1-555-0100",
      notes: "Confidential performance review note",
      created_by: null,
      created_at: "2025-01-10T00:00:00Z",
      updated_at: "2025-01-10T00:00:00Z",
    };

    const redacted = redactSensitiveEmployeeFields(sample, false);
    expect(redacted.work_email).toBe("alice@acme.io");
    expect(redacted.personal_email).toBeNull();
    expect(redacted.phone).toBeNull();
    expect(redacted.emergency_contact_name).toBeNull();
    expect(redacted.emergency_contact_phone).toBeNull();
    expect(redacted.notes).toBeNull();

    const unredacted = redactSensitiveEmployeeFields(sample, true);
    expect(unredacted.personal_email).toBe("alice.personal@gmail.com");
    expect(unredacted.notes).toBe("Confidential performance review note");
  });

  it("enforces granular employee permissions and self-service schema restrictions", () => {
    const basicViewerPerms = [PERMISSIONS.EMPLOYEES_VIEW, PERMISSIONS.EMPLOYEES_UPDATE_OWN_PROFILE];
    expect(hasPermission(basicViewerPerms, PERMISSIONS.EMPLOYEES_VIEW)).toBe(true);
    expect(hasPermission(basicViewerPerms, PERMISSIONS.EMPLOYEES_CREATE)).toBe(false);
    expect(hasPermission(basicViewerPerms, PERMISSIONS.EMPLOYEES_VIEW_SENSITIVE)).toBe(false);
    expect(hasPermission(basicViewerPerms, PERMISSIONS.EMPLOYEES_DEACTIVATE)).toBe(false);
    expect(hasPermission(basicViewerPerms, PERMISSIONS.EMPLOYEES_INVITE)).toBe(false);

    // Self-service schema omits restricted HR fields (status, jobTitle, employeeNumber)
    const selfShape = employeeSelfUpdateSchema.safeParse({
      personalEmail: "me@example.com",
      phone: "+1-555-0123",
      workLocation: "NYC",
    });
    expect(selfShape.success).toBe(true);

    // Required fields enforced on creation
    const missingDept = employeeSchema.safeParse({
      employeeNumber: "EMP-002",
      firstName: "John",
      lastName: "Doe",
      workEmail: "john@acme.io",
      jobTitle: "Engineer",
      departmentId: "",
      employmentType: "full_time",
      status: "active",
      joiningDate: "2026-01-01",
    });
    expect(missingDept.success).toBe(false);
  });
});
