export interface Employee {
  id: string;
  tenant_id: string;
  membership_id: string | null;
  auth_user_id: string | null;
  employee_number: string;
  first_name: string;
  last_name: string;
  work_email: string;
  personal_email: string | null;
  phone: string | null;
  job_title: string | null;
  department_id: string | null;
  manager_employee_id: string | null;
  employment_type: "full_time" | "part_time" | "contract" | "intern";
  status: "active" | "on_leave" | "terminated" | "onboarding";
  joining_date: string;
  probation_end_date: string | null;
  termination_date: string | null;
  work_location: string | null;
  emergency_contact_name: string | null;
  emergency_contact_phone: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface CrmPipelineStage {
  id: string;
  tenant_id: string;
  key: string;
  name: string;
  position: number;
  default_probability: number;
  is_won: boolean;
  is_lost: boolean;
  is_active: boolean;
}

export interface CrmCustomer {
  id: string;
  tenant_id: string;
  name: string;
  legal_name: string | null;
  customer_type: "company" | "individual";
  industry: string | null;
  website: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  country: string | null;
  status: "active" | "inactive" | "churned";
  owner_membership_id: string | null;
  assigned_employee_id: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface CrmLead {
  id: string;
  tenant_id: string;
  company_name: string;
  contact_name: string;
  email: string;
  phone: string | null;
  website: string | null;
  industry: string | null;
  source: "website" | "referral" | "outbound" | "partner" | "event" | "other";
  status: "new" | "contacted" | "qualified" | "converted" | "lost";
  priority: "low" | "medium" | "high" | "urgent";
  lead_score: number;
  assigned_membership_id: string | null;
  assigned_employee_id: string | null;
  converted_customer_id: string | null;
  converted_at: string | null;
  converted_by: string | null;
  is_archived: boolean;
  duplicate_override_reason: string | null;
  estimated_value: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface CrmContact {
  id: string;
  tenant_id: string;
  customer_id: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string | null;
  job_title: string | null;
  is_primary: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface CrmOpportunity {
  id: string;
  tenant_id: string;
  title: string;
  customer_id: string;
  contact_id: string | null;
  lead_id: string | null;
  stage_id: string;
  owner_membership_id: string | null;
  assigned_employee_id: string | null;
  amount: number;
  currency: string;
  probability: number;
  weighted_revenue: number;
  expected_close_date: string | null;
  competitor_info: string | null;
  description: string | null;
  status: "open" | "won" | "lost";
  loss_reason: string | null;
  closed_at: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface CrmFollowup {
  id: string;
  tenant_id: string;
  entity_type: "lead" | "customer" | "contact" | "opportunity";
  entity_id: string;
  title: string;
  due_at: string;
  reminder_at: string | null;
  assigned_employee_id: string | null;
  status: "pending" | "completed" | "cancelled";
  outcome: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface Project {
  id: string;
  tenant_id: string;
  project_number: string;
  name: string;
  description: string | null;
  project_type: "internal" | "client";
  customer_id: string | null;
  owner_membership_id: string | null;
  manager_membership_id: string | null;
  manager_employee_id: string | null;
  status: "planning" | "active" | "on_hold" | "completed" | "cancelled";
  priority: "low" | "medium" | "high" | "urgent";
  start_date: string | null;
  end_date: string | null;
  budget: number | null;
  estimated_cost: number | null;
  progress: number;
  is_archived: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  tenant_id: string;
  project_id: string;
  parent_task_id: string | null;
  task_key: string | null;
  title: string;
  description: string | null;
  status: "todo" | "in_progress" | "in_review" | "done" | "blocked";
  priority: "low" | "medium" | "high" | "urgent";
  start_date: string | null;
  due_date: string | null;
  estimated_hours: number | null;
  created_by_membership_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface AttendanceRecord {
  id: string;
  tenant_id: string;
  employee_id: string;
  work_date: string;
  check_in_at: string;
  check_out_at: string | null;
  worked_minutes: number;
  status: "present" | "half_day" | "remote" | "absent";
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface LeaveRequest {
  id: string;
  tenant_id: string;
  employee_id: string;
  leave_type_id: string;
  start_date: string;
  end_date: string;
  total_days: number;
  reason: string | null;
  status: "pending" | "approved" | "rejected" | "cancelled";
  approver_membership_id: string | null;
  decided_at: string | null;
  decision_notes: string | null;
  created_at: string;
  updated_at: string;
}
