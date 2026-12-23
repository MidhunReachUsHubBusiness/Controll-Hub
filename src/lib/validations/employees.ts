import { z } from "zod";

export const employeeSchema = z.object({
  employeeNumber: z.string().trim().min(1, "Employee number is required").max(40),
  firstName: z.string().trim().min(1, "First name is required").max(80),
  lastName: z.string().trim().min(1, "Last name is required").max(80),
  workEmail: z.string().trim().email("Enter a valid work email"),
  personalEmail: z.string().trim().email("Enter a valid personal email").optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  jobTitle: z.string().trim().min(2, "Job title is required").max(100),
  departmentId: z.string().uuid("Select a department"),
  managerEmployeeId: z.string().uuid().optional().or(z.literal("")),
  membershipId: z.string().uuid().optional().or(z.literal("")),
  employmentType: z.enum(["full_time", "part_time", "contract", "intern"]),
  status: z.enum(["active", "on_leave", "terminated", "onboarding"]),
  joiningDate: z.string().min(1, "Joining date is required"),
  probationEndDate: z.string().optional().or(z.literal("")),
  terminationDate: z.string().optional().or(z.literal("")),
  workLocation: z.string().trim().max(120).optional().or(z.literal("")),
  emergencyContactName: z.string().trim().max(100).optional().or(z.literal("")),
  emergencyContactPhone: z.string().trim().max(40).optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
});

export const employeeSelfUpdateSchema = z.object({
  personalEmail: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  workLocation: z.string().trim().max(120).optional().or(z.literal("")),
  emergencyContactName: z.string().trim().max(100).optional().or(z.literal("")),
  emergencyContactPhone: z.string().trim().max(40).optional().or(z.literal("")),
});

export const employeeDocMetadataSchema = z.object({
  employeeId: z.string().uuid(),
  title: z.string().trim().min(2, "Title is required").max(120),
  documentType: z.enum(["contract", "id_proof", "tax_form", "certification", "nda", "other"]),
  referenceCode: z.string().trim().max(80).optional().or(z.literal("")),
  issuedAt: z.string().optional().or(z.literal("")),
  expiresAt: z.string().optional().or(z.literal("")),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
});

export type EmployeeInput = z.infer<typeof employeeSchema>;
export type EmployeeSelfUpdateInput = z.infer<typeof employeeSelfUpdateSchema>;
export type EmployeeDocMetadataInput = z.infer<typeof employeeDocMetadataSchema>;
