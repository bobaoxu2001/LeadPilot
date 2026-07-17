import { chromium } from "playwright";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3100";
const outputPath = "public/demo/leadpilot-demo.webm";
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  colorScheme: "light",
  recordVideo: {
    dir: "public/demo",
    size: { width: 1440, height: 900 },
  },
});
const page = await context.newPage();
const video = page.video();

await page.route("**/api/llm", async (route) => {
  await route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ enhanced: false, reason: "demo_video_local_fallback" }),
  });
});

async function pause(ms) {
  await page.waitForTimeout(ms);
}

async function waitForTurn() {
  await page.getByTestId("typing-indicator").waitFor({ state: "visible" });
  await page.getByTestId("typing-indicator").waitFor({ state: "hidden" });
}

try {
  await page.goto(`${baseURL}/simulator`, { waitUntil: "networkidle" });
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await pause(1_500);

  await page.getByTestId("scenario-price").click();
  await waitForTurn();
  await pause(2_000);

  await page.getByTestId("chat-input").fill("基础装修，这个月想开工，预算12万");
  await pause(1_000);
  await page.getByTestId("chat-input").press("Enter");
  await waitForTurn();
  await page.getByTestId("lead-form").waitFor({ state: "visible" });
  await pause(2_000);

  await page.getByTestId("lead-name").fill("演示用户");
  await page.getByTestId("lead-phone").fill("13800001234");
  await pause(1_000);
  await page.getByTestId("lead-submit").click();
  await pause(2_000);

  await page.getByTestId("scenario-complaint").click();
  await waitForTurn();
  await page.getByTestId("handoff-status").waitFor({ state: "visible" });
  await pause(2_500);

  await page.getByTestId("workbench-link").click();
  await page.waitForURL(/\/workbench(?:\?|$)/);
  await page.getByTestId("active-session-id").waitFor({ state: "attached" });
  await pause(2_000);

  await page.getByTestId("take-session").click();
  await pause(1_000);
  await page.getByTestId("use-suggested-reply").click();
  await pause(1_000);
  await page.getByTestId("send-reply").click();
  await pause(1_000);
  await page.getByTestId("mark-valid").click();
  await pause(2_000);
} finally {
  await context.close();
  if (video) await video.saveAs(outputPath);
  await browser.close();
}
