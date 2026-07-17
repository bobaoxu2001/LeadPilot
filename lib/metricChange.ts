export type ChangeDirection = "up" | "down" | "flat";
export type ChangeImpact = "positive" | "negative" | "neutral";

const DIRECTION_LABELS: Record<ChangeDirection, string> = {
  up: "数值上涨",
  down: "数值下降",
  flat: "无明显变化",
};

const IMPACT_PRESENTATION: Record<
  ChangeImpact,
  { colorClass: string; impactLabel: string }
> = {
  positive: { colorClass: "text-emerald-600", impactLabel: "业务改善" },
  negative: { colorClass: "text-red-500", impactLabel: "业务恶化" },
  neutral: { colorClass: "text-gray-400", impactLabel: "影响中性" },
};

export function getChangePresentation(
  direction: ChangeDirection,
  impact: ChangeImpact,
) {
  return {
    icon: direction,
    directionLabel: DIRECTION_LABELS[direction],
    ...IMPACT_PRESENTATION[impact],
  } as const;
}

export function calculateCostPerEffectiveLead(
  adSpend: number,
  validLeadCount: number,
): number | null {
  if (!Number.isFinite(adSpend) || adSpend < 0 || !Number.isFinite(validLeadCount) || validLeadCount <= 0) {
    return null;
  }

  return adSpend / validLeadCount;
}
