"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarDays, Loader2, Plus, Trash2 } from "lucide-react";
import { createHolidayAction, deleteHolidayAction } from "@/actions/attendance";
import { formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";

export interface HolidayItem {
  id: string;
  name: string;
  holiday_date: string;
  is_optional: boolean;
  description: string | null;
}

export function HolidaysClient({
  holidays,
  canManage,
}: {
  holidays: HolidayItem[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [date, setDate] = useState("");
  const [isOptional, setIsOptional] = useState(false);
  const [saving, setSaving] = useState(false);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await createHolidayAction({ name, holidayDate: date, isOptional });
    setSaving(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to add holiday");
      return;
    }
    toast.success("Holiday added");
    setName("");
    setDate("");
    setIsOptional(false);
    router.refresh();
  }

  async function handleDelete(id: string) {
    const res = await deleteHolidayAction(id);
    if (!res.success) {
      toast.error(res.error ?? "Failed to remove holiday");
      return;
    }
    router.refresh();
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Company Holidays</h1>
        <p className="text-sm text-muted-foreground">Official and optional company holiday calendar.</p>
      </div>

      {canManage ? (
        <Card>
          <CardHeader><CardTitle className="text-base">Add Holiday</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="flex flex-wrap items-end gap-3">
              <div className="space-y-1 flex-1 min-w-[200px]">
                <Label>Holiday name *</Label>
                <Input required placeholder="New Year's Day" value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Date *</Label>
                <Input required type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
              <label className="flex items-center gap-2 text-sm pb-2 cursor-pointer">
                <Checkbox checked={isOptional} onCheckedChange={(c) => setIsOptional(Boolean(c))} />
                <span>Optional</span>
              </label>
              <Button type="submit" disabled={saving}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                Add
              </Button>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader><CardTitle>Holiday Calendar ({holidays.length})</CardTitle></CardHeader>
        <CardContent>
          {holidays.length === 0 ? (
            <EmptyState icon={CalendarDays} title="No holidays configured" description="Add company holidays to display them to employees." />
          ) : (
            <div className="divide-y divide-border text-sm">
              {holidays.map((h) => (
                <div key={h.id} className="flex items-center justify-between py-3">
                  <div>
                    <div className="font-medium">{h.name}</div>
                    <div className="text-xs text-muted-foreground">{formatDate(h.holiday_date)}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={h.is_optional ? "outline" : "secondary"}>
                      {h.is_optional ? "Optional" : "Public Holiday"}
                    </Badge>
                    {canManage ? (
                      <Button variant="ghost" size="icon" onClick={() => handleDelete(h.id)}>
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
