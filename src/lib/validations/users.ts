import { z } from "zod";

export const inviteUserSchema = z.object({
  email: z.string().trim().email("Enter a valid work email"),
  roleId: z.string().uuid("Select a valid role"),
  departmentId: z.string().uuid().optional().or(z.literal("")),
});

export const updateMembershipSchema = z.object({
  membershipId: z.string().uuid(),
  departmentId: z.string().uuid().nullable().optional(),
  jobTitle: z.string().trim().max(100).nullable().optional(),
  status: z.enum(["active", "inactive", "suspended"]).optional(),
  roleIds: z.array(z.string().uuid()).min(1, "At least one role must be assigned"),
});

export type InviteUserInput = z.infer<typeof inviteUserSchema>;
export type UpdateMembershipInput = z.infer<typeof updateMembershipSchema>;
