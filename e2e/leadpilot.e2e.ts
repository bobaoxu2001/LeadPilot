import { expect, test, type Page } from "@playwright/test";

const PRICE_MESSAGE = "北京80平旧房装修大概多少钱？";
const COMPLAINT_MESSAGE = "你们上次一直没人回复，我不想再等了。";
const CORE_ROUTES = [
  "/dashboard",
  "/simulator",
  "/knowledge",
  "/strategy",
  "/workbench",
  "/experiments",
];

async function waitForTurn(page: Page) {
  await expect(page.getByTestId("typing-indicator")).toBeVisible();
  await expect(page.getByTestId("typing-indicator")).toBeHidden();
}

async function sendMessage(page: Page, message: string) {
  await page.getByTestId("chat-input").fill(message);
  await page.getByTestId("chat-input").press("Enter");
  await waitForTurn(page);
}

async function readLeadScore(page: Page) {
  const rawScore = await page.getByTestId("lead-score").getAttribute("data-score");
  const score = Number(rawScore);
  expect(Number.isFinite(score)).toBe(true);
  return score;
}

test.beforeEach(async ({ page }) => {
  // E2E 始终走本地规则回复，既不需要也不会调用真实 LLM API。
  await page.route("**/api/llm", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ enhanced: false, reason: "e2e_local_fallback" }),
    });
  });

  await page.goto("/simulator");
  await page.evaluate(() => window.localStorage.clear());
  await page.reload();
  await expect(page.getByTestId("chat-input")).toBeVisible();
});

test("流程 A：价格咨询补全需求后动态留资，提交后不重复展示", async ({ page }) => {
  await page.getByTestId("scenario-price").click();
  await waitForTurn(page);

  await expect(page.getByTestId("decision-intent")).toContainText("价格咨询");
  await expect(page.getByTestId("slot-city")).toContainText("北京");
  await expect(page.getByTestId("slot-area")).toContainText("80㎡");
  await expect(page.getByTestId("slot-property_type")).toContainText("旧房");
  await expect(page.getByTestId("lead-form")).toHaveCount(0);
  const initialScore = await readLeadScore(page);

  await sendMessage(page, "基础装修，这个月想开工，预算12万");

  expect(await readLeadScore(page)).toBeGreaterThan(initialScore);
  await expect(page.getByTestId("lead-form")).toBeVisible();

  await page.getByTestId("lead-name").fill("E2E测试用户");
  await page.getByTestId("lead-phone").fill("13800001234");
  await page.getByTestId("lead-submit").click();

  await expect(page.getByTestId("conversation-messages")).toContainText("138****1234");
  await expect(page.getByTestId("lead-submitted")).toContainText("不会真实外呼");
  await expect(page.getByTestId("lead-submitted")).toHaveCount(1);
  await expect(page.getByTestId("lead-form")).toHaveCount(0);

  await sendMessage(page, "现在帮我预约设计师量房，这个月就开工");
  await expect(page.getByTestId("lead-form")).toHaveCount(0);
  await expect(page.getByTestId("lead-submitted")).toHaveCount(1);
});

test("留资卡被拒绝后立即收起，且本会话不再展示", async ({ page }) => {
  await page.getByTestId("scenario-price").click();
  await waitForTurn(page);
  await sendMessage(page, "基础装修，这个月想开工，预算12万");
  await expect(page.getByTestId("lead-form")).toBeVisible();

  await page.getByTestId("lead-decline").click();
  await expect(page.getByTestId("lead-form")).toHaveCount(0);
  await expect(page.getByTestId("conversation-messages")).toContainText("不会再主动请您留联系方式");

  await sendMessage(page, "现在预约量房，怎么联系你们？");
  await expect(page.getByTestId("lead-form")).toHaveCount(0);
});

test("流程 B：投诉会话转人工，工作台操作和状态刷新后仍保留", async ({ page }) => {
  await page.getByTestId("restart-conversation").click();
  await page.getByTestId("scenario-complaint").click();
  await waitForTurn(page);

  await expect(page.getByTestId("decision-intent")).toContainText("投诉");
  await expect(page.getByTestId("decision-action")).toContainText("致歉并转人工");
  await expect(page.getByTestId("handoff-status")).toBeVisible();
  await expect(page.getByTestId("handoff-summary")).toBeVisible();
  await expect(page.getByTestId("chat-input")).toBeDisabled();

  const workbenchLink = page.getByTestId("workbench-link");
  const href = await workbenchLink.getAttribute("href");
  expect(href).toBeTruthy();
  const workbenchURL = new URL(href!, page.url());
  const requestedSessionId = workbenchURL.searchParams.get("session") ?? workbenchURL.searchParams.get("sessionId");
  expect(requestedSessionId).toBeTruthy();

  await workbenchLink.click();
  await expect(page).toHaveURL(/\/workbench(?:\?|$)/);
  await expect(page.getByTestId("session-queue")).toBeVisible();

  const activeSession = page.getByTestId("active-session-id");
  await expect(activeSession).toHaveAttribute("data-session-id", requestedSessionId!);
  await expect(page.getByTestId("session-queue").locator("button").first()).toHaveAttribute(
    "data-testid",
    `session-card-${requestedSessionId}`,
  );

  await expect(page.getByTestId("transcript")).toContainText(COMPLAINT_MESSAGE);
  await expect(page.getByTestId("transcript")).toContainText("非常抱歉");
  await expect(page.getByText("AI 会话摘要（自动生成）")).toBeVisible();
  await expect(page.getByTestId("suggested-reply")).not.toBeEmpty();

  await page.getByTestId("take-session").click();
  await expect(page.getByTestId("session-status")).toHaveAttribute("data-status", "taken");

  const suggestedReply = (await page.getByTestId("suggested-reply").textContent())?.trim();
  expect(suggestedReply).toBeTruthy();
  await page.getByTestId("use-suggested-reply").click();
  await expect(page.getByTestId("reply-draft")).toHaveValue(suggestedReply!);
  await page.getByTestId("send-reply").click();
  await expect(page.getByTestId("transcript")).toContainText(suggestedReply!);

  await page.getByTestId("mark-valid").click();
  await expect(page.getByTestId("lead-mark")).toHaveAttribute("data-lead-mark", "valid");

  await page.reload();
  await expect(page.getByTestId("active-session-id")).toHaveAttribute("data-session-id", requestedSessionId!);
  await expect(page.getByTestId("session-status")).toHaveAttribute("data-status", "taken");
  await expect(page.getByTestId("lead-mark")).toHaveAttribute("data-lead-mark", "valid");
  await expect(page.getByTestId("transcript")).toContainText(suggestedReply!);
});

test("流程 C：快速切换价格与投诉场景不会出现过期回复串话", async ({ page }) => {
  await page.getByTestId("scenario-price").click();
  // 确认价格请求已经进入在途状态，再切换场景，实际覆盖 Abort/run-ID 防串话逻辑。
  await expect(page.getByTestId("typing-indicator")).toBeVisible();
  await page.getByTestId("scenario-complaint").click();

  await expect(page.getByTestId("decision-intent")).toContainText("投诉");
  await expect(page.getByTestId("decision-action")).toContainText("致歉并转人工");
  await expect(page.getByTestId("typing-indicator")).toBeHidden();
  // 留出超过页面最小回复延迟的观察窗口，确保旧请求不会稍后回写。
  await page.waitForTimeout(1_000);

  const messages = page.getByTestId("conversation-messages");
  await expect(messages).toContainText(COMPLAINT_MESSAGE);
  await expect(messages).not.toContainText(PRICE_MESSAGE);
  await expect(messages).not.toContainText("1100–1500元");
  await expect(page.getByTestId("slot-city")).toHaveCount(0);
});

test("重新开始会取消在途回复并立即恢复可输入状态", async ({ page }) => {
  await page.getByTestId("scenario-price").click();
  await expect(page.getByTestId("typing-indicator")).toBeVisible();

  await page.getByTestId("restart-conversation").click();
  await expect(page.getByTestId("typing-indicator")).toBeHidden();
  await expect(page.getByTestId("chat-input")).toBeEnabled();
  await expect(page.getByTestId("decision-panel")).toHaveCount(0);

  // 超过本地最小回复延迟后，旧请求也不能把价格消息或回复重新写回。
  await page.waitForTimeout(1_000);
  const messages = page.getByTestId("conversation-messages");
  await expect(messages).not.toContainText(PRICE_MESSAGE);
  await expect(messages).not.toContainText("1100–1500元");
  await expect(messages).toContainText("您好，欢迎咨询安居焕新家装");
});

test("六个页面统一展示只读演示商家标签，宽窄桌面 Header 均不溢出", async ({ page }) => {
  test.setTimeout(60_000);

  for (const width of [1440, 900]) {
    await page.setViewportSize({ width, height: 900 });

    for (const route of CORE_ROUTES) {
      await page.goto(route);

      const topbar = page.getByTestId("topbar");
      const merchantLabel = page.getByTestId("demo-merchant-label");
      await expect(merchantLabel).toContainText("当前演示商家");
      await expect(merchantLabel).toContainText("安居焕新家装 · 北京");
      await expect(page.getByRole("button", { name: /安居焕新家装/ })).toHaveCount(0);
      expect(await merchantLabel.evaluate((element) => element.tagName)).toBe("DIV");
      expect(await merchantLabel.evaluate((element) => element.tabIndex)).toBe(-1);
      expect(await topbar.evaluate((element) => element.scrollWidth <= element.clientWidth)).toBe(true);

      const topbarBox = await topbar.boundingBox();
      expect(topbarBox?.height).toBeLessThanOrEqual(76);
    }
  }
});

test("Dashboard 趋势语义、有效线索成本公式和窄屏表格滚动一致", async ({ page }) => {
  await page.goto("/dashboard");

  const openRateChange = page
    .locator('[data-stat-label="用户开口率"]')
    .getByTestId("change-indicator");
  await expect(openRateChange).toHaveAttribute("data-direction", "down");
  await expect(openRateChange).toHaveAttribute("data-impact", "negative");
  await expect(openRateChange).toHaveAttribute("data-icon", "down");
  await expect(openRateChange).toHaveClass(/text-red-500/);

  for (const label of ["单条有效线索成本", "商家平均首响时长"]) {
    const improvingDecrease = page
      .locator(`[data-stat-label="${label}"]`)
      .getByTestId("change-indicator");
    await expect(improvingDecrease).toHaveAttribute("data-direction", "down");
    await expect(improvingDecrease).toHaveAttribute("data-impact", "positive");
    await expect(improvingDecrease).toHaveAttribute("data-icon", "down");
    await expect(improvingDecrease).toHaveClass(/text-emerald-600/);
  }

  const validSessionChange = page
    .locator('[data-stat-label="有效会话率"]')
    .getByTestId("change-indicator");
  await expect(validSessionChange).toHaveAttribute("data-direction", "up");
  await expect(validSessionChange).toHaveAttribute("data-impact", "positive");
  await expect(validSessionChange).toHaveAttribute("data-icon", "up");
  await expect(validSessionChange).toHaveClass(/text-emerald-600/);

  const costHeader = page.getByRole("columnheader", { name: "单条有效线索成本" });
  await expect(costHeader).toHaveAttribute("title", "广告消耗 ÷ 有效线索数");
  await expect(page.getByTestId("effective-lead-cost").first()).toHaveAttribute(
    "title",
    "广告消耗 ¥8,520.70 ÷ 139 条有效线索 = ¥61.3",
  );

  await page.setViewportSize({ width: 900, height: 900 });
  const tableScroll = page.getByTestId("ad-group-table-scroll");
  expect(
    await tableScroll.evaluate(
      (element) =>
        getComputedStyle(element).overflowX === "auto" &&
        element.scrollWidth > element.clientWidth,
    ),
  ).toBe(true);
});
