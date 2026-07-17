"use client";

import { Badge, Card, MockDataNote } from "@/components/ui";
import {
  EXPERIMENT_CONCLUSION,
  EXPERIMENT_INSIGHTS,
  EXPERIMENT_META,
  EXPERIMENT_METRICS,
  EXPERIMENT_SEGMENTS,
  GUARDRAIL_METRICS,
} from "@/lib/data/mock";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid,
} from "recharts";
import { FlaskConical, ShieldCheck, Lightbulb, CheckCircle2 } from "lucide-react";

const chartData = EXPERIMENT_METRICS.map((m) => ({
  name: m.metric,
  对照组: m.control,
  实验组: m.treatment,
}));

export default function ExperimentsPage() {
  return (
    <div className="space-y-5">
      {/* 实验元信息 */}
      <Card
        title={
          <span className="flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-blue-500" /> {EXPERIMENT_META.name}
          </span>
        }
        extra={
          <div className="flex gap-2">
            <Badge tone="blue">{EXPERIMENT_META.id}</Badge>
            <Badge tone="green">{EXPERIMENT_META.status}</Badge>
          </div>
        }
      >
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="space-y-2">
            <div><span className="text-gray-400">实验周期：</span>{EXPERIMENT_META.duration}</div>
            <div><span className="text-gray-400">流量分配：</span>{EXPERIMENT_META.traffic}</div>
            <div>
              <span className="text-gray-400">样本量：</span>
              对照 {EXPERIMENT_META.sampleControl.toLocaleString()} / 实验 {EXPERIMENT_META.sampleTreatment.toLocaleString()} 会话
            </div>
            <div><span className="text-gray-400">分层维度：</span>行业 × 商家规模（新商家/连锁）× 用户意图</div>
          </div>
          <div className="rounded-lg bg-gray-50 border border-gray-200 p-3">
            <div className="text-gray-400 mb-1.5 font-medium">对照组</div>
            <ul className="space-y-1 text-gray-700">
              {EXPERIMENT_META.control.map((c) => <li key={c}>· {c}</li>)}
            </ul>
          </div>
          <div className="rounded-lg bg-blue-50 border border-blue-200 p-3">
            <div className="text-blue-500 mb-1.5 font-medium">实验组</div>
            <ul className="space-y-1 text-gray-700">
              {EXPERIMENT_META.treatment.map((c) => <li key={c}>· {c}</li>)}
            </ul>
          </div>
        </div>
        <p className="mt-3 text-xs text-gray-500 leading-relaxed">
          <span className="text-gray-400">实验假设：</span>{EXPERIMENT_META.hypothesis}
        </p>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 对比图 */}
        <Card title="核心指标对比（%）" extra={<Badge tone="amber">模拟数据</Badge>}>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 5, right: 10, bottom: 0, left: -20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
                <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} />
                <YAxis tick={{ fontSize: 11 }} domain={[0, 100]} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="对照组" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="实验组" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <MockDataNote text="实验结果为模拟数据，用于展示实验设计和分析框架。" />
        </Card>

        {/* 显著性表格 */}
        <Card title="显著性检验结果" extra={<Badge tone="amber">模拟数据</Badge>}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-500 border-b border-gray-100">
                  <th className="text-left font-medium py-2 pr-3">指标</th>
                  <th className="text-right font-medium py-2 px-3">对照</th>
                  <th className="text-right font-medium py-2 px-3">实验</th>
                  <th className="text-right font-medium py-2 px-3">相对变化</th>
                  <th className="text-left font-medium py-2 px-3">95% 置信区间</th>
                  <th className="text-right font-medium py-2 pl-3">p 值</th>
                </tr>
              </thead>
              <tbody>
                {EXPERIMENT_METRICS.map((m) => (
                  <tr key={m.metric} className="border-b border-gray-50 last:border-0">
                    <td className="py-2.5 pr-3 text-gray-800">{m.metric}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{m.control}%</td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-medium">{m.treatment}%</td>
                    <td className={`py-2.5 px-3 text-right tabular-nums font-semibold ${m.lift.startsWith("-") ? "text-emerald-600" : "text-emerald-600"}`}>
                      {m.lift}
                    </td>
                    <td className="py-2.5 px-3 text-gray-500 tabular-nums">{m.ci}</td>
                    <td className="py-2.5 pl-3 text-right">
                      <Badge tone={m.significant ? "green" : "gray"}>{m.pValue}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[11px] text-gray-400">
            注：无效线索率为负向指标，下降 23.1% 为正向结果；显著性水平 α = 0.05，双侧检验。
          </p>
        </Card>
      </div>

      {/* 护栏指标 */}
      <Card
        title={
          <span className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-500" /> 护栏指标监控
          </span>
        }
        extra={<Badge tone="amber">模拟数据</Badge>}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-3">
          {GUARDRAIL_METRICS.map((g) => (
            <div
              key={g.metric}
              className={`rounded-lg border p-3.5 ${
                g.status === "关注" ? "border-amber-200 bg-amber-50/50" : "border-gray-200"
              }`}
            >
              <div className="text-xs text-gray-500">{g.metric}</div>
              <div className="mt-1.5 text-sm tabular-nums">
                <span className="text-gray-400">{g.control}%</span>
                <span className="text-gray-300 mx-1.5">→</span>
                <span className="font-semibold text-gray-800">{g.treatment}%</span>
              </div>
              <div className="mt-1.5">
                <Badge tone={g.status === "正常" ? "green" : g.status === "改善" ? "blue" : "amber"}>{g.status}</Badge>
              </div>
              <p className="mt-1.5 text-[11px] text-gray-500 leading-relaxed">{g.note}</p>
            </div>
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 分层分析 */}
        <Card title="分层分析：留资提交率（%）" extra={<Badge tone="amber">模拟数据</Badge>}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-gray-500 border-b border-gray-100">
                  <th className="text-left font-medium py-2 pr-3">分层</th>
                  <th className="text-right font-medium py-2 px-3">对照组</th>
                  <th className="text-right font-medium py-2 px-3">实验组</th>
                  <th className="text-left font-medium py-2 pl-3">解读</th>
                </tr>
              </thead>
              <tbody>
                {EXPERIMENT_SEGMENTS.map((s) => (
                  <tr key={s.segment} className="border-b border-gray-50 last:border-0">
                    <td className="py-2.5 pr-3 text-gray-800">{s.segment}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums">{s.controlLead}%</td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-semibold">{s.treatmentLead}%</td>
                    <td className="py-2.5 pl-3 text-gray-500">{s.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        {/* 洞察 */}
        <Card
          title={
            <span className="flex items-center gap-2">
              <Lightbulb className="w-4 h-4 text-amber-500" /> 实验洞察
            </span>
          }
        >
          <ul className="space-y-2.5">
            {EXPERIMENT_INSIGHTS.map((ins, i) => (
              <li key={i} className="text-xs text-gray-700 leading-relaxed flex gap-2">
                <span className="text-blue-400 font-semibold shrink-0">{i + 1}.</span>
                {ins}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      {/* 结论 */}
      <Card>
        <div className="flex items-start gap-3">
          <CheckCircle2 className="w-6 h-6 text-emerald-500 shrink-0" />
          <div>
            <div className="text-sm font-semibold text-gray-900">
              实验结论：{EXPERIMENT_CONCLUSION.verdict}
            </div>
            <p className="mt-1.5 text-xs text-gray-600 leading-relaxed">{EXPERIMENT_CONCLUSION.detail}</p>
            <p className="mt-2 text-[11px] text-amber-600">
              实验结果为模拟数据，用于展示实验设计和分析框架，不代表任何真实平台效果。
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}
