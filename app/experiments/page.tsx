"use client";

import { Badge, Card, ChangeIndicator, MockDataNote } from "@/components/ui";
import {
  EXPERIMENT_DECISION_THRESHOLDS,
  EXPERIMENT_META,
  EXPERIMENT_METRICS,
  EXPERIMENT_SEGMENTS,
  GUARDRAIL_METRICS,
} from "@/lib/data/mock";
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, CartesianGrid,
} from "recharts";
import { FlaskConical, ShieldCheck, Lightbulb, CheckCircle2 } from "lucide-react";

const CHART_LABELS: Record<string, string> = {
  "私信到达→有效线索": "到达→线索",
  用户开口率: "开口率",
  有效会话率: "有效会话",
  留资提交率: "留资提交",
  有效线索率: "有效线索",
  无效线索率: "无效线索",
};

const chartData = EXPERIMENT_METRICS.map((m) => ({
  name: CHART_LABELS[m.metric] ?? m.metric,
  对照组: m.control,
  实验组: m.treatment,
}));

const BUNDLED_INSIGHTS = [
  "模拟面板显示组合方案在多个漏斗指标上方向一致，但第一阶段只能评价整套方案，不能把变化直接归因到某一个功能。",
  "价格咨询与预约量房切片的点估计差异较大；分层读数属于探索性结果，需检验交互项并控制多重比较。",
  "同一商家的会话共享知识库、素材和人工能力，真实推断必须以商家为聚类单元，不能把每条会话当作独立样本。",
  "转人工率需结合承诺类问题占比和人工响应能力解释；单看越高或越低都不能判断好坏。",
];

const SEGMENT_NOTES: Record<string, string> = {
  价格咨询意图: "该切片差异较大，需验证交互项",
  预约量房意图: "两组水平均较高，不做单点归因",
  案例浏览意图: "未显示明确正向差异",
  "新商家（<3个月）": "可能受人工响应能力影响",
  大型连锁商家: "点估计差异较小，需看区间",
};

const ABLATION_EXPERIMENTS = [
  { id: "2A", change: "只改变动态欢迎语", primary: "用户开口率" },
  { id: "2B", change: "只改变动态快捷问题", primary: "有效会话率" },
  { id: "2C", change: "只改变动态留资时机", primary: "私信到达 → 留资提交转化率" },
];

export default function ExperimentsPage() {
  return (
    <div className="space-y-5">
      {/* 实验元信息 */}
      <Card
        title={
          <span className="flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-blue-500" /> 第一阶段 · 动态接待组合方案（Bundled）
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
            <div><span className="text-gray-400">实验单元：</span>商家级分层随机；同一商家固定分组</div>
            <div>
              <span className="text-gray-400">私信到达观测：</span>
              对照 {EXPERIMENT_META.sampleControl.toLocaleString()} / 实验 {EXPERIMENT_META.sampleTreatment.toLocaleString()}
            </div>
            <div>
              <span className="text-gray-400">分层维度：</span>
              商家规模 × 历史留资率 × 人工响应能力 × 行业子类 × 新老商家
            </div>
            <div>
              <span className="text-gray-400">主指标：</span>{EXPERIMENT_META.primaryMetric}
            </div>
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
        <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] leading-relaxed text-amber-800">
          第一阶段把动态欢迎语、动态快捷问题和动态留资策略整体打包验证。它最多证明组合方案有效，
          不能直接归因到单点功能；主指标口径是{EXPERIMENT_META.primaryDefinition}。有效会话要求命中有效业务意图并至少完成一项有效业务动作，
          轮次只作诊断。真实 CI 与 p 值需按商家聚类效应重新计算，当前所有数值均为静态模拟展示。
        </div>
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
        <Card title="显著性检验结果（模拟展示）" extra={<Badge tone="amber">模拟数据</Badge>}>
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
                  <tr
                    key={m.metric}
                    className={`border-b border-gray-50 last:border-0 ${m.isPrimary ? "bg-blue-50/50" : ""}`}
                  >
                    <td className="py-2.5 pr-3 text-gray-800">
                      <div className="flex items-center gap-1.5">
                        <span>{m.metric}</span>
                        {m.isPrimary && <Badge tone="blue">主指标</Badge>}
                      </div>
                      <div className="mt-0.5 text-[10px] text-gray-400">{m.definition}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {m.isPrimary ? m.control.toFixed(1) : m.control}%
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-medium">
                      {m.isPrimary ? m.treatment.toFixed(1) : m.treatment}%
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      <ChangeIndicator
                        direction={m.changeDirection}
                        impact={m.changeImpact}
                        value={m.lift}
                        label={m.metric}
                        className="justify-end"
                      />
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
          <p className="mt-3 text-[11px] text-gray-400 leading-relaxed">
            注：模拟主指标由对照 {EXPERIMENT_META.primaryControlLeads.toLocaleString()} / {EXPERIMENT_META.sampleControl.toLocaleString()} = 7.0%
            与实验 {EXPERIMENT_META.primaryTreatmentLeads.toLocaleString()} / {EXPERIMENT_META.sampleTreatment.toLocaleString()} = 9.2% 直接计算；
            无效线索率为负向指标，下降 23.1% 为正向结果。会话是观测记录，不是随机化单元；
            本页区间与 p 值未由商家级原始数据重算，真实实验应使用商家聚类稳健标准误、cluster bootstrap
            或等价分层模型。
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
              <p className="mt-1.5 text-[11px] text-gray-500 leading-relaxed">
                {g.metric === "过早索要联系方式比例"
                  ? "组合方案下下降；第一阶段不可归因到单一功能"
                  : g.note}
              </p>
            </div>
          ))}
        </div>
      </Card>

      <Card title="预注册决策门槛" extra={<Badge tone="amber">模拟评审规则</Badge>}>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-5 gap-y-2">
          {EXPERIMENT_DECISION_THRESHOLDS.map((threshold) => (
            <div key={threshold.metric} className="flex gap-2 text-xs leading-relaxed">
              <span className="shrink-0 font-medium text-gray-800">{threshold.metric}</span>
              <span className="text-gray-500">{threshold.rule}</span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-gray-500 leading-relaxed">
          通过需同时满足主指标的业务与统计门槛，并且所有护栏均未越线；主指标达到 +10%
          但区间仍跨 0 时只延长到预注册样本终点，任何护栏越线则中止。以上均为设计演示，不是线上判定。
        </p>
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
                    <td className="py-2.5 pl-3 text-gray-500">{SEGMENT_NOTES[s.segment] ?? s.note}</td>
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
            {BUNDLED_INSIGHTS.map((ins, i) => (
              <li key={i} className="text-xs text-gray-700 leading-relaxed flex gap-2">
                <span className="text-blue-400 font-semibold shrink-0">{i + 1}.</span>
                {ins}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card title="第二阶段 · 单因素消融计划" extra={<Badge tone="blue">待执行设计</Badge>}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {ABLATION_EXPERIMENTS.map((experiment) => (
            <div key={experiment.id} className="rounded-lg border border-gray-200 p-3 text-xs">
              <div className="font-semibold text-gray-900">Experiment {experiment.id}</div>
              <div className="mt-1 text-gray-700">{experiment.change}</div>
              <div className="mt-2 text-gray-500">主指标：{experiment.primary}</div>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[11px] text-gray-500 leading-relaxed">
          每次只改变一个能力，其余体验保持一致；流量足够时也可使用 2 × 2 × 2 factorial design
          估计主效应与交互效应。各实验继续以商家为随机化和聚类单元，并预注册主指标与护栏。
        </p>
      </Card>

      {/* 结论 */}
      <Card>
        <div className="flex items-start gap-3">
          <CheckCircle2 className="w-6 h-6 text-emerald-500 shrink-0" />
          <div>
            <div className="text-sm font-semibold text-gray-900">
              模拟决策演练：展示读数达到预注册门槛
            </div>
            <p className="mt-1.5 text-xs text-gray-600 leading-relaxed">
              模拟主指标由 7.0% 升至 9.2%（相对 +31.4%），且展示护栏未越线；这不是线上证据。
              真实实验仍需用商家级原始数据重算聚类稳健区间，单点贡献需由 2A / 2B / 2C 或 factorial design 验证。
            </p>
            <p className="mt-2 text-[11px] text-amber-600">
              实验结果为模拟数据，用于展示实验设计和分析框架，不代表任何真实平台效果。
            </p>
          </div>
        </div>
      </Card>
    </div>
  );
}
