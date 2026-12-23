"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Loader2, Plus } from "lucide-react";
import {
  createPipelineStageAction,
  togglePipelineStageArchiveAction,
} from "@/actions/crm";
import type { CrmPipelineStage } from "@/types/phase2";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function CrmSettingsClient({ stages }: { stages: CrmPipelineStage[] }) {
  const router = useRouter();
  const [name, setName] = useState("");
  const [key, setKey] = useState("");
  const [prob, setProb] = useState("40");
  const [saving, setSaving] = useState(false);

  async function handleAddStage(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    const res = await createPipelineStageAction({
      name,
      key: key || name.toLowerCase().replace(/[^a-z0-9]+/g, "_"),
      position: stages.length + 1,
      defaultProbability: Number(prob) || 25,
      isWon: false,
      isLost: false,
    });
    setSaving(false);
    if (!res.success) {
      toast.error(res.error ?? "Failed to create stage");
      return;
    }
    toast.success("Pipeline stage added");
    setName("");
    setKey("");
    router.refresh();
  }

  async function handleToggle(stage: CrmPipelineStage) {
    const res = await togglePipelineStageArchiveAction(stage.id, !stage.is_active);
    if (!res.success) {
      toast.error(res.error ?? "Failed to update stage");
      return;
    }
    toast.success(stage.is_active ? "Stage archived" : "Stage activated");
    router.refresh();
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">CRM Settings</h1>
        <p className="text-sm text-muted-foreground">
          Configure sales pipeline stages, default probabilities, and archival state.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Pipeline Stages</CardTitle>
          <CardDescription>Customize stages used across Opportunities and Kanban.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-5">
          <form onSubmit={handleAddStage} className="grid gap-3 sm:grid-cols-4 items-end">
            <div className="space-y-1">
              <Label>Stage name *</Label>
              <Input required placeholder="Technical Review" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Key</Label>
              <Input placeholder="technical_review" value={key} onChange={(e) => setKey(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label>Default Prob (%)</Label>
              <Input type="number" min={0} max={100} value={prob} onChange={(e) => setProb(e.target.value)} />
            </div>
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Add Stage
            </Button>
          </form>

          <div className="divide-y divide-border text-sm">
            {stages.map((s) => (
              <div key={s.id} className="flex items-center justify-between py-2.5">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-xs text-muted-foreground">#{s.position}</span>
                  <span className="font-medium">{s.name}</span>
                  <Badge variant="outline">{s.default_probability}%</Badge>
                  {!s.is_active ? <Badge variant="secondary">Archived</Badge> : null}
                </div>
                {!s.is_won && !s.is_lost ? (
                  <Button size="sm" variant="ghost" onClick={() => handleToggle(s)}>
                    {s.is_active ? "Archive" : "Activate"}
                  </Button>
                ) : (
                  <span className="text-xs text-muted-foreground">System outcome</span>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
