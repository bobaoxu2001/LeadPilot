"use client";

import { Card, StatCard, Badge, ChangeIndicator, MockDataNote } from "@/components/ui";
import FunnelChart from "@/components/FunnelChart";
import { KPI_CARDS, TREND_7D, DIAGNOSIS, AD_GROUPS } from "@/lib/data/mock";
import { calculateCostPerEffectiveLead } from "@/lib/metricChange";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { AlertTriangle, AlertCircle, Info } from "lucide-react";

const LEVEL_STYLE = {
  warn: { icon: AlertTriangle, cls: "text-amber-500", bg: "bg-amber-50 border-amber-200" },
  error: { icon: AlertCircle, cls: "text-red-500", bg: "bg-red-50 border-red-200" },
  info: { icon: Info, cls: "text-blue-500", bg: "bg-blue-50 border-blue-200" },
};

export default function DashboardPage() {
  return (
    <div className="space-y-5">
      {/* KPI 卡片 */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {KPI_CARDS.map((k) => (
          <StatCard
            key={k.label}
            {...k}
            hint={
              k.label === "有效会话率"
                ? "开口会话中，命中有效业务意图并至少完成一项有效业务动作的比例"
                : k.hint
            }
          />
        ))}
      </div>
      <p className="rounded-lg border border-blue-100 bg-blue-50/60 px-3 py-2 text-xs text-blue-700">
        有效会话口径：命中有效业务意图，并至少完成一项有效业务动作。平均、P50 / P90
        对话轮次、无效追问轮次和首次解决轮次仅用于诊断，不作为成立门槛。
      </p>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 转化漏斗 */}
        <Card
          title="今日私信转化漏斗"
          extra={<Badge tone="amber">模拟数据</Badge>}
        >
          <FunnelChart />
        </Card>

        {/* 趋势图 */}
        <Card title="近 7 日核心指标趋势（%）" extra={<Badge tone="amber">模拟数据</Badge>}>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={TREND_7D} margin={{ top: 5, right: 10, bottom: 0, left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="day" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} domain={[0, 100]} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Line type="monotone" dataKey="开口率" stroke="#3b82f6" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="开口留资率" stroke="#10b981" strokeWidth={2} dot={false} />
                <Line type="monotone" dataKey="有效线索率" stroke="#8b5cf6" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <MockDataNote />
        </Card>
      </div>

      {/* 今日业务诊断 */}
      <Card title="今日业务诊断" extra={<Badge tone="blue">AI 生成 · 基于模拟数据</Badge>}>
        <div className="space-y-3">
          {DIAGNOSIS.map((d) => {
            const { icon: Icon, cls, bg } = LEVEL_STYLE[d.level];
            return (
              <div key={d.title} className={`rounded-lg border p-4 ${bg}`}>
                <div className="flex items-start gap-3">
                  <Icon className={`w-4.5 h-4.5 mt-0.5 shrink-0 ${cls}`} />
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-gray-900">{d.title}</div>
                    <p className="mt-1 text-xs text-gray-600 leading-relaxed">{d.detail}</p>
                    <p className="mt-1.5 text-xs font-medium text-gray-800">{d.action}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </Card>

      {/* 广告组表现 */}
      <Card title="广告组私信表现" extra={<Badge tone="amber">模拟数据</Badge>}>
        <div className="overflow-x-auto" data-testid="ad-group-table-scroll">
          <table className="w-full min-w-[780px] text-sm">
            <thead>
              <tr className="text-xs text-gray-500 border-b border-gray-100">
                <th className="text-left font-medium py-2 pr-4">广告组</th>
                <th className="text-right font-medium py-2 px-4">点击</th>
                <th className="text-right font-medium py-2 px-4">开口率</th>
                <th className="text-right font-medium py-2 px-4">开口→留资率</th>
                <th
                  className="min-w-40 whitespace-nowrap text-right font-medium py-2 px-4"
                  title="广告消耗 ÷ 有效线索数"
                >
                  单条有效线索成本
                </th>
                <th className="whitespace-nowrap text-right font-medium py-2 pl-4">
                  综合表现趋势
                </th>
              </tr>
            </thead>
            <tbody>
              {AD_GROUPS.map((g) => {
                const effectiveLeadCost = calculateCostPerEffectiveLead(
                  g.adSpend,
                  g.validLeadCount,
                );
                const formattedCost = effectiveLeadCost?.toFixed(1) ?? "—";
                const costFormula = `广告消耗 ¥${g.adSpend.toLocaleString("zh-CN", {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })} ÷ ${g.validLeadCount} 条有效线索 = ¥${formattedCost}`;

                return (
                  <tr key={g.name} className="border-b border-gray-50 last:border-0">
                    <td className="py-2.5 pr-4 text-gray-800">{g.name}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums">{g.clicks.toLocaleString()}</td>
                    <td className="py-2.5 px-4 text-right tabular-nums">{g.openRate}%</td>
                    <td className="py-2.5 px-4 text-right tabular-nums">{g.leadRate}%</td>
                    <td
                      className="py-2.5 px-4 text-right tabular-nums"
                      data-testid="effective-lead-cost"
                      title={costFormula}
                    >
                      ¥{formattedCost}
                    </td>
                    <td className="py-2.5 pl-4 text-right">
                      <ChangeIndicator
                        direction={g.performanceDirection}
                        impact={g.performanceImpact}
                        label={`${g.name}综合表现`}
                        className="justify-end"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <MockDataNote text="以上均为模拟数据；单条有效线索成本 = 广告消耗 ÷ 有效线索数。" />
      </Card>
    </div>
  );
}
