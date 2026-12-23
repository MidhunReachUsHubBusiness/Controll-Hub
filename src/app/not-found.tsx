import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 text-center">
      <p className="text-sm font-semibold text-primary">404</p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-foreground">Page not found</h1>
      <p className="mt-2 max-w-sm text-sm text-muted-foreground">
        The workspace route you requested does not exist or you do not have access to it.
      </p>
      <Button className="mt-6" asChild>
        <Link href="/app/dashboard">Return to Dashboard</Link>
      </Button>
    </div>
  );
}
