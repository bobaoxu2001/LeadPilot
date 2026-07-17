import { describe, expect, it } from "vitest";
import { AD_GROUPS, DASHBOARD_COST_INPUTS } from "../lib/data/mock";
import {
  calculateCostPerEffectiveLead,
  getChangePresentation,
  type ChangeDirection,
  type ChangeImpact,
} from "../lib/metricChange";

describe("指标变化展示", () => {
  const cases: Array<{
    name: string;
    direction: ChangeDirection;
    impact: ChangeImpact;
    expectedIcon: ChangeDirection;
    expectedColor: string;
  }> = [
    { name: "上涨且正向", direction: "up", impact: "positive", expectedIcon: "up", expectedColor: "text-emerald-600" },
    { name: "上涨但负向", direction: "up", impact: "negative", expectedIcon: "up", expectedColor: "text-red-500" },
    { name: "下降且正向", direction: "down", impact: "positive", expectedIcon: "down", expectedColor: "text-emerald-600" },
    { name: "下降且负向", direction: "down", impact: "negative", expectedIcon: "down", expectedColor: "text-red-500" },
    { name: "无明显变化", direction: "flat", impact: "neutral", expectedIcon: "flat", expectedColor: "text-gray-400" },
  ];

  it.each(cases)("$name", ({ direction, impact, expectedIcon, expectedColor }) => {
    const presentation = getChangePresentation(direction, impact);

    expect(presentation.icon).toBe(expectedIcon);
    expect(presentation.colorClass).toBe(expectedColor);
  });
});

describe("单条有效线索成本口径", () => {
  it("每个广告组都由广告消耗除以有效线索数计算", () => {
    const expectedCosts = [61.3, 47.5, 49.0, 55.8];

    AD_GROUPS.forEach((group, index) => {
      const cost = calculateCostPerEffectiveLead(group.adSpend, group.validLeadCount);
      expect(cost).not.toBeNull();
      expect(Number(cost?.toFixed(1))).toBe(expectedCosts[index]);
    });
  });

  it("广告组分子分母合计与 Dashboard KPI 一致", () => {
    const adSpend = AD_GROUPS.reduce((sum, group) => sum + group.adSpend, 0);
    const validLeadCount = AD_GROUPS.reduce((sum, group) => sum + group.validLeadCount, 0);

    expect(adSpend).toBeCloseTo(DASHBOARD_COST_INPUTS.adSpend, 2);
    expect(validLeadCount).toBe(DASHBOARD_COST_INPUTS.validLeadCount);
    expect(calculateCostPerEffectiveLead(adSpend, validLeadCount)?.toFixed(1)).toBe("52.2");
  });
});
