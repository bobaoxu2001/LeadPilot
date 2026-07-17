"use client";

import { FUNNEL_STEPS } from "@/lib/data/mock";

// 横向漏斗：每级显示数量 + 相对上一级转化率，并高亮最大流失点
export default function FunnelChart() {
  const max = FUNNEL_STEPS[0].value;
  const rates = FUNNEL_STEPS.map((s, i) =>
    i === 0 ? 100 : Math.round((s.value / FUNNEL_STEPS[i - 1].value) * 1000) / 10
  );
  const minRateIdx = rates.reduce((worst, r, i) => (i > 0 && r < rates[worst] ? i : worst), 1);

  return (
    <div className="space-y-2.5">
      {FUNNEL_STEPS.map((step, i) => {
        const widthPct = Math.max((step.value / max) * 100, 8);
        const isWorst = i === minRateIdx;
        return (
          <div key={step.key} className="flex items-center gap-3">
            <div className="w-20 text-xs text-gray-500 text-right shrink-0">{step.label}</div>
            <div className="flex-1 min-w-0">
              <div
                className={`h-8 min-w-16 rounded-md flex items-center px-3 text-xs font-medium text-white transition-all ${
                  isWorst ? "bg-amber-500" : "bg-blue-500"
                }`}
                style={{ width: `${widthPct}%` }}
              >
                {step.value.toLocaleString()}
              </div>
            </div>
            <div className="w-28 shrink-0 text-xs tabular-nums">
              {i === 0 ? (
                <span className="text-gray-400">基准</span>
              ) : (
                <span className={isWorst ? "text-amber-600 font-semibold" : "text-gray-600"}>
                  {rates[i]}%{isWorst && " · 最大流失"}
                </span>
              )}
            </div>
          </div>
        );
      })}
      <div className="pt-2 text-xs text-gray-500">
        私信到达 → 有效线索 整体转化率{" "}
        <span className="font-semibold text-gray-800">
          {((FUNNEL_STEPS[6].value / FUNNEL_STEPS[1].value) * 100).toFixed(1)}%
        </span>
        ；最大流失点为「{FUNNEL_STEPS[minRateIdx - 1].label} → {FUNNEL_STEPS[minRateIdx].label}」。
      </div>
    </div>
  );
}
