"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Building2, Loader2 } from "lucide-react";
import { createCompanyAction } from "@/actions/tenant";
import { createCompanySchema, type CreateCompanyInput } from "@/lib/validations/company";
import { COMPANY_SIZES, COUNTRIES, INDUSTRIES, TIMEZONES } from "@/lib/auth/constants";
import { slugify } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export function CompanyOnboardingForm({ defaultEmail }: { defaultEmail: string }) {
  const [serverError, setServerError] = useState<string | null>(null);
  const [slugEditedManually, setSlugEditedManually] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CreateCompanyInput>({
    resolver: zodResolver(createCompanySchema),
    defaultValues: {
      name: "",
      slug: "",
      legalName: "",
      industry: "Software & IT",
      businessEmail: defaultEmail,
      country: "United States",
      timezone: "UTC",
      website: "",
      companySize: "11-50",
    },
  });

  const companyName = watch("name");

  useEffect(() => {
    if (!slugEditedManually) {
      setValue("slug", slugify(companyName || ""), { shouldValidate: companyName.length > 0 });
    }
  }, [companyName, slugEditedManually, setValue]);

  async function onSubmit(values: CreateCompanyInput) {
    setServerError(null);
    const result = await createCompanyAction(values);

    if (!result.success) {
      setServerError(result.error ?? "Failed to create company workspace.");
      return;
    }

    toast.success("Company workspace created");
    // Perform a full navigation so the newly-set HttpOnly active tenant cookie
    // bypasses any stale App Router prefetch cache from before onboarding.
    window.location.assign("/app/dashboard");
  }

  return (
    <Card className="w-full max-w-2xl">
      <CardHeader>
        <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <Building2 className="h-5 w-5" />
        </div>
        <CardTitle className="text-xl">Create your company workspace</CardTitle>
        <CardDescription>
          Set up your organization in ControlHub. You will be assigned as the initial Company
          Owner with full administrative control.
        </CardDescription>
      </CardHeader>
      <form onSubmit={handleSubmit(onSubmit)} noValidate>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          {serverError ? (
            <div
              role="alert"
              className="sm:col-span-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700"
            >
              {serverError}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="name">Company name *</Label>
            <Input id="name" placeholder="Acme Cloud Systems" {...register("name")} />
            {errors.name ? <p className="text-xs text-destructive">{errors.name.message}</p> : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="slug">Workspace URL slug *</Label>
            <Input
              id="slug"
              placeholder="acme-cloud-systems"
              {...register("slug", {
                onChange: () => setSlugEditedManually(true),
              })}
            />
            {errors.slug ? <p className="text-xs text-destructive">{errors.slug.message}</p> : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="legalName">Legal / registered name</Label>
            <Input
              id="legalName"
              placeholder="Acme Cloud Systems Inc."
              {...register("legalName")}
            />
            {errors.legalName ? (
              <p className="text-xs text-destructive">{errors.legalName.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="businessEmail">Business email *</Label>
            <Input
              id="businessEmail"
              type="email"
              placeholder="ops@acmecloud.io"
              {...register("businessEmail")}
            />
            {errors.businessEmail ? (
              <p className="text-xs text-destructive">{errors.businessEmail.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="industry">Industry *</Label>
            <Select id="industry" {...register("industry")}>
              {INDUSTRIES.map((ind) => (
                <option key={ind} value={ind}>
                  {ind}
                </option>
              ))}
            </Select>
            {errors.industry ? (
              <p className="text-xs text-destructive">{errors.industry.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="companySize">Team size</Label>
            <Select id="companySize" {...register("companySize")}>
              {COMPANY_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size} employees
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="country">Country *</Label>
            <Select id="country" {...register("country")}>
              {COUNTRIES.map((country) => (
                <option key={country} value={country}>
                  {country}
                </option>
              ))}
            </Select>
            {errors.country ? (
              <p className="text-xs text-destructive">{errors.country.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="timezone">Default timezone *</Label>
            <Select id="timezone" {...register("timezone")}>
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </Select>
            {errors.timezone ? (
              <p className="text-xs text-destructive">{errors.timezone.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="website">Company website</Label>
            <Input
              id="website"
              type="url"
              placeholder="https://acmecloud.io"
              {...register("website")}
            />
            {errors.website ? (
              <p className="text-xs text-destructive">{errors.website.message}</p>
            ) : null}
          </div>
        </CardContent>
        <CardFooter className="flex justify-end gap-3 border-t border-border pt-6">
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Create Company Workspace
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
