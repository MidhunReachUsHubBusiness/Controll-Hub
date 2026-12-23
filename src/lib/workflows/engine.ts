export type ConditionOperator = "equals" | "not_equals" | "contains" | "gt";

export interface WorkflowCondition {
  field?: string | null;
  operator?: ConditionOperator | null;
  value?: string | null;
}

/**
 * Evaluates a declarative workflow condition against a JSON payload without eval/arbitrary code.
 */
export function evaluateWorkflowCondition(
  condition: WorkflowCondition,
  payload: Record<string, unknown>
): boolean {
  if (!condition.field || !condition.operator) {
    return true;
  }

  const raw = payload[condition.field];
  if (raw === undefined || raw === null) {
    return condition.operator === "not_equals";
  }

  const target = condition.value ?? "";
  const actualStr = String(raw);

  switch (condition.operator) {
    case "equals":
      return actualStr.toLowerCase() === target.toLowerCase();
    case "not_equals":
      return actualStr.toLowerCase() !== target.toLowerCase();
    case "contains":
      return actualStr.toLowerCase().includes(target.toLowerCase());
    case "gt": {
      const actualNum = Number(raw);
      const targetNum = Number(target);
      return Number.isFinite(actualNum) && Number.isFinite(targetNum) && actualNum > targetNum;
    }
    default:
      return false;
  }
}
