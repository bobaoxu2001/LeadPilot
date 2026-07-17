import type { Metadata } from "next";
import "./globals.css";
import Sidebar from "@/components/Sidebar";
import TopBar from "@/components/TopBar";

export const metadata: Metadata = {
  title: "LeadPilot · 生活服务 AI 私信转化助手",
  description:
    "基于商家知识库、意图识别、槽位收集与动态留资策略的 AI 私信转化产品（面试概念验证 Demo）",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" className="h-full antialiased">
      <body className="min-h-full">
        <div className="flex min-h-screen">
          <Sidebar />
          <div className="flex-1 flex flex-col min-w-0">
            <TopBar />
            <main className="flex-1 p-6 max-w-[1440px] w-full mx-auto">{children}</main>
            <footer className="px-6 py-3 text-xs text-gray-400 border-t border-gray-200 bg-white">
              LeadPilot · 面试概念验证 Demo ·
              所有经营数据均为模拟数据，不代表任何真实平台或商家的实际效果 · 请勿输入真实个人信息
            </footer>
          </div>
        </div>
      </body>
    </html>
  );
}
