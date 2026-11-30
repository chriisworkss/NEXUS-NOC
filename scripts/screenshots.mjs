import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
const dir = process.env.NEXUS_SCREENSHOT_DIR ?? "docs/screenshots";
const base = process.env.NEXUS_BASE_URL ?? "http://127.0.0.1:4173";
await mkdir(dir, { recursive: true });
const browser = await chromium.launch({
  channel: process.platform === "win32" ? "msedge" : undefined,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1050 },
    reducedMotion: "reduce",
  });
  async function capture(title, file, map = false) {
    await page.getByRole("heading", { name: title, exact: true }).waitFor();
    if (map) {
      await page.locator(".react-flow__node").first().waitFor();
      await page.locator(".react-flow__edge").first().waitFor();
    }
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: dir + "/" + file + ".png",
      animations: "disabled",
    });
  }
  await page.goto(base);
  await capture("Network Overview", "overview", true);
  await page.goto(base + "/topology");
  await capture("Network Topology", "topology", true);
  await page.goto(base + "/simulator");
  await page.getByRole("button", { name: "Access switch failure", exact: true }).click();
  await page.getByRole("link", { name: "Incidents", exact: true }).click();
  await page.getByRole("row").filter({ hasText: "HQ-access-01" }).waitFor();
  await capture("Incidents", "incident-response");
  await page.goto(base + "/settings");
  await page.getByRole("combobox", { name: "Theme", exact: true }).selectOption("light");
  await page.goto(base);
  await capture("Network Overview", "light-mode", true);
  await page.setViewportSize({ width: 390, height: 844 });
  await capture("Network Overview", "mobile");
} finally {
  await browser.close();
}
