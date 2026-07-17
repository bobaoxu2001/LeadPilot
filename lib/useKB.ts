"use client";

import { useCallback, useEffect, useState } from "react";
import type { KnowledgeEntry } from "./types";
import { KB_SEED } from "./data/kb";

const KEY = "leadpilot_kb_v1";

// 知识库本地存储：模拟器与知识库管理页共享同一份数据
export function useKB() {
  const [kb, setKb] = useState<KnowledgeEntry[]>(KB_SEED);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let storedKb: KnowledgeEntry[] | null = null;
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as KnowledgeEntry[];
        if (Array.isArray(parsed) && parsed.length > 0) storedKb = parsed;
      }
    } catch {
      // 存储损坏时回退到种子数据
    }
    // 将外部存储同步放入下一任务，避免在 effect 主体内触发级联渲染。
    const timeoutId = window.setTimeout(() => {
      if (storedKb) setKb(storedKb);
      setLoaded(true);
    }, 0);
    return () => window.clearTimeout(timeoutId);
  }, []);

  const persist = useCallback((next: KnowledgeEntry[]) => {
    setKb(next);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      // 忽略隐私模式下的存储失败
    }
  }, []);

  const reset = useCallback(() => persist(KB_SEED), [persist]);

  return { kb, setKb: persist, reset, loaded };
}
