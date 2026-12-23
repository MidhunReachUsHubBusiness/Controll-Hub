export interface LeadScoreInput {
  hasWebsite: boolean;
  hasPhone: boolean;
  source: string;
  estimatedValue: number;
  priority: "low" | "medium" | "high" | "urgent";
}

export function calculateLeadScore(input: LeadScoreInput): number {
  let score = 15; // Base score for valid lead capture
  if (input.hasWebsite) score += 10;
  if (input.hasPhone) score += 10;

  if (input.source === "referral" || input.source === "partner") score += 20;
  else if (input.source === "website") score += 15;
  else if (input.source === "event") score += 10;

  if (input.estimatedValue >= 50000) score += 25;
  else if (input.estimatedValue >= 10000) score += 15;
  else if (input.estimatedValue > 0) score += 5;

  if (input.priority === "urgent") score += 20;
  else if (input.priority === "high") score += 15;
  else if (input.priority === "medium") score += 5;

  return Math.min(100, Math.max(0, score));
}

export function calculateWeightedRevenue(amount: number, probability: number): number {
  const safeAmount = Number.isFinite(amount) && amount > 0 ? amount : 0;
  const safeProb = Math.min(100, Math.max(0, Number.isFinite(probability) ? probability : 0));
  return Math.round(safeAmount * (safeProb / 100) * 100) / 100;
}

export function calculateConversionRate(converted: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((converted / total) * 1000) / 10;
}
