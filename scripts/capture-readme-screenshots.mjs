import { chromium } from "playwright";

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? "http://127.0.0.1:3100";
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  deviceScaleFactor: 1,
  colorScheme: "light",
});
const page = await context.newPage();

await page.route("**/api/llm", async (route) => {
  await route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ enhanced: false, reason: "screenshot_local_fallback" }),
  });
});

async function waitForTurn() {
  await page.getByTestId("typing-indicator").waitFor({ state: "visible" });
  await page.getByTestId("typing-indicator").waitFor({ state: "hidden" });
}

try {
  await page.goto(`${baseURL}/dashboard`, { waitUntil: "networkidle" });
  await page.screenshot({ path: "public/screenshots/dashboard.png", fullPage: true });

  await page.goto(`${baseURL}/simulator`, { waitUntil: "networkidle" });
  await page.evaluate(() => window.localStorage.clear());
  await page.reload({ waitUntil: "networkidle" });
  await page.getByTestId("scenario-price").click();
  await waitForTurn();
  await page.getByTestId("chat-input").fill("基础装修，这个月想开工，预算12万");
  await page.getByTestId("chat-input").press("Enter");
  await waitForTurn();
  await page.getByTestId("lead-form").waitFor({ state: "visible" });
  await page.screenshot({ path: "public/screenshots/simulator.png", fullPage: true });

  await page.getByTestId("scenario-complaint").click();
  await waitForTurn();
  await page.getByTestId("workbench-link").click();
  await page.waitForURL(/\/workbench(?:\?|$)/);
  await page.getByTestId("active-session-id").waitFor({ state: "attached" });
  await page.screenshot({ path: "public/screenshots/workbench.png", fullPage: true });
} finally {
  await browser.close();
}
