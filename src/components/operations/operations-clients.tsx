"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { BookOpen, GitBranch, Laptop, LifeBuoy, Loader2, Plus, Rocket } from "lucide-react";
import {
  createAssetAction,
  createKnowledgeArticleAction,
  createRepositoryAction,
  createSprintAction,
  createTicketAction,
  recordDeploymentAction,
  updateTicketStatusAction,
} from "@/actions/operations";
import { formatDate } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export function DevClient({
  repos,
  sprints,
  projects,
  canManage,
}: {
  repos: { id: string; name: string; provider: string; repo_url: string | null; default_branch: string }[];
  sprints: { id: string; name: string; projectName: string; start_date: string; end_date: string; status: string }[];
  projects: { id: string; name: string }[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [repoName, setRepoName] = useState("");
  const [provider, setProvider] = useState<"github" | "gitlab" | "bitbucket" | "manual">("github");
  const [repoUrl, setRepoUrl] = useState("");
  const [sprintName, setSprintName] = useState("");
  const [sprintProj, setSprintProj] = useState(projects[0]?.id ?? "");
  const [saving, setSaving] = useState(false);

  async function addRepo(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await createRepositoryAction({ name: repoName, provider, repoUrl });
    setSaving(false);
    if (!res.success) return toast.error(res.error ?? "Failed");
    toast.success("Repository added");
    setRepoName("");
    setRepoUrl("");
    router.refresh();
  }

  async function addSprint(e: React.FormEvent) {
    e.preventDefault();
    const today = new Date().toISOString().slice(0, 10);
    const res = await createSprintAction({ projectId: sprintProj, name: sprintName, startDate: today, endDate: today });
    if (!res.success) return toast.error(res.error ?? "Failed");
    toast.success("Sprint created");
    setSprintName("");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Software Development</h1>
        <p className="text-sm text-muted-foreground">Repositories, GitHub/GitLab mappings, and agile sprints.</p>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2 text-base"><GitBranch className="h-4 w-4 text-primary" />Repositories ({repos.length})</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {canManage ? (
              <form onSubmit={addRepo} className="grid gap-2 sm:grid-cols-3">
                <Input required placeholder="org/repo-name" value={repoName} onChange={(e) => setRepoName(e.target.value)} />
                <Select value={provider} onChange={(e) => setProvider(e.target.value as typeof provider)}>
                  <option value="github">GitHub</option>
                  <option value="gitlab">GitLab</option>
                  <option value="bitbucket">Bitbucket</option>
                  <option value="manual">Manual</option>
                </Select>
                <Button type="submit" disabled={saving}><Plus className="h-4 w-4" />Add Repo</Button>
              </form>
            ) : null}
            <div className="divide-y divide-border text-sm">
              {repos.map((r) => (
                <div key={r.id} className="flex items-center justify-between py-2.5">
                  <span className="font-medium">{r.name}</span>
                  <Badge variant="outline" className="capitalize">{r.provider}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Sprints ({sprints.length})</CardTitle></CardHeader>
          <CardContent className="space-y-4">
            {canManage && projects.length > 0 ? (
              <form onSubmit={addSprint} className="flex gap-2">
                <Select value={sprintProj} onChange={(e) => setSprintProj(e.target.value)} className="w-40">
                  {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
                <Input required placeholder="Sprint 14" value={sprintName} onChange={(e) => setSprintName(e.target.value)} />
                <Button type="submit"><Plus className="h-4 w-4" /></Button>
              </form>
            ) : null}
            <div className="divide-y divide-border text-sm">
              {sprints.map((s) => (
                <div key={s.id} className="flex items-center justify-between py-2.5">
                  <div><div className="font-medium">{s.name}</div><div className="text-xs text-muted-foreground">{s.projectName}</div></div>
                  <Badge variant="secondary">{s.status}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function DevOpsClient({
  deployments,
  repos,
  canManage,
}: {
  deployments: { id: string; repoName: string; environment: string; version_tag: string; status: string; deployed_at: string }[];
  repos: { id: string; name: string }[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [repoId, setRepoId] = useState(repos[0]?.id ?? "");
  const [env, setEnv] = useState<"development" | "staging" | "production">("production");
  const [tag, setTag] = useState("v1.0.0");

  async function addDeploy(e: React.FormEvent) {
    e.preventDefault();
    const res = await recordDeploymentAction({ repositoryId: repoId, environment: env, versionTag: tag, status: "succeeded" });
    if (!res.success) return toast.error(res.error ?? "Failed");
    toast.success("Deployment recorded");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">DevOps &amp; Deployments</h1>
        <p className="text-sm text-muted-foreground">Release tracking, environment history, and build status.</p>
      </div>
      {canManage && repos.length > 0 ? (
        <Card>
          <CardContent className="pt-6">
            <form onSubmit={addDeploy} className="flex flex-wrap gap-3 items-end">
              <div className="space-y-1"><Label>Repository</Label><Select value={repoId} onChange={(e) => setRepoId(e.target.value)}>{repos.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</Select></div>
              <div className="space-y-1"><Label>Environment</Label><Select value={env} onChange={(e) => setEnv(e.target.value as typeof env)}><option value="development">Development</option><option value="staging">Staging</option><option value="production">Production</option></Select></div>
              <div className="space-y-1"><Label>Release Tag</Label><Input required value={tag} onChange={(e) => setTag(e.target.value)} /></div>
              <Button type="submit"><Rocket className="h-4 w-4" />Record Release</Button>
            </form>
          </CardContent>
        </Card>
      ) : null}
      <Card>
        <CardHeader><CardTitle>Deployment History ({deployments.length})</CardTitle></CardHeader>
        <CardContent className="divide-y divide-border text-sm">
          {deployments.map((d) => (
            <div key={d.id} className="flex items-center justify-between py-2.5">
              <div><span className="font-medium">{d.repoName}</span> · <span className="font-mono text-xs">{d.version_tag}</span></div>
              <div className="flex items-center gap-2">
                <Badge variant="outline">{d.environment}</Badge>
                <Badge variant={d.status === "succeeded" ? "success" : "destructive"}>{d.status}</Badge>
                <span className="text-xs text-muted-foreground">{formatDate(d.deployed_at, true)}</span>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export function SupportClient({
  tickets,
  customers,
  canManage,
}: {
  tickets: { id: string; ticket_number: string; subject: string; customerName: string | null; priority: string; status: string }[];
  customers: { id: string; name: string }[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [num, setNum] = useState(`TKT-${(tickets.length + 1).toString().padStart(4, "0")}`);
  const [subject, setSubject] = useState("");
  const [custId, setCustId] = useState("");
  const [priority, setPriority] = useState<"low" | "medium" | "high" | "urgent">("medium");

  async function addTicket(e: React.FormEvent) {
    e.preventDefault();
    const res = await createTicketAction({ ticketNumber: num, subject, customerId: custId, priority });
    if (!res.success) return toast.error(res.error ?? "Failed");
    toast.success("Ticket created");
    setSubject("");
    router.refresh();
  }

  async function changeStatus(id: string, status: "open" | "in_progress" | "waiting_customer" | "resolved" | "closed") {
    const res = await updateTicketStatusAction(id, status);
    if (!res.success) return toast.error(res.error ?? "Failed");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Customer Support</h1>
        <p className="text-sm text-muted-foreground">Support tickets, priorities, and SLA status.</p>
      </div>
      {canManage ? (
        <Card>
          <CardContent className="pt-6">
            <form onSubmit={addTicket} className="grid gap-3 sm:grid-cols-5 items-end">
              <div className="space-y-1"><Label>Ticket #</Label><Input required value={num} onChange={(e) => setNum(e.target.value)} /></div>
              <div className="space-y-1 sm:col-span-2"><Label>Subject *</Label><Input required value={subject} onChange={(e) => setSubject(e.target.value)} /></div>
              <div className="space-y-1"><Label>Customer</Label><Select value={custId} onChange={(e) => setCustId(e.target.value)}><option value="">Internal</option>{customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></div>
              <div className="space-y-1"><Label>Priority</Label><Select value={priority} onChange={(e) => setPriority(e.target.value as typeof priority)}><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option><option value="urgent">Urgent</option></Select></div>
              <Button type="submit" className="sm:col-span-5 w-fit"><LifeBuoy className="h-4 w-4" />Create Ticket</Button>
            </form>
          </CardContent>
        </Card>
      ) : null}
      <Card>
        <CardHeader><CardTitle>Tickets ({tickets.length})</CardTitle></CardHeader>
        <CardContent className="divide-y divide-border text-sm">
          {tickets.map((t) => (
            <div key={t.id} className="flex flex-wrap items-center justify-between py-3 gap-2">
              <div><span className="font-mono text-xs text-muted-foreground mr-2">{t.ticket_number}</span><span className="font-medium">{t.subject}</span>{t.customerName ? <span className="text-xs text-muted-foreground"> · {t.customerName}</span> : null}</div>
              <div className="flex items-center gap-2">
                <Badge variant={t.priority === "urgent" ? "destructive" : "outline"}>{t.priority}</Badge>
                {canManage ? (
                  <Select value={t.status} onChange={(e) => changeStatus(t.id, e.target.value as "open" | "in_progress" | "waiting_customer" | "resolved" | "closed")} className="h-8 w-36 text-xs">
                    <option value="open">Open</option><option value="in_progress">In Progress</option><option value="waiting_customer">Waiting</option><option value="resolved">Resolved</option><option value="closed">Closed</option>
                  </Select>
                ) : <Badge variant="secondary">{t.status}</Badge>}
              </div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export function AssetsClient({
  assets,
  employees,
  canManage,
}: {
  assets: { id: string; asset_tag: string; name: string; category: string; status: string; employeeName: string | null }[];
  employees: { id: string; label: string }[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [tag, setTag] = useState(`AST-${(assets.length + 1).toString().padStart(4, "0")}`);
  const [name, setName] = useState("");
  const [cat, setCat] = useState<"laptop" | "monitor" | "license" | "server" | "mobile" | "other">("laptop");
  const [empId, setEmpId] = useState("");

  async function addAsset(e: React.FormEvent) {
    e.preventDefault();
    const res = await createAssetAction({ assetTag: tag, name, category: cat, assignedEmployeeId: empId });
    if (!res.success) return toast.error(res.error ?? "Failed");
    toast.success("Asset registered");
    setName("");
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Asset Management</h1>
        <p className="text-sm text-muted-foreground">Hardware, equipment, and software license tracking.</p>
      </div>
      {canManage ? (
        <Card>
          <CardContent className="pt-6">
            <form onSubmit={addAsset} className="grid gap-3 sm:grid-cols-4 items-end">
              <div className="space-y-1"><Label>Asset Tag</Label><Input required value={tag} onChange={(e) => setTag(e.target.value)} /></div>
              <div className="space-y-1"><Label>Asset Name *</Label><Input required placeholder="MacBook Pro 16" value={name} onChange={(e) => setName(e.target.value)} /></div>
              <div className="space-y-1"><Label>Category</Label><Select value={cat} onChange={(e) => setCat(e.target.value as typeof cat)}><option value="laptop">Laptop</option><option value="monitor">Monitor</option><option value="license">Software License</option><option value="server">Server</option><option value="mobile">Mobile</option><option value="other">Other</option></Select></div>
              <div className="space-y-1"><Label>Assign Employee</Label><Select value={empId} onChange={(e) => setEmpId(e.target.value)}><option value="">Unassigned</option>{employees.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}</Select></div>
              <Button type="submit" className="sm:col-span-4 w-fit"><Laptop className="h-4 w-4" />Register Asset</Button>
            </form>
          </CardContent>
        </Card>
      ) : null}
      <Card>
        <CardHeader><CardTitle>Assets ({assets.length})</CardTitle></CardHeader>
        <CardContent className="divide-y divide-border text-sm">
          {assets.map((a) => (
            <div key={a.id} className="flex items-center justify-between py-2.5">
              <div><span className="font-mono text-xs text-muted-foreground mr-2">{a.asset_tag}</span><span className="font-medium">{a.name}</span><span className="text-xs text-muted-foreground"> · {a.employeeName || "In stock"}</span></div>
              <div className="flex gap-2"><Badge variant="outline">{a.category}</Badge><Badge variant={a.status === "assigned" ? "success" : "secondary"}>{a.status}</Badge></div>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

export function KnowledgeClient({
  articles,
  canManage,
}: {
  articles: { id: string; title: string; category: string; content: string; version: number; created_at: string }[];
  canManage: boolean;
}) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [cat, setCat] = useState<"sop" | "policy" | "engineering" | "hr" | "onboarding">("sop");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);

  async function addArticle(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await createKnowledgeArticleAction({ title, category: cat, content });
    setSaving(false);
    if (!res.success) return toast.error(res.error ?? "Failed");
    toast.success("Article published");
    setTitle("");
    setContent("");
    router.refresh();
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Knowledge Base &amp; SOPs</h1>
        <p className="text-sm text-muted-foreground">Internal engineering docs, HR policies, and standard operating procedures.</p>
      </div>
      {canManage ? (
        <Card>
          <CardContent className="pt-6">
            <form onSubmit={addArticle} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-3">
                <Input required placeholder="Article title *" value={title} onChange={(e) => setTitle(e.target.value)} className="sm:col-span-2" />
                <Select value={cat} onChange={(e) => setCat(e.target.value as typeof cat)}><option value="sop">SOP</option><option value="policy">Policy</option><option value="engineering">Engineering</option><option value="hr">HR</option><option value="onboarding">Onboarding</option></Select>
              </div>
              <Textarea required placeholder="Write policy or SOP content..." value={content} onChange={(e) => setContent(e.target.value)} />
              <Button type="submit" disabled={saving}>{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <BookOpen className="h-4 w-4" />}Publish Article</Button>
            </form>
          </CardContent>
        </Card>
      ) : null}
      <div className="space-y-4">
        {articles.map((a) => (
          <Card key={a.id}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">{a.title}</CardTitle>
                <Badge variant="outline" className="uppercase text-[10px]">{a.category} · v{a.version}</Badge>
              </div>
            </CardHeader>
            <CardContent><p className="text-sm text-muted-foreground whitespace-pre-wrap">{a.content}</p></CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
