import { z } from "zod";

export const timeEntrySchema = z.object({
  projectId: z.string().uuid("Select a project"),
  taskId: z.string().uuid().optional().or(z.literal("")),
  entryDate: z.string().min(1, "Date is required"),
  durationMinutes: z.number().int().min(1, "Duration must be at least 1 minute").max(1440),
  isBillable: z.boolean().default(true),
  isManual: z.boolean().default(false),
  description: z.string().trim().max(500).optional().or(z.literal("")),
});

export const leaveRequestSchema = z
  .object({
    leaveTypeId: z.string().uuid("Select a leave type"),
    startDate: z.string().min(1, "Start date is required"),
    endDate: z.string().min(1, "End date is required"),
    totalDays: z.number().min(0.5, "Must be at least 0.5 days").max(365),
    reason: z.string().trim().max(500).optional().or(z.literal("")),
  })
  .refine((d) => d.endDate >= d.startDate, {
    message: "End date must be on or after start date",
    path: ["endDate"],
  });

export function validateCheckInAllowed(existingRecord: { id: string } | null): void {
  if (existingRecord) {
    throw new Error("You have already checked in for today's work date.");
  }
}

export function validateCheckOutAllowed(
  existingRecord: { id: string; check_in_at: string; check_out_at: string | null } | null,
  checkOutIso: string
): void {
  if (!existingRecord) {
    throw new Error("No active check-in found for today. Please check in first.");
  }
  if (existingRecord.check_out_at) {
    throw new Error("You have already checked out for today.");
  }
  if (new Date(checkOutIso).getTime() <= new Date(existingRecord.check_in_at).getTime()) {
    throw new Error("Check-out time must be after check-in time.");
  }
}

export type TimeEntryInput = z.infer<typeof timeEntrySchema>;
export type LeaveRequestInput = z.infer<typeof leaveRequestSchema>;
