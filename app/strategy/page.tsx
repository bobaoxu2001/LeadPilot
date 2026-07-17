"use client";

import { useState } from "react";
import { Badge, Card } from "@/components/ui";
import { GLOBAL_POLICIES, INTENT_CONFIGS } from "@/lib/data/intents-config";
import { SLOT_LABELS } from "@/lib/engine/engine";
import type { IntentConfig } from "@/lib/types";
import { ChevronDown, ChevronRight, GitBranch, ShieldCheck } from "lucide-react";

const RISK_TONE = { low: "green", medium: "amber", high: "red" } as const;
const RISK_LABEL = { low: "低风险", medium: "中风险", high: "高风险" } as const;

function IntentRow({ config }: { config: IntentConfig }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden">
      <button
        onClick={() => setOpen(!open)}
        className="w-full px-4 py-3 flex items-center justify-between hover:bg-gray-50 transition-colors text-left"
      >
        <div className="flex items-center gap-3 min-w-0">
          {open ? <ChevronDown className="w-4 h-4 text-gray-400 shrink-0" /> : <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />}
          <span className="text-sm font-medium text-gray-900">{config.label}</span>
          <span className="text-xs text-gray-400 truncate hidden md:inline">{config.description}</span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {config.needHandoff && <Badge tone="red">可转人工</Badge>}
          {config.allowLeadForm ? <Badge tone="green">允许留资</Badge> : <Badge tone="gray">不推留资</Badge>}
          <Badge tone={RISK_TONE[config.riskLevel]}>{RISK_LABEL[config.riskLevel]}</Badge>
        </div>
      </button>
      {open && (
        <div className="px-4 pb-4 pt-1 border-t border-gray-100 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="space-y-3">
            <div>
              <div className="text-gray-400 mb-1">示例问法</div>
              <ul className="space-y-1 text-gray-700">
                {config.examples.map((e) => <li key={e}>“{e}”</li>)}
              </ul>
            </div>
            <div>
              <div className="text-gray-400 mb-1">触发回复策略</div>
              <p className="text-gray-700 leading-relaxed">{config.strategy}</p>
            </div>
          </div>
          <div className="space-y-3">
            <div>
              <div className="text-gray-400 mb-1">必填槽位（缺失时优先追问）</div>
              <div className="flex flex-wrap gap-1.5">
                {config.requiredSlots.length === 0 ? (
                  <span className="text-gray-400">无</span>
                ) : (
                  config.requiredSlots.map((s) => <Badge key={s} tone="blue">{SLOT_LABELS[s]}</Badge>)
                )}
              </div>
            </div>
            <div>
              <div className="text-gray-400 mb-1">可选槽位（顺带收集，不强制追问）</div>
              <div className="flex flex-wrap gap-1.5">
                {config.optionalSlots.length === 0 ? (
                  <span className="text-gray-400">无</span>
                ) : (
                  config.optionalSlots.map((s) => <Badge key={s} tone="gray">{SLOT_LABELS[s]}</Badge>)
                )}
              </div>
            </div>
            <div className="flex gap-4 text-gray-600">
              <span>自动回答：{config.allowAutoReply ? "允许" : "禁止（必须人工）"}</span>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// 决策流程可视化（纯 CSS 流程图，避免引入重型图库）
function DecisionFlow() {
  const steps = [
    { label: "意图识别", desc: "12 类一级意图 · 关键词加权分类" },
    { label: "槽位完整性判断", desc: "对照意图必填槽位 · 每轮只追问 1 个" },
    { label: "知识检索", desc: "只检索「已生效」知识 · 未命中即记录" },
    { label: "购买阶段判断", desc: "初步了解 / 初步咨询 / 高意向 / 决策" },
    { label: "风险判断", desc: "投诉 · 负面情绪 · 承诺类问题 · 合规词" },
  ];
  const outcomes = [
    { label: "直接回答", tone: "blue" as const },
    { label: "继续追问", tone: "blue" as const },
    { label: "推送案例内容", tone: "purple" as const },
    { label: "展示留资卡", tone: "green" as const },
    { label: "转人工 + 生成摘要", tone: "red" as const },
  ];
  return (
    <div>
      <div className="flex flex-col md:flex-row md:items-stretch gap-2">
        {steps.map((s, i) => (
          <div key={s.label} className="flex items-center gap-2 flex-1 min-w-0">
            <div className="flex-1 rounded-lg border border-blue-200 bg-blue-50/60 p-3 h-full">
              <div className="text-xs font-semibold text-blue-800">{i + 1}. {s.label}</div>
              <div className="mt-1 text-[11px] text-gray-500 leading-relaxed">{s.desc}</div>
            </div>
            {i < steps.length - 1 && (
              <span className="text-gray-300 hidden md:block shrink-0">→</span>
            )}
          </div>
        ))}
      </div>
      <div className="my-3 text-center text-gray-300 text-sm">↓ 综合以上判断，输出唯一动作</div>
      <div className="flex flex-wrap gap-2 justify-center">
        {outcomes.map((o) => <Badge key={o.label} tone={o.tone} className="!px-3 !py-1.5">{o.label}</Badge>)}
      </div>
    </div>
  );
}

export default function StrategyPage() {
  return (
    <div className="space-y-5">
      <Card
        title={
          <span className="flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-blue-500" /> AI 决策流程（与线上引擎逻辑一致）
          </span>
        }
        extra={<Badge tone="blue">可解释 · 非黑盒 Prompt</Badge>}
      >
        <DecisionFlow />
        <p className="mt-4 text-xs text-gray-500 leading-relaxed">
          设计原则：业务策略（何时追问 / 何时留资 / 何时转人工）以结构化配置沉淀在产品层，而不是隐藏在
          Prompt 里 —— 运营可以调整策略而无需修改模型，每一次 AI 决策都可以在模拟器右侧面板中被完整解释。
        </p>
      </Card>

      <Card title={`一级意图配置（${INTENT_CONFIGS.length} 类）`} extra={<Badge tone="gray">点击展开详情</Badge>}>
        <div className="space-y-2">
          {INTENT_CONFIGS.map((c) => <IntentRow key={c.id} config={c} />)}
        </div>
      </Card>

      <Card
        title={
          <span className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-500" /> 全局策略规则（10 条）
          </span>
        }
        extra={<Badge tone="green">引擎实际遵循</Badge>}
      >
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {GLOBAL_POLICIES.map((p) => (
            <div key={p.id} className="rounded-lg border border-gray-200 p-3.5">
              <div className="text-xs font-semibold text-gray-900">{p.id.toUpperCase()} · {p.name}</div>
              <p className="mt-1 text-xs text-gray-600 leading-relaxed">{p.rule}</p>
            </div>
          ))}
        </div>
        <p className="mt-4 text-[11px] text-gray-400">
          其中 G5（转人工）、G9（低置信度不编造）、G10（防过早索要联系方式）为不可关闭的平台级护栏规则。
        </p>
      </Card>
    </div>
  );
}
