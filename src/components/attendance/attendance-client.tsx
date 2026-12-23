"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { CalendarClock, Loader2, LogIn, LogOut } from "lucide-react";
import { checkInAction, checkOutAction } from "@/actions/attendance";
import { formatInTimeZone, formatMinutes } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/shared/empty-state";

export interface AttendanceListItem {
  id: string;
  employeeName: string;
  workDate: string;
  checkInAt: string;
  checkOutAt: string | null;
  workedMinutes: number;
  status: string;
}

export function AttendanceClient({
  records,
  todayRecord,
  timeZone,
  hasEmployeeProfile,
}: {
  records: AttendanceListItem[];
  todayRecord: { id: string; checkInAt: string; checkOutAt: string | null } | null;
  timeZone: string;
  hasEmployeeProfile: boolean;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleCheckIn(mode: "present" | "remote") {
    setLoading(true);
    const res = await checkInAction(mode);
    setLoading(false);
    if (!res.success) {
      toast.error(res.error ?? "Check-in failed");
      return;
    }
    toast.success("Checked in successfully");
    router.refresh();
  }

  async function handleCheckOut() {
    setLoading(true);
    const res = await checkOutAction();
    setLoading(false);
    if (!res.success) {
      toast.error(res.error ?? "Check-out failed");
      return;
    }
    toast.success("Checked out successfully");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Attendance</h1>
        <p className="text-sm text-muted-foreground">
          Daily check-in/check-out stored in UTC and displayed in company timezone (
          <span className="font-mono text-foreground">{timeZone}</span>).
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Today&apos;s Attendance</CardTitle>
          <CardDescription>
            Duplicate check-ins and invalid check-outs are blocked on the server and database.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-4">
          {!hasEmployeeProfile ? (
            <p className="text-sm text-muted-foreground">
              Your user account is not linked to an Employee record yet. Ask HR to link your
              account in People → Employees.
            </p>
          ) : !todayRecord ? (
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={() => handleCheckIn("present")} disabled={loading}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" />}
                Check In (Office)
              </Button>
              <Button variant="outline" onClick={() => handleCheckIn("remote")} disabled={loading}>
                Check In (Remote)
              </Button>
            </div>
          ) : !todayRecord.checkOutAt ? (
            <div className="flex flex-wrap items-center justify-between w-full gap-4">
              <div className="text-sm">
                Checked in at{" "}
                <span className="font-semibold">
                  {formatInTimeZone(todayRecord.checkInAt, timeZone)}
                </span>
              </div>
              <Button variant="destructive" onClick={handleCheckOut} disabled={loading}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
                Check Out
              </Button>
            </div>
          ) : (
            <div className="text-sm text-muted-foreground">
              Completed today: {formatInTimeZone(todayRecord.checkInAt, timeZone)} →{" "}
              {formatInTimeZone(todayRecord.checkOutAt, timeZone)}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Attendance History ({records.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {records.length === 0 ? (
            <EmptyState
              icon={CalendarClock}
              title="No attendance records yet"
              description="Daily check-ins and working hours will appear here."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-border text-xs font-medium text-muted-foreground">
                    <th className="pb-3 pr-4">Employee</th>
                    <th className="pb-3 pr-4">Date</th>
                    <th className="pb-3 pr-4">Check In</th>
                    <th className="pb-3 pr-4">Check Out</th>
                    <th className="pb-3 pr-4">Worked</th>
                    <th className="pb-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {records.map((r) => (
                    <tr key={r.id}>
                      <td className="py-3 pr-4 font-medium">{r.employeeName}</td>
                      <td className="py-3 pr-4 text-xs text-muted-foreground">{r.workDate}</td>
                      <td className="py-3 pr-4 text-xs">{formatInTimeZone(r.checkInAt, timeZone)}</td>
                      <td className="py-3 pr-4 text-xs">
                        {r.checkOutAt ? formatInTimeZone(r.checkOutAt, timeZone) : "Active"}
                      </td>
                      <td className="py-3 pr-4 text-xs font-mono">{formatMinutes(r.workedMinutes)}</td>
                      <td className="py-3">
                        <Badge variant={r.status === "present" || r.status === "remote" ? "success" : "secondary"}>
                          {r.status}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
