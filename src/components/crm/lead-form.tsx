"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { ArrowLeft, Loader2, Save } from "lucide-react";
import { createLeadAction } from "@/actions/crm";
import { leadSchema, type LeadInput } from "@/lib/validations/crm";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";

export function LeadForm({
  employees,
  sources,
  canAssign,
}: {
  employees: { id: string; label: string }[];
  sources: { key: string; name: string }[];
  canAssign: boolean;
}) {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);
  const [allowDuplicate, setAllowDuplicate] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LeadInput>({
    resolver: zodResolver(leadSchema),
    defaultValues: {
      companyName: "",
      contactName: "",
      email: "",
      phone: "",
      website: "",
      industry: "",
      source: "website",
      priority: "medium",
      estimatedValue: 0,
      assignedEmployeeId: "",
      notes: "",
      allowDuplicate: false,
      duplicateOverrideReason: "",
    },
  });

  async function onSubmit(values: LeadInput) {
    setServerError(null);
    const res = await createLeadAction({ ...values, allowDuplicate });
    if (!res.success) {
      setServerError(res.error ?? "Failed to create lead.");
      return;
    }
    toast.success("Lead created");
    router.push(res.data?.id ? `/app/crm/leads/${res.data.id}` : "/app/crm/leads");
    router.refresh();
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <Button variant="outline" size="sm" asChild>
        <Link href="/app/crm/leads">
          <ArrowLeft className="h-4 w-4" />
          Back to Leads
        </Link>
      </Button>

      <Card>
        <CardHeader>
          <CardTitle>Create New Lead</CardTitle>
          <CardDescription>
            Lead score is calculated automatically from source, value, priority, and contact completeness.
          </CardDescription>
        </CardHeader>
        <form onSubmit={handleSubmit(onSubmit)} noValidate>
          <CardContent className="grid gap-4 sm:grid-cols-2">
            {serverError ? (
              <div role="alert" className="sm:col-span-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
                {serverError}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <Label htmlFor="contactName">Lead / contact name *</Label>
              <Input id="contactName" placeholder="Jordan Taylor" {...register("contactName")} />
              {errors.contactName ? <p className="text-xs text-destructive">{errors.contactName.message}</p> : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="companyName">Company name *</Label>
              <Input id="companyName" placeholder="Nexus Systems" {...register("companyName")} />
              {errors.companyName ? <p className="text-xs text-destructive">{errors.companyName.message}</p> : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="email">Email *</Label>
              <Input id="email" type="email" placeholder="jordan@nexus.io" {...register("email")} />
              {errors.email ? <p className="text-xs text-destructive">{errors.email.message}</p> : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="phone">Phone (optional)</Label>
              <Input id="phone" placeholder="+1-555-0142" {...register("phone")} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="website">Website (optional)</Label>
              <Input id="website" type="url" placeholder="https://nexus.io" {...register("website")} />
              {errors.website ? <p className="text-xs text-destructive">{errors.website.message}</p> : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="industry">Industry (optional)</Label>
              <Input id="industry" placeholder="Cloud Infrastructure" {...register("industry")} />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="source">Lead source *</Label>
              <Select id="source" {...register("source")}>
                {sources.map((s) => (
                  <option key={s.key} value={s.key}>{s.name}</option>
                ))}
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="priority">Priority *</Label>
              <Select id="priority" {...register("priority")}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="estimatedValue">Estimated deal value (USD)</Label>
              <Input
                id="estimatedValue"
                type="number"
                min={0}
                {...register("estimatedValue", { valueAsNumber: true })}
              />
            </div>

            {canAssign ? (
              <div className="space-y-1.5">
                <Label htmlFor="assignedEmployeeId">Assigned employee (optional)</Label>
                <Select id="assignedEmployeeId" {...register("assignedEmployeeId")}>
                  <option value="">Unassigned</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>{e.label}</option>
                  ))}
                </Select>
              </div>
            ) : null}

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="notes">Notes (optional)</Label>
              <Textarea id="notes" {...register("notes")} />
            </div>

            <div className="sm:col-span-2 space-y-2 rounded-lg border border-border p-3">
              <label className="flex items-center gap-2 text-xs font-medium cursor-pointer">
                <Checkbox
                  checked={allowDuplicate}
                  onCheckedChange={(c) => {
                    const checked = Boolean(c);
                    setAllowDuplicate(checked);
                    setValue("allowDuplicate", checked);
                  }}
                />
                <span>Allow intentional duplicate lead (requires explanation)</span>
              </label>
              {allowDuplicate ? (
                <Input
                  placeholder="Reason for creating duplicate lead..."
                  {...register("duplicateOverrideReason")}
                />
              ) : null}
            </div>
          </CardContent>
          <CardFooter className="flex justify-end gap-3 border-t border-border pt-6">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Create Lead
            </Button>
          </CardFooter>
        </form>
      </Card>
    </div>
  );
}
