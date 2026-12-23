import { z } from "zod";

export const createRoleSchema = z.object({
  name: z.string().trim().min(2, "Role name must be at least 2 characters").max(60),
  key: z
    .string()
    .trim()
    .min(2, "Role key must be at least 2 characters")
    .max(40)
    .regex(/^[a-z0-9_]+$/, "Role key may only contain lowercase letters, numbers, and underscores"),
  description: z.string().trim().max(300).optional().or(z.literal("")),
  permissionIds: z.array(z.string().uuid()).min(1, "Select at least one permission"),
});

export const updateRolePermissionsSchema = z.object({
  roleId: z.string().uuid(),
  name: z.string().trim().min(2).max(60).optional(),
  description: z.string().trim().max(300).optional().or(z.literal("")),
  permissionIds: z.array(z.string().uuid()),
});

export type CreateRoleInput = z.infer<typeof createRoleSchema>;
export type UpdateRolePermissionsInput = z.infer<typeof updateRolePermissionsSchema>;
