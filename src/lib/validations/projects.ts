import { z } from "zod";

export const projectSchema = z
  .object({
    projectNumber: z.string().trim().min(1, "Project number is required").max(40),
    name: z.string().trim().min(2, "Project name is required").max(120),
    description: z.string().trim().max(2000).optional().or(z.literal("")),
    projectType: z.enum(["internal", "client"]),
    customerId: z.string().uuid().optional().or(z.literal("")),
    managerMembershipId: z.string().uuid().optional().or(z.literal("")),
    managerEmployeeId: z.string().uuid().optional().or(z.literal("")),
    status: z.enum(["planning", "active", "on_hold", "completed", "cancelled"]),
    priority: z.enum(["low", "medium", "high", "urgent"]),
    startDate: z.string().optional().or(z.literal("")),
    endDate: z.string().optional().or(z.literal("")),
    budget: z.number().min(0).nullable().optional(),
    estimatedCost: z.number().min(0).nullable().optional(),
    progress: z.number().int().min(0).max(100),
    notes: z.string().trim().max(2000).optional().or(z.literal("")),
  })
  .refine(
    (d) => !d.startDate || !d.endDate || d.endDate >= d.startDate,
    { message: "End date must be on or after start date", path: ["endDate"] }
  );

export const milestoneSchema = z.object({
  projectId: z.string().uuid(),
  title: z.string().trim().min(2, "Title is required").max(120),
  description: z.string().trim().max(500).optional().or(z.literal("")),
  dueDate: z.string().optional().or(z.literal("")),
  ownerEmployeeId: z.string().uuid().optional().or(z.literal("")),
  status: z.enum(["pending", "in_progress", "completed"]).optional(),
});

export const taskSchema = z.object({
  projectId: z.string().uuid("Select a project"),
  parentTaskId: z.string().uuid().optional().or(z.literal("")),
  title: z.string().trim().min(2, "Task title is required").max(160),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  status: z.enum(["todo", "in_progress", "in_review", "done", "blocked"]),
  priority: z.enum(["low", "medium", "high", "urgent"]),
  startDate: z.string().optional().or(z.literal("")),
  dueDate: z.string().optional().or(z.literal("")),
  estimatedHours: z.number().min(0).nullable().optional(),
  assigneeMembershipIds: z.array(z.string().uuid()),
});

export type ProjectInput = z.infer<typeof projectSchema>;
export type MilestoneInput = z.infer<typeof milestoneSchema>;
export type TaskInput = z.infer<typeof taskSchema>;
