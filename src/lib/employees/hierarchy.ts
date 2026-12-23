import type { Employee } from "@/types/phase2";

export interface ReportingNode {
  id: string;
  manager_employee_id: string | null;
}

/**
 * Checks whether assigning `proposedManagerId` to `employeeId` would create a
 * self-reporting or circular reporting hierarchy within the same tenant.
 */
export function wouldCreateReportingCycle(
  nodes: readonly ReportingNode[],
  employeeId: string,
  proposedManagerId: string | null | undefined
): boolean {
  if (!proposedManagerId) return false;
  if (proposedManagerId === employeeId) return true;

  const managerMap = new Map<string, string | null>();
  for (const n of nodes) {
    managerMap.set(n.id, n.manager_employee_id);
  }

  const visited = new Set<string>([employeeId]);
  let cursor: string | null | undefined = proposedManagerId;

  while (cursor) {
    if (visited.has(cursor)) {
      return true;
    }
    visited.add(cursor);
    cursor = managerMap.get(cursor) ?? null;
  }

  return false;
}

/**
 * Redacts restricted HR fields (personal_email, phone, notes, emergency contact)
 * when the viewer lacks `employees.view_sensitive` and is not viewing their own record.
 */
export function redactSensitiveEmployeeFields(
  employee: Employee,
  canViewSensitive: boolean
): Employee {
  if (canViewSensitive) return employee;
  return {
    ...employee,
    personal_email: null,
    phone: null,
    emergency_contact_name: null,
    emergency_contact_phone: null,
    notes: null,
  };
}
