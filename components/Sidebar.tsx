"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  MessageSquareText,
  BookOpenText,
  SlidersHorizontal,
  Headset,
  FlaskConical,
  Bot,
} from "lucide-react";

const NAV = [
  { href: "/dashboard", label: "经营总览", icon: LayoutDashboard },
  { href: "/simulator", label: "AI 私信模拟器", icon: MessageSquareText },
  { href: "/knowledge", label: "商家知识库", icon: BookOpenText },
  { href: "/strategy", label: "意图与策略配置", icon: SlidersHorizontal },
  { href: "/workbench", label: "人工接待工作台", icon: Headset },
  { href: "/experiments", label: "实验与效果分析", icon: FlaskConical },
];

export default function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="w-56 shrink-0 bg-[#191e2e] text-gray-300 flex flex-col sticky top-0 h-screen">
      <div className="px-5 py-5 flex items-center gap-2.5 border-b border-white/10">
        <div className="w-9 h-9 rounded-lg bg-blue-500 flex items-center justify-center">
          <Bot className="w-5 h-5 text-white" />
        </div>
        <div>
          <div className="text-white font-semibold leading-tight">LeadPilot</div>
          <div className="text-[11px] text-gray-400 leading-tight">AI 私信转化助手</div>
        </div>
      </div>
      <nav className="flex-1 px-3 py-4 space-y-1">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = pathname?.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-sm transition-colors ${
                active
                  ? "bg-blue-500/90 text-white font-medium"
                  : "hover:bg-white/8 hover:text-white"
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="px-4 py-4 border-t border-white/10">
        <div className="text-[11px] leading-relaxed text-gray-500">
          面试概念验证 Demo
          <br />
          行业模板：家装（v1）
          <br />
          规划中：婚摄 / 教培 / 口腔 / 家政
        </div>
      </div>
    </aside>
  );
}
