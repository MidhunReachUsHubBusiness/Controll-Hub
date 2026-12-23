import { z } from "zod";

export const leadSchema = z.object({
  companyName: z.string().trim().min(2, "Company name is required").max(120),
  contactName: z.string().trim().min(2, "Contact name is required").max(120),
  email: z.string().trim().email("Enter a valid email"),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  source: z.enum(["website", "referral", "outbound", "partner", "event", "other"]),
  estimatedValue: z.number().min(0).default(0),
  assignedMembershipId: z.string().uuid().optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
});

export const customerSchema = z.object({
  name: z.string().trim().min(2, "Customer name is required").max(120),
  legalName: z.string().trim().max(150).optional().or(z.literal("")),
  industry: z.string().trim().max(80).optional().or(z.literal("")),
  website: z.string().trim().url("Enter a valid URL").optional().or(z.literal("")),
  email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  country: z.string().trim().max(80).optional().or(z.literal("")),
  status: z.enum(["active", "inactive", "churned"]),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
});

export const contactSchema = z.object({
  customerId: z.string().uuid("Select a customer"),
  firstName: z.string().trim().min(1, "First name is required").max(80),
  lastName: z.string().trim().min(1, "Last name is required").max(80),
  email: z.string().trim().email("Enter a valid email"),
  phone: z.string().trim().max(40).optional().or(z.literal("")),
  jobTitle: z.string().trim().max(100).optional().or(z.literal("")),
  isPrimary: z.boolean().default(false),
});

export const opportunitySchema = z.object({
  title: z.string().trim().min(2, "Deal title is required").max(140),
  customerId: z.string().uuid("Select a customer"),
  stageId: z.string().uuid("Select a stage"),
  amount: z.number().min(0),
  probability: z.number().int().min(0).max(100),
  expectedCloseDate: z.string().optional().or(z.literal("")),
  notes: z.string().trim().max(1000).optional().or(z.literal("")),
});

export type LeadInput = z.infer<typeof leadSchema>;
export type CustomerInput = z.infer<typeof customerSchema>;
export type ContactInput = z.infer<typeof contactSchema>;
export type OpportunityInput = z.infer<typeof opportunitySchema>;
