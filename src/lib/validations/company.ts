import { z } from "zod";

export const createCompanySchema = z.object({
  name: z.string().trim().min(2, "Company name must be at least 2 characters").max(120),
  slug: z
    .string()
    .trim()
    .min(2, "Workspace URL slug must be at least 2 characters")
    .max(60)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug may only contain lowercase letters, numbers, and hyphens"),
  legalName: z.string().trim().max(150).optional().or(z.literal("")),
  industry: z.string().trim().min(2, "Select an industry").max(80),
  businessEmail: z.string().trim().email("Enter a valid business email"),
  country: z.string().trim().min(2, "Select a country").max(80),
  timezone: z.string().trim().min(2, "Select a timezone").max(80),
  website: z
    .string()
    .trim()
    .url("Enter a valid URL (e.g. https://company.com)")
    .optional()
    .or(z.literal("")),
  companySize: z.string().trim().max(40).optional().or(z.literal("")),
});

export const updateCompanyProfileSchema = createCompanySchema.omit({ slug: true });

export type CreateCompanyInput = z.infer<typeof createCompanySchema>;
export type UpdateCompanyProfileInput = z.infer<typeof updateCompanyProfileSchema>;
