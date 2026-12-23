import { z } from "zod";

export const departmentSchema = z.object({
  name: z.string().trim().min(2, "Department name must be at least 2 characters").max(80),
  code: z.string().trim().max(20).optional().or(z.literal("")),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  managerMembershipId: z.string().uuid().optional().or(z.literal("")),
  status: z.enum(["active", "inactive"]),
});

export type DepartmentInput = z.infer<typeof departmentSchema>;
