"use client";

import { usePathname } from "next/navigation";
import { Store, BadgeInfo } from "lucide-react";

const TITLES: Record<string, { title: string; desc: string }> = {
  "/dashboard": { title: "经营总览", desc: "私信转化漏斗与核心经营指标（模拟数据）" },
  "/simulator": { title: "AI 私信模拟器", desc: "现场演示：广告进线 → AI 接待 → 留资/转人工全链路" },
  "/knowledge": { title: "商家知识库", desc: "AI 回复的事实来源：知识管理、缺口发现与合规护栏" },
  "/strategy": { title: "意图与策略配置", desc: "把业务策略从 Prompt 中拆出来，产品化配置" },
  "/workbench": { title: "人工接待工作台", desc: "人机协同：AI 摘要 + 推荐话术 + 线索标记" },
  "/experiments": { title: "实验与效果分析", desc: "A/B 实验设计、显著性分析与护栏指标（模拟数据）" },
};

export default function TopBar() {
  const pathname = usePathname() ?? "/dashboard";
  const key = Object.keys(TITLES).find((k) => pathname.startsWith(k)) ?? "/dashboard";
  const { title, desc } = TITLES[key];
  return (
    <header
      className="bg-white border-b border-gray-200 px-6 py-3.5 flex items-center justify-between gap-4 sticky top-0 z-20"
      data-testid="topbar"
    >
      <div className="min-w-0">
        <h1 className="text-lg font-semibold text-gray-900">{title}</h1>
        <p className="text-xs text-gray-500 mt-0.5 truncate">{desc}</p>
      </div>
      <div className="flex shrink-0 items-center gap-3">
        <span className="hidden lg:inline-flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-3 py-1.5">
          <BadgeInfo aria-hidden="true" className="w-3.5 h-3.5" />
          模拟数据 · 面试概念验证 Demo
        </span>
        <div
          className="flex shrink-0 items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5"
          data-testid="demo-merchant-label"
          title="当前虚构演示商家（只读，不可切换）"
        >
          <Store aria-hidden="true" className="w-4 h-4 shrink-0 text-blue-500" />
          <span className="leading-tight">
            <span className="block text-[10px] text-gray-400">当前演示商家</span>
            <span className="block whitespace-nowrap text-sm text-gray-700">
              安居焕新家装 · 北京
            </span>
          </span>
        </div>
      </div>
    </header>
  );
}
