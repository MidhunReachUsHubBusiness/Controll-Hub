"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  Bell,
  BookOpen,
  Bot,
  Briefcase,
  Building2,
  CalendarClock,
  CalendarOff,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clock,
  Contact,
  CreditCard,
  FolderKanban,
  GitBranch,
  Handshake,
  IdCard,
  Kanban,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  ListChecks,
  LogOut,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  Plus,
  Receipt,
  Rocket,
  Settings,
  Shield,
  ShieldAlert,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  Workflow,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { signOutAction, switchActiveTenantAction } from "@/actions/tenant";
import type { TenantMembershipSummary } from "@/lib/auth/context";
import { PERMISSIONS } from "@/lib/auth/constants";
import { hasPermission } from "@/lib/auth/rbac";
import { cn, getInitials } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface NavItem {
  label: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  requiredPermission?: string | string[];
}

interface WorkspaceShellProps {
  mode: "tenant" | "platform";
  userEmail: string;
  userName: string | null;
  isPlatformAdmin: boolean;
  activeTenant?: { id: string; name: string; slug: string };
  availableTenants?: TenantMembershipSummary[];
  roleLabel: string;
  permissions?: string[];
  children: React.ReactNode;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const TENANT_NAV_GROUPS: NavGroup[] = [
  {
    title: "Overview",
    items: [{ label: "Dashboard", href: "/app/dashboard", icon: LayoutDashboard }],
  },
  {
    title: "People",
    items: [
      {
        label: "Employees",
        href: "/app/employees",
        icon: IdCard,
        requiredPermission: [
          PERMISSIONS.EMPLOYEES_VIEW,
          PERMISSIONS.EMPLOYEES_READ,
          PERMISSIONS.EMPLOYEES_MANAGE,
          PERMISSIONS.EMPLOYEES_VIEW_SELF,
          PERMISSIONS.EMPLOYEES_UPDATE_OWN_PROFILE,
        ],
      },
      {
        label: "Departments",
        href: "/app/departments",
        icon: FolderKanban,
        requiredPermission: [PERMISSIONS.DEPARTMENTS_READ, PERMISSIONS.DEPARTMENTS_MANAGE],
      },
      {
        label: "Attendance",
        href: "/app/attendance",
        icon: CalendarClock,
        requiredPermission: [
          PERMISSIONS.ATTENDANCE_READ,
          PERMISSIONS.ATTENDANCE_MANAGE,
          PERMISSIONS.ATTENDANCE_SELF,
        ],
      },
      {
        label: "Leave",
        href: "/app/leave",
        icon: CalendarOff,
        requiredPermission: [
          PERMISSIONS.LEAVE_READ,
          PERMISSIONS.LEAVE_APPROVE,
          PERMISSIONS.LEAVE_SELF,
        ],
      },
      {
        label: "Holidays",
        href: "/app/holidays",
        icon: CalendarClock,
      },
    ],
  },
  {
    title: "CRM",
    items: [
      {
        label: "CRM Overview",
        href: "/app/crm",
        icon: TrendingUp,
        requiredPermission: [PERMISSIONS.CRM_DASHBOARD_VIEW, PERMISSIONS.CRM_READ, PERMISSIONS.CRM_MANAGE],
      },
      {
        label: "Leads",
        href: "/app/crm/leads",
        icon: UserCheck,
        requiredPermission: [PERMISSIONS.CRM_LEADS_VIEW, PERMISSIONS.CRM_READ, PERMISSIONS.CRM_MANAGE],
      },
      {
        label: "Customers",
        href: "/app/crm/customers",
        icon: Building2,
        requiredPermission: [PERMISSIONS.CRM_CUSTOMERS_VIEW, PERMISSIONS.CRM_READ, PERMISSIONS.CRM_MANAGE],
      },
      {
        label: "Contacts",
        href: "/app/crm/contacts",
        icon: Contact,
        requiredPermission: [PERMISSIONS.CRM_CONTACTS_VIEW, PERMISSIONS.CRM_READ, PERMISSIONS.CRM_MANAGE],
      },
      {
        label: "Opportunities",
        href: "/app/crm/opportunities",
        icon: Handshake,
        requiredPermission: [PERMISSIONS.CRM_OPPORTUNITIES_VIEW, PERMISSIONS.CRM_READ, PERMISSIONS.CRM_MANAGE],
      },
      {
        label: "Pipeline",
        href: "/app/crm/pipeline",
        icon: Kanban,
        requiredPermission: [PERMISSIONS.CRM_OPPORTUNITIES_VIEW, PERMISSIONS.CRM_PIPELINE_MANAGE, PERMISSIONS.CRM_READ, PERMISSIONS.CRM_MANAGE],
      },
      {
        label: "Activities",
        href: "/app/crm/activities",
        icon: ListChecks,
        requiredPermission: [PERMISSIONS.CRM_ACTIVITIES_MANAGE, PERMISSIONS.CRM_READ, PERMISSIONS.CRM_MANAGE],
      },
      {
        label: "Reports",
        href: "/app/crm/reports",
        icon: BarChart3,
        requiredPermission: [PERMISSIONS.CRM_REPORTS_VIEW, PERMISSIONS.CRM_READ, PERMISSIONS.CRM_MANAGE],
      },
      {
        label: "CRM Settings",
        href: "/app/crm/settings",
        icon: Settings,
        requiredPermission: [PERMISSIONS.CRM_SETTINGS_MANAGE, PERMISSIONS.CRM_PIPELINE_MANAGE, PERMISSIONS.CRM_MANAGE],
      },
    ],
  },
  {
    title: "Work Management",
    items: [
      {
        label: "Projects",
        href: "/app/projects",
        icon: Briefcase,
        requiredPermission: [
          PERMISSIONS.PROJECTS_VIEW,
          PERMISSIONS.PROJECTS_READ,
          PERMISSIONS.PROJECTS_MANAGE,
        ],
      },
      {
        label: "Project Reports",
        href: "/app/projects/reports",
        icon: BarChart3,
        requiredPermission: [
          PERMISSIONS.PROJECTS_VIEW_REPORTS,
          PERMISSIONS.PROJECTS_MANAGE,
        ],
      },
      {
        label: "Tasks",
        href: "/app/tasks",
        icon: CheckSquare,
        requiredPermission: [
          PERMISSIONS.TASKS_READ,
          PERMISSIONS.TASKS_MANAGE,
          PERMISSIONS.TASKS_VIEW_SELF,
        ],
      },
      {
        label: "Timesheets",
        href: "/app/timesheets",
        icon: Clock,
        requiredPermission: [
          PERMISSIONS.TIMESHEETS_READ,
          PERMISSIONS.TIMESHEETS_MANAGE,
          PERMISSIONS.TIMESHEETS_SELF,
        ],
      },
    ],
  },
  {
    title: "Finance & Payroll",
    items: [
      {
        label: "Payroll",
        href: "/app/payroll",
        icon: Wallet,
        requiredPermission: [
          PERMISSIONS.PAYROLL_VIEW,
          PERMISSIONS.PAYROLL_MANAGE,
          PERMISSIONS.PAYROLL_VIEW_SELF,
        ],
      },
      {
        label: "Finance Overview",
        href: "/app/finance",
        icon: TrendingUp,
        requiredPermission: [
          PERMISSIONS.FINANCE_VIEW,
          PERMISSIONS.FINANCE_REPORTS_VIEW,
        ],
      },
      {
        label: "Invoices",
        href: "/app/finance/invoices",
        icon: Receipt,
        requiredPermission: [
          PERMISSIONS.FINANCE_VIEW,
          PERMISSIONS.FINANCE_INVOICES_MANAGE,
        ],
      },
      {
        label: "Expenses",
        href: "/app/finance/expenses",
        icon: CreditCard,
        requiredPermission: [
          PERMISSIONS.FINANCE_VIEW,
          PERMISSIONS.FINANCE_EXPENSES_MANAGE,
        ],
      },
      {
        label: "Chart of Accounts",
        href: "/app/finance/accounts",
        icon: Layers,
        requiredPermission: [PERMISSIONS.FINANCE_VIEW],
      },
    ],
  },
  {
    title: "Engineering & Ops",
    items: [
      {
        label: "Development",
        href: "/app/dev",
        icon: GitBranch,
        requiredPermission: [PERMISSIONS.DEV_VIEW, PERMISSIONS.DEV_MANAGE],
      },
      {
        label: "DevOps",
        href: "/app/devops",
        icon: Rocket,
        requiredPermission: [PERMISSIONS.DEVOPS_VIEW, PERMISSIONS.DEVOPS_MANAGE],
      },
      {
        label: "Support",
        href: "/app/support",
        icon: LifeBuoy,
        requiredPermission: [PERMISSIONS.SUPPORT_VIEW, PERMISSIONS.SUPPORT_MANAGE],
      },
      {
        label: "Assets",
        href: "/app/assets",
        icon: Package,
        requiredPermission: [PERMISSIONS.ASSETS_VIEW, PERMISSIONS.ASSETS_MANAGE],
      },
      {
        label: "Knowledge Base",
        href: "/app/knowledge",
        icon: BookOpen,
        requiredPermission: [
          PERMISSIONS.KNOWLEDGE_VIEW,
          PERMISSIONS.KNOWLEDGE_MANAGE,
        ],
      },
    ],
  },
  {
    title: "Platform & AI",
    items: [
      {
        label: "Analytics",
        href: "/app/analytics",
        icon: BarChart3,
        requiredPermission: [PERMISSIONS.ANALYTICS_VIEW, PERMISSIONS.TENANT_READ],
      },
      {
        label: "AI Assistant",
        href: "/app/assistant",
        icon: Bot,
        requiredPermission: [PERMISSIONS.AI_USE, PERMISSIONS.TENANT_READ],
      },
      {
        label: "Workflows",
        href: "/app/workflows",
        icon: Workflow,
        requiredPermission: [
          PERMISSIONS.WORKFLOWS_VIEW,
          PERMISSIONS.WORKFLOWS_MANAGE,
        ],
      },
      {
        label: "Integrations",
        href: "/app/integrations",
        icon: Plug,
        requiredPermission: [
          PERMISSIONS.INTEGRATIONS_VIEW,
          PERMISSIONS.INTEGRATIONS_MANAGE,
        ],
      },
      {
        label: "Notifications",
        href: "/app/notifications",
        icon: Bell,
        requiredPermission: [
          PERMISSIONS.NOTIFICATIONS_VIEW,
          PERMISSIONS.TENANT_READ,
        ],
      },
      {
        label: "Billing & Plan",
        href: "/app/billing",
        icon: CreditCard,
        requiredPermission: [
          PERMISSIONS.BILLING_VIEW,
          PERMISSIONS.BILLING_MANAGE,
          PERMISSIONS.SETTINGS_MANAGE,
        ],
      },
    ],
  },
  {
    title: "Administration",
    items: [
      {
        label: "Users & Access",
        href: "/app/users",
        icon: Users,
        requiredPermission: [PERMISSIONS.USERS_READ, PERMISSIONS.USERS_MANAGE],
      },
      {
        label: "Roles & Permissions",
        href: "/app/roles",
        icon: Shield,
        requiredPermission: [PERMISSIONS.ROLES_READ, PERMISSIONS.ROLES_MANAGE],
      },
      {
        label: "Audit Logs",
        href: "/app/audit-logs",
        icon: Activity,
        requiredPermission: PERMISSIONS.AUDIT_READ,
      },
      {
        label: "Company Profile",
        href: "/app/company/profile",
        icon: Building2,
        requiredPermission: PERMISSIONS.TENANT_READ,
      },
      {
        label: "Settings",
        href: "/app/company/settings",
        icon: Settings,
        requiredPermission: PERMISSIONS.SETTINGS_MANAGE,
      },
    ],
  },
];

const PLATFORM_NAV_GROUPS: NavGroup[] = [
  {
    title: "Platform",
    items: [
      { label: "Platform Overview", href: "/platform/dashboard", icon: LayoutDashboard },
      { label: "Companies", href: "/platform/companies", icon: Building2 },
      { label: "SaaS Plans", href: "/platform/plans", icon: Layers },
      { label: "Subscriptions", href: "/platform/subscriptions", icon: CreditCard },
      { label: "Platform Users", href: "/platform/users", icon: Users },
      { label: "Platform Audit", href: "/platform/audit-logs", icon: Activity },
    ],
  },
];

export function WorkspaceShell({
  mode,
  userEmail,
  userName,
  isPlatformAdmin,
  activeTenant,
  availableTenants = [],
  roleLabel,
  permissions = [],
  children,
}: WorkspaceShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const navGroups = (
    mode === "platform"
      ? PLATFORM_NAV_GROUPS
      : TENANT_NAV_GROUPS.map((group) => ({
          ...group,
          items: group.items.filter(
            (item) => !item.requiredPermission || hasPermission(permissions, item.requiredPermission)
          ),
        }))
  ).filter((g) => g.items.length > 0);

  const breadcrumbs = pathname
    .split("/")
    .filter(Boolean)
    .map((segment, index, arr) => ({
      label: segment.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      href: "/" + arr.slice(0, index + 1).join("/"),
      isLast: index === arr.length - 1,
    }));

  async function handleSwitchTenant(tenantId: string) {
    if (tenantId === activeTenant?.id) return;
    const res = await switchActiveTenantAction(tenantId);
    if (!res.success) {
      toast.error(res.error ?? "Could not switch workspace");
      return;
    }
    toast.success("Switched workspace");
    router.refresh();
  }

  const sidebarContent = (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex h-16 items-center justify-between border-b border-border px-4">
        <Link
          href={mode === "platform" ? "/platform/dashboard" : "/app/dashboard"}
          className="flex items-center gap-2.5 font-semibold text-foreground overflow-hidden"
        >
          <div
            className={cn(
              "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white",
              mode === "platform" ? "bg-slate-900" : "bg-primary"
            )}
          >
            <Layers className="h-4 w-4" />
          </div>
          {!collapsed ? (
            <span className="truncate text-sm font-semibold tracking-tight">
              {mode === "platform" ? "Platform Admin" : "ControlHub"}
            </span>
          ) : null}
        </Link>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="hidden lg:inline-flex rounded-md p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
        </button>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden rounded-md p-1.5 text-muted-foreground hover:bg-muted"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-3" aria-label="Main navigation">
        {navGroups.map((group) => (
          <div key={group.title} className="space-y-1">
            {!collapsed ? (
              <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                {group.title}
              </div>
            ) : null}
            {group.items.map((item) => {
              const Icon = item.icon;
              const isExactOnly =
                item.href === "/app/dashboard" ||
                item.href === "/platform/dashboard" ||
                item.href === "/app/crm";
              const isActive =
                pathname === item.href || (!isExactOnly && pathname.startsWith(item.href));

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-primary/10 text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground",
                    collapsed && "justify-center px-2"
                  )}
                  title={collapsed ? item.label : undefined}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {!collapsed ? <span className="truncate">{item.label}</span> : null}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {isPlatformAdmin ? (
        <div className="border-t border-border p-3">
          <Link
            href={mode === "platform" ? "/app/dashboard" : "/platform/dashboard"}
            onClick={() => setMobileOpen(false)}
            className={cn(
              "flex items-center gap-2.5 rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs font-medium text-foreground hover:bg-muted",
              collapsed && "justify-center px-2"
            )}
          >
            <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
            {!collapsed ? (
              <span>{mode === "platform" ? "Return to Tenant App" : "Platform Console"}</span>
            ) : null}
          </Link>
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="flex h-dvh min-w-0 overflow-hidden bg-background">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          "hidden h-dvh shrink-0 flex-col overflow-hidden border-r border-border bg-card transition-all duration-200 lg:flex",
          collapsed ? "w-16" : "w-64"
        )}
      >
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-950/40"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 flex h-full w-64 flex-col overflow-hidden border-r border-border bg-card">
            {sidebarContent}
          </aside>
        </div>
      ) : null}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top bar */}
        <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between gap-4 border-b border-border bg-card/95 px-4 backdrop-blur-xs sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </Button>

            {mode === "tenant" && activeTenant ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" className="max-w-[210px] justify-between gap-2">
                    <span className="flex items-center gap-2 truncate">
                      <Building2 className="h-3.5 w-3.5 shrink-0 text-primary" />
                      <span className="truncate font-medium">{activeTenant.name}</span>
                    </span>
                    <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-60">
                  <DropdownMenuLabel>Switch Company</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {availableTenants.map((tenant) => (
                    <DropdownMenuItem
                      key={tenant.tenantId}
                      onClick={() => handleSwitchTenant(tenant.tenantId)}
                      className="justify-between"
                    >
                      <span className="truncate">{tenant.tenantName}</span>
                      {tenant.tenantId === activeTenant.id ? (
                        <Check className="h-4 w-4 text-primary" />
                      ) : null}
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link href="/onboarding/company">
                      <Plus className="h-4 w-4" />
                      Create new company
                    </Link>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Badge variant="secondary" className="gap-1.5">
                <ShieldAlert className="h-3.5 w-3.5 text-amber-600" />
                Platform Super Admin
              </Badge>
            )}

            <nav aria-label="Breadcrumb" className="hidden md:flex items-center gap-1 text-xs text-muted-foreground">
              {breadcrumbs.map((crumb) => (
                <span key={crumb.href} className="flex items-center gap-1">
                  <ChevronRight className="h-3 w-3" />
                  {crumb.isLast ? (
                    <span className="font-medium text-foreground">{crumb.label}</span>
                  ) : (
                    <Link href={crumb.href} className="hover:text-foreground">
                      {crumb.label}
                    </Link>
                  )}
                </span>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="Notifications">
                  <Bell className="h-4 w-4 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-72">
                <DropdownMenuLabel className="flex items-center justify-between">
                  <span>Notifications</span>
                  <Link
                    href="/app/notifications"
                    className="text-xs font-normal text-primary hover:underline"
                  >
                    Open center
                  </Link>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                <div className="px-3 py-5 text-center text-xs text-muted-foreground">
                  View unread alerts and workspace announcements in the{" "}
                  <Link href="/app/notifications" className="text-primary hover:underline">
                    Notifications Center
                  </Link>
                  .
                </div>
              </DropdownMenuContent>
            </DropdownMenu>

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" className="gap-2.5 px-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                    {getInitials(userName || userEmail)}
                  </div>
                  <div className="hidden sm:flex flex-col items-start text-left">
                    <span className="text-xs font-medium leading-none text-foreground">
                      {userName || userEmail}
                    </span>
                    <span className="mt-0.5 text-[11px] leading-none text-muted-foreground">
                      {roleLabel}
                    </span>
                  </div>
                  <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuLabel className="font-normal">
                  <div className="flex flex-col space-y-1">
                    <p className="text-sm font-medium leading-none">{userName || "Account"}</p>
                    <p className="text-xs leading-none text-muted-foreground truncate">
                      {userEmail}
                    </p>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />
                {mode === "tenant" ? (
                  <DropdownMenuItem asChild>
                    <Link href="/app/company/profile">
                      <Building2 className="h-4 w-4" />
                      Company Profile
                    </Link>
                  </DropdownMenuItem>
                ) : null}
                {isPlatformAdmin ? (
                  <DropdownMenuItem asChild>
                    <Link href={mode === "platform" ? "/app/dashboard" : "/platform/dashboard"}>
                      <ShieldAlert className="h-4 w-4" />
                      {mode === "platform" ? "Tenant Workspace" : "Platform Console"}
                    </Link>
                  </DropdownMenuItem>
                ) : null}
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={() => signOutAction()}
                  className="text-destructive focus:text-destructive"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-6 lg:p-8">{children}</main>
      </div>
    </div>
  );
}
