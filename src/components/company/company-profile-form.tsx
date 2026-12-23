"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Loader2, Save } from "lucide-react";
import { updateCompanyProfileAction } from "@/actions/tenant";
import {
  updateCompanyProfileSchema,
  type UpdateCompanyProfileInput,
} from "@/lib/validations/company";
import { COMPANY_SIZES, COUNTRIES, INDUSTRIES, TIMEZONES } from "@/lib/auth/constants";
import type { Tenant } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

export function CompanyProfileForm({
  tenant,
  canEdit,
}: {
  tenant: Tenant;
  canEdit: boolean;
}) {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<UpdateCompanyProfileInput>({
    resolver: zodResolver(updateCompanyProfileSchema),
    defaultValues: {
      name: tenant.name,
      legalName: tenant.legal_name ?? "",
      industry: tenant.industry,
      businessEmail: tenant.business_email,
      country: tenant.country,
      timezone: tenant.timezone,
      website: tenant.website ?? "",
      companySize: tenant.company_size ?? "11-50",
    },
  });

  async function onSubmit(values: UpdateCompanyProfileInput) {
    const res = await updateCompanyProfileAction(values);
    if (!res.success) {
      toast.error(res.error ?? "Failed to update company profile");
      return;
    }
    toast.success("Company profile updated");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)}>
      <Card>
        <CardHeader>
          <CardTitle>Organization Details</CardTitle>
          <CardDescription>
            Workspace URL slug: <span className="font-mono text-foreground">{tenant.slug}</span>
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="name">Company name</Label>
            <Input id="name" disabled={!canEdit} {...register("name")} />
            {errors.name ? <p className="text-xs text-destructive">{errors.name.message}</p> : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="legalName">Legal name</Label>
            <Input id="legalName" disabled={!canEdit} {...register("legalName")} />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="businessEmail">Business email</Label>
            <Input id="businessEmail" type="email" disabled={!canEdit} {...register("businessEmail")} />
            {errors.businessEmail ? (
              <p className="text-xs text-destructive">{errors.businessEmail.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="industry">Industry</Label>
            <Select id="industry" disabled={!canEdit} {...register("industry")}>
              {INDUSTRIES.map((i) => (
                <option key={i} value={i}>
                  {i}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="country">Country</Label>
            <Select id="country" disabled={!canEdit} {...register("country")}>
              {COUNTRIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="timezone">Timezone</Label>
            <Select id="timezone" disabled={!canEdit} {...register("timezone")}>
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="companySize">Team size</Label>
            <Select id="companySize" disabled={!canEdit} {...register("companySize")}>
              {COMPANY_SIZES.map((s) => (
                <option key={s} value={s}>
                  {s} employees
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="website">Website</Label>
            <Input id="website" type="url" disabled={!canEdit} {...register("website")} />
            {errors.website ? (
              <p className="text-xs text-destructive">{errors.website.message}</p>
            ) : null}
          </div>
        </CardContent>
        {canEdit ? (
          <CardFooter className="flex justify-end border-t border-border pt-6">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Save Profile
            </Button>
          </CardFooter>
        ) : null}
      </Card>
    </form>
  );
}
