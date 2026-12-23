import { z } from "zod";

export const leadSchema = z.object({
  companyName: z.string().trim().min(2, "Company name is required").max(120),
  contactName: z.string().trim().min(2, "Lead / contact name is required").max(120),
  email: z.string().trim().email("Enter a valid email"),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  website: z.string().trim().url("Enter a valid URL").optional().or(z.literal("")),
  industry: z.string().trim().max(80).optional().or(z.literal("")),
  source: z.enum(["website", "referral", "outbound", "partner", "event", "other"]),
  priority: z.enum(["low", "medium", "high", "urgent"]),
  estimatedValue: z.number().min(0),
  assignedEmployeeId: z.string().uuid().optional().or(z.literal("")),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
  allowDuplicate: z.boolean().optional(),
  duplicateOverrideReason: z.string().trim().max(300).optional().or(z.literal("")),
});

export const customerSchema = z.object({
  name: z.string().trim().min(2, "Customer name is required").max(120),
  legalName: z.string().trim().max(150).optional().or(z.literal("")),
  customerType: z.enum(["company", "individual"]),
  industry: z.string().trim().max(80).optional().or(z.literal("")),
  website: z.string().trim().url("Enter a valid URL").optional().or(z.literal("")),
  email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  address: z.string().trim().max(300).optional().or(z.literal("")),
  country: z.string().trim().max(80).optional().or(z.literal("")),
  status: z.enum(["active", "inactive", "churned"]),
  assignedEmployeeId: z.string().uuid().optional().or(z.literal("")),
  notes: z.string().trim().max(2000).optional().or(z.literal("")),
});

export const contactSchema = z.object({
  customerId: z.string().uuid("Select a customer"),
  firstName: z.string().trim().min(1, "First name is required").max(80),
  lastName: z.string().trim().min(1, "Last name is required").max(80),
  email: z.string().trim().email("Enter a valid email"),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  jobTitle: z.string().trim().max(100).optional().or(z.literal("")),
  isPrimary: z.boolean(),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
});

export const opportunitySchema = z.object({
  title: z.string().trim().min(2, "Opportunity name is required").max(140),
  customerId: z.string().uuid("Select a customer"),
  contactId: z.string().uuid().optional().or(z.literal("")),
  stageId: z.string().uuid("Select a pipeline stage"),
  assignedEmployeeId: z.string().uuid().optional().or(z.literal("")),
  amount: z.number().min(0),
  currency: z.string().trim().min(3).max(5).default("USD"),
  probability: z.number().int().min(0).max(100),
  expectedCloseDate: z.string().optional().or(z.literal("")),
  competitorInfo: z.string().trim().max(500).optional().or(z.literal("")),
  description: z.string().trim().max(2000).optional().or(z.literal("")),
  lossReason: z.string().trim().max(300).optional().or(z.literal("")),
});

export const pipelineStageSchema = z.object({
  name: z.string().trim().min(2, "Stage name is required").max(60),
  key: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9_]+$/, "Lowercase letters, numbers, and underscores only"),
  position: z.number().int().min(1).max(100),
  defaultProbability: z.number().int().min(0).max(100),
  isWon: z.boolean(),
  isLost: z.boolean(),
});

export const crmActivitySchema = z.object({
  entityType: z.enum(["lead", "customer", "contact", "opportunity"]),
  entityId: z.string().uuid(),
  activityType: z.enum(["note", "call", "email", "meeting", "status_change"]),
  summary: z.string().trim().min(2, "Summary is required").max(200),
  details: z.string().trim().max(2000).optional().or(z.literal("")),
  outcome: z.string().trim().max(200).optional().or(z.literal("")),
});

export const crmFollowupSchema = z.object({
  entityType: z.enum(["lead", "customer", "contact", "opportunity"]),
  entityId: z.string().uuid(),
  title: z.string().trim().min(2, "Title is required").max(160),
  dueAt: z.string().min(1, "Due date is required"),
  reminderAt: z.string().optional().or(z.literal("")),
  assignedEmployeeId: z.string().uuid().optional().or(z.literal("")),
});

export type LeadInput = z.infer<typeof leadSchema>;
export type CustomerInput = z.infer<typeof customerSchema>;
export type ContactInput = z.infer<typeof contactSchema>;
export type OpportunityInput = z.infer<typeof opportunitySchema>;
export type PipelineStageInput = z.infer<typeof pipelineStageSchema>;
export type CrmActivityInput = z.infer<typeof crmActivitySchema>;
export type CrmFollowupInput = z.infer<typeof crmFollowupSchema>;
