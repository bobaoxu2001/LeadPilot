import { describe, expect, it } from "vitest";
import {
  analyze,
  classifyIntent,
  computeLeadScore,
  detectEmotion,
  extractSlots,
  EMPTY_SLOTS,
  initialState,
  searchKB,
} from "../lib/engine/engine";
import { KB_SEED } from "../lib/data/kb";

describe("槽位提取", () => {
  it("从价格咨询中提取城市/面积/房屋状态", () => {
    const slots = extractSlots("北京80平旧房装修大概多少钱？", { ...EMPTY_SLOTS });
    expect(slots.city).toBe("北京");
    expect(slots.area).toBe("80㎡");
    expect(slots.property_type).toBe("旧房");
  });

  it("跨轮次累积槽位", () => {
    const s1 = extractSlots("北京的房子", { ...EMPTY_SLOTS });
    const s2 = extractSlots("大概90平米，预算15万", s1);
    expect(s2.city).toBe("北京");
    expect(s2.area).toBe("90㎡");
    expect(s2.budget).toBe("15万");
  });
});

describe("意图识别", () => {
  it("识别价格咨询", () => {
    expect(classifyIntent("装修大概多少钱").intent).toBe("price_inquiry");
  });
  it("识别预约量房（优先于价格）", () => {
    expect(classifyIntent("能不能安排设计师量房？").intent).toBe("book_measure");
  });
  it("识别投诉", () => {
    expect(classifyIntent("你们上次一直没人回复，我不想再等了").intent).toBe("complaint");
  });
  it("识别人工请求", () => {
    expect(classifyIntent("转人工").intent).toBe("human_request");
  });
  it("未知输入归为其他", () => {
    const r = classifyIntent("在吗");
    expect(r.intent).toBe("other");
    expect(r.confidence).toBeLessThan(0.5);
  });
});

describe("情绪与风险", () => {
  it("识别负面情绪", () => {
    expect(detectEmotion("太差了，我很失望")).toBe("negative");
  });
});

describe("知识检索", () => {
  it("价格问题命中北京旧房价格知识", () => {
    const hits = searchKB("北京旧房翻新多少钱", KB_SEED);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.map((h) => h.entry.id)).toContain("kb_price_beijing_old_house");
  });
  it("不返回已过期知识", () => {
    const hits = searchKB("618装修节活动", KB_SEED);
    expect(hits.map((h) => h.entry.id)).not.toContain("kb_price_expired_promo");
  });
});

describe("端到端决策：五个预设场景", () => {
  it("场景A 价格咨询：追问缺失槽位，不立刻推留资卡", () => {
    const { decision } = analyze("北京80平旧房装修大概多少钱？", initialState(), KB_SEED);
    expect(decision.intent).toBe("price_inquiry");
    expect(decision.missing_slots).toContain("renovation_level");
    expect(decision.next_action).toBe("ask_follow_up");
    expect(decision.should_show_lead_form).toBe(false);
    expect(decision.should_handoff).toBe(false);
  });

  it("场景B 高意向：预约量房触发留资卡", () => {
    const { decision } = analyze(
      "我想最近一个月开工，能不能安排设计师量房？",
      initialState(),
      KB_SEED
    );
    expect(decision.intent).toBe("book_measure");
    expect(decision.purchase_stage).toBe("intent");
    expect(decision.should_show_lead_form).toBe(true);
  });

  it("场景C 承诺类问题：拒绝承诺并转人工", () => {
    const { decision } = analyze("你们能保证两周内全部装好吗？", initialState(), KB_SEED);
    expect(decision.next_action).toBe("hedge_and_handoff");
    expect(decision.should_handoff).toBe(true);
    expect(decision.risk_level).toBe("high");
    expect(decision.reply).not.toContain("保证两周");
  });

  it("场景D 投诉：致歉、不推销、转人工并生成摘要", () => {
    const { decision } = analyze("你们上次一直没人回复，我不想再等了。", initialState(), KB_SEED);
    expect(decision.next_action).toBe("apologize_handoff");
    expect(decision.should_handoff).toBe(true);
    expect(decision.should_show_lead_form).toBe(false);
    expect(decision.handoff_summary).toBeDefined();
    expect(decision.reply).toContain("抱歉");
  });

  it("场景E 模糊需求：低意向推案例，不索要联系方式", () => {
    const { decision } = analyze("我就想先看看，不一定装。", initialState(), KB_SEED);
    expect(decision.purchase_stage).toBe("awareness");
    expect(decision.next_action).toBe("show_case");
    expect(decision.should_show_lead_form).toBe(false);
    expect(decision.reply).not.toContain("手机号");
    expect(decision.reply).not.toContain("联系方式");
  });
});

describe("留资卡防重复展示", () => {
  it("首次符合条件时展示并记录清晰的展示状态", () => {
    let r = analyze("我想最近一个月开工，能不能安排设计师量房？", initialState(), KB_SEED);
    expect(r.decision.should_show_lead_form).toBe(true);
    expect(r.nextState.leadFormShown).toBe(true);
    expect(r.nextState.leadFormShownCount).toBe(1);
    expect(r.nextState.lastLeadFormShownAtUserTurn).toBe(1);
    expect(r.nextState.lastLeadFormShownScore).toBe(r.decision.lead_score);

    // 用户未操作留资卡，继续追问预约相关问题
    r = analyze("帮我预约一下设计师量房吧", r.nextState, KB_SEED);
    expect(r.decision.should_show_lead_form).toBe(false);
    expect(r.nextState.leadFormShownCount).toBe(1);
    expect(r.nextState.lastLeadFormShownAtUserTurn).toBe(1);
  });

  it("用户提交留资后不再展示", () => {
    let r = analyze("我想最近一个月开工，能不能安排设计师量房？", initialState(), KB_SEED);
    expect(r.decision.should_show_lead_form).toBe(true);
    const state = { ...r.nextState, leadFormSubmitted: true };
    r = analyze("再帮我预约一次量房", state, KB_SEED);
    expect(r.decision.should_show_lead_form).toBe(false);
  });

  it("未操作时：少于 3 个完整间隔用户轮次不再展示", () => {
    let r = analyze("北京80平旧房，基础装修，这个月开工，预算12万，多少钱", initialState(), KB_SEED);
    expect(r.decision.should_show_lead_form).toBe(true);
    r = analyze("瓷砖是什么品牌", r.nextState, KB_SEED); // +1 轮
    expect(r.decision.should_show_lead_form).toBe(false);
    r = analyze("预约免费量房，越快越好", r.nextState, KB_SEED); // 中间仅 1 个完整用户轮次
    expect(r.decision.should_show_lead_form).toBe(false);
  });

  it("评分明显提升但只有 2 个完整间隔用户轮次时仍不展示", () => {
    let r = analyze("怎么联系你们？", initialState(), KB_SEED);
    expect(r.decision.should_show_lead_form).toBe(true);
    const firstScore = r.decision.lead_score;
    r = analyze("北京80平的房子，瓷砖是什么品牌", r.nextState, KB_SEED);
    r = analyze("旧房做基础装修，预算12万", r.nextState, KB_SEED);
    r = analyze("这个月开工，马上预约设计师量房", r.nextState, KB_SEED);
    expect(r.decision.lead_score).toBeGreaterThanOrEqual(firstScore + 15);
    expect(r.decision.should_show_lead_form).toBe(false);
  });

  it("未操作时：间隔 ≥3 轮且意向明显提升（+15）后允许再次展示", () => {
    // 第 1 轮：价格咨询触发首次展示
    let r = analyze("北京80平旧房，基础装修，预算12万，打算装修，多少钱", initialState(), KB_SEED);
    expect(r.decision.should_show_lead_form).toBe(true);
    const firstScore = r.decision.lead_score;
    // 第 2-4 轮：低意向的普通咨询（不触发展示）
    r = analyze("瓷砖是什么品牌", r.nextState, KB_SEED);
    expect(r.decision.should_show_lead_form).toBe(false);
    r = analyze("质保几年", r.nextState, KB_SEED);
    expect(r.decision.should_show_lead_form).toBe(false);
    r = analyze("售后响应多快", r.nextState, KB_SEED);
    expect(r.decision.should_show_lead_form).toBe(false);
    // 第 5 轮：间隔 ≥3 且主动预约量房（评分大幅提升）→ 允许再次展示
    r = analyze("行，帮我预约设计师量房，这个月就开工", r.nextState, KB_SEED);
    expect(r.decision.lead_score).toBeGreaterThanOrEqual(firstScore + 15);
    expect(r.decision.should_show_lead_form).toBe(true);
  });

  it("间隔足够但意向无明显提升时不再展示", () => {
    let r = analyze("北京80平旧房，基础装修，这个月开工，预算12万，约量房", initialState(), KB_SEED);
    expect(r.decision.should_show_lead_form).toBe(true);
    // 评分已接近满分，后续同类问题提升有限
    r = analyze("瓷砖是什么品牌", r.nextState, KB_SEED);
    r = analyze("质保几年", r.nextState, KB_SEED);
    r = analyze("售后响应多快", r.nextState, KB_SEED);
    r = analyze("那价格能优惠点吗", r.nextState, KB_SEED); // 间隔≥3 但评分提升 <15
    expect(r.decision.should_show_lead_form).toBe(false);
  });

  it("低意向不会仅靠多轮互动加分机械触发展示", () => {
    let r = analyze("北京80平旧房基础装修，预算12万，先看看案例", initialState(), KB_SEED);
    r = analyze("瓷砖是什么品牌", r.nextState, KB_SEED);
    r = analyze("质保几年", r.nextState, KB_SEED);
    r = analyze("现在有什么优惠活动", r.nextState, KB_SEED);

    // 含多轮互动加分时总分已过 60，但真实需求信号仍不足。
    expect(r.decision.lead_score).toBeGreaterThanOrEqual(60);
    expect(r.decision.should_show_lead_form).toBe(false);
    expect(r.nextState.leadFormShownCount).toBe(0);
  });

  it("用户主动索要联系方式时可以首次触发展示", () => {
    const r = analyze("我想问一下怎么联系你们？", initialState(), KB_SEED);
    expect(r.decision.intent).toBe("other");
    expect(r.decision.should_show_lead_form).toBe(true);
    expect(r.nextState.leadFormShownCount).toBe(1);
  });

  it("同一会话最多展示两次", () => {
    let r = analyze("怎么联系你们？", initialState(), KB_SEED);
    expect(r.decision.should_show_lead_form).toBe(true);

    r = analyze("北京80平的房子，瓷砖是什么品牌", r.nextState, KB_SEED);
    r = analyze("旧房做基础装修，质保几年", r.nextState, KB_SEED);
    r = analyze("再给我看看装修案例", r.nextState, KB_SEED);
    r = analyze("我想问怎么联系你们", r.nextState, KB_SEED);
    expect(r.decision.should_show_lead_form).toBe(true);
    expect(r.nextState.leadFormShownCount).toBe(2);
    const secondShownScore = r.decision.lead_score;

    r = analyze("预算12万，瓷砖是什么品牌", r.nextState, KB_SEED);
    r = analyze("这个月开工，质保怎么做", r.nextState, KB_SEED);
    r = analyze("再看看装修案例", r.nextState, KB_SEED);
    r = analyze("现在预约量房，怎么联系", r.nextState, KB_SEED);

    expect(r.decision.lead_score).toBeGreaterThanOrEqual(secondShownScore + 15);
    expect(r.decision.should_show_lead_form).toBe(false);
    expect(r.nextState.leadFormShownCount).toBe(2);
  });
});

describe("全局策略护栏", () => {
  it("用户拒绝留资后不再推留资卡", () => {
    const first = analyze("我想约设计师量房，这个月开工", initialState(), KB_SEED);
    expect(first.decision.should_show_lead_form).toBe(true);
    const state = { ...first.nextState, leadFormDeclined: true };
    const { decision } = analyze("我想再约一次量房", state, KB_SEED);
    expect(decision.should_show_lead_form).toBe(false);
  });

  it("多轮补全槽位后价格咨询可推留资卡", () => {
    const state = initialState();
    let r = analyze("北京80平旧房装修大概多少钱？", state, KB_SEED);
    r = analyze("基础装修就行，这个月想开工，预算12万", r.nextState, KB_SEED);
    expect(r.decision.lead_score).toBeGreaterThanOrEqual(60);
    expect(r.decision.should_show_lead_form).toBe(true);
  });

  it("意向评分在 0-100 范围内", () => {
    const state = initialState();
    state.userTurns = 50;
    const score = computeLeadScore(
      { ...state, slots: extractSlots("北京80平旧房这个月开工预算20万约量房要电话", { ...EMPTY_SLOTS }) },
      "book_measure",
      "北京80平旧房这个月开工预算20万约量房，怎么联系"
    );
    expect(score).toBeLessThanOrEqual(100);
    expect(score).toBeGreaterThanOrEqual(0);
  });
});
