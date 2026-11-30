import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
const heading = (page: Page, label: string) =>
  expect(page.getByRole("heading", { name: label, exact: true })).toBeVisible();
test("fault flows through topology, diagnostics, alert recovery and persistence", async ({
  page,
}) => {
  await page.goto("/simulator");
  await heading(page, "Network Simulator");
  await page
    .getByRole("button", { name: "Access switch failure", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Recover", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Advance one minute" }).click();
  await page.getByRole("link", { name: "Network Diagnostics" }).click();
  await page.getByLabel("Target address or hostname").fill("hq-desk-01");
  await page.getByRole("button", { name: "Run diagnostic" }).click();
  await expect(page.locator("pre")).toContainText("Destination unreachable");
  await page.waitForTimeout(700);
  await page.reload();
  await heading(page, "Network Diagnostics");
  await page.getByLabel("Target address or hostname").fill("hq-desk-01");
  await page.getByRole("button", { name: "Run diagnostic" }).click();
  await expect(page.locator("pre")).toContainText("Destination unreachable");
  await page.goto("/alerts");
  await expect(
    page.getByRole("row").filter({ hasText: "HQ-access-01" }),
  ).toContainText("New");
  await page
    .getByRole("row")
    .filter({ hasText: "HQ-access-01" })
    .getByRole("button")
    .click();
  await page.getByLabel("Alert state").selectOption("Acknowledged");
  await page.getByRole("button", { name: "Update alert" }).click();
  await expect(page.getByRole("dialog")).toContainText("Acknowledged");
  await page.goto("/simulator");
  await page.getByRole("button", { name: "Recover", exact: true }).click();
  await page.getByRole("link", { name: "Alerts", exact: true }).click();
  await expect(
    page.getByRole("row").filter({ hasText: "HQ-access-01" }),
  ).toContainText("Resolved");
});
test("creates and edits a device using the normal inventory workflow", async ({
  page,
}) => {
  await page.goto("/devices");
  await page.getByRole("button", { name: "Add device" }).click();
  await page.getByLabel("Hostname", { exact: true }).fill("demo-lab-router");
  await page
    .getByRole("textbox", { name: "Management IP", exact: true })
    .fill("10.10.0.240");
  await page.getByRole("button", { name: "Save device" }).click();
  await page.getByLabel("Search inventory").fill("demo-lab-router");
  await page.getByRole("link", { name: "demo-lab-router" }).click();
  await heading(page, "demo-lab-router");
  await page.getByRole("button", { name: "Edit device" }).click();
  await page
    .getByLabel("Hostname", { exact: true })
    .fill("demo-lab-router-edited");
  await page.getByRole("button", { name: "Save device" }).click();
  await heading(page, "demo-lab-router-edited");
});
test("completes isolated troubleshooting lab and scores a shift", async ({
  page,
}) => {
  await page.goto("/labs");
  await page
    .getByRole("row")
    .filter({ hasText: "Access switch power loss" })
    .getByRole("button", { name: "Start lab" })
    .click();
  await page.getByRole("button", { name: "Run lab diagnostic" }).click();
  await expect(page.locator("pre")).toContainText("Destination unreachable");
  await page.getByLabel("Root cause").selectOption("Switch failure");
  await page.getByRole("button", { name: "Apply corrective action" }).click();
  await page.getByRole("button", { name: "Run lab diagnostic" }).click();
  await expect(page.locator("pre")).toContainText("4/4 replies");
  await page.getByRole("button", { name: "Complete lab" }).click();
  await expect(page.getByRole("status")).toContainText("100/100");
  await page.getByRole("link", { name: "NOC Shift" }).click();
  await page.getByRole("button", { name: "Start shift" }).click();
  await page.getByLabel("Priority decision").selectOption("Router outage");
  await page.getByRole("button", { name: "Acknowledge priority" }).click();
  await page.getByRole("button", { name: "Investigate router" }).click();
  await page
    .getByRole("button", { name: "Escalate to network engineer" })
    .click();
  await page.getByRole("button", { name: "Verify router recovery" }).click();
  await page
    .getByLabel("Handover note")
    .fill(
      "Primary router recovered. Branch backup kept service available. Network engineer owns follow-up.",
    );
  await page.getByRole("button", { name: "Complete shift" }).click();
  await expect(page.getByText(/Score 100\/100/)).toBeVisible();
});
test("downloads reports, restores backup and persists light theme and role", async ({
  page,
}) => {
  await page.goto("/reports");
  const report = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export CSV" }).click();
  const reportPath = await (await report).path();
  expect(await readFile(reportPath!, "utf8")).toContain("Availability %");
  await page.goto("/settings");
  await page
    .getByRole("combobox", { name: "Theme", exact: true })
    .selectOption("light");
  await page.getByLabel("Demonstration role").selectOption("Read-only Viewer");
  await expect(
    page.getByRole("button", { name: "Reset demonstration data" }),
  ).toBeDisabled();
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.getByLabel("Demonstration role")).toHaveValue(
    "Read-only Viewer",
  );
  await page.getByLabel("Demonstration role").selectOption("Network Engineer");
  const pending = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export backup" }).click();
  const file = await (await pending).path();
  page.once("dialog", (d) => d.accept());
  await page.getByLabel("Restore backup").setInputFiles(file!);
  await expect(page.getByRole("status")).toHaveText("Backup restored.");
});
test("production deep links render functional tools", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  for (const [route, title] of [
    ["/topology", "Network Topology"],
    ["/devices/HQ-wan-01", "hq-wan-01"],
    ["/interfaces/HQ-wan-01%3A1", "HQ-wan-01:1"],
    ["/ipam", "IP Address Management"],
    ["/vlans", "VLAN Management"],
    ["/traffic", "Traffic Monitoring"],
    ["/availability", "Availability"],
    ["/events", "Event Logs"],
    ["/security", "Security Monitoring"],
    ["/configuration", "Configuration Management"],
    ["/maintenance", "Maintenance Windows"],
    ["/sites", "Sites and Locations"],
    ["/knowledge", "Knowledge Base"],
    ["/wallboard", "NEXUS NOC Wallboard"],
  ]) {
    expect((await page.goto(route))?.ok(), route).toBe(true);
    await heading(page, title);
  }
  expect(errors).toEqual([]);
});
for (const width of [360, 390, 768, 1024, 1366, 1920]) {
  test("overview fits viewport " + width, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/");
    await heading(page, "Network Overview");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    if (width < 850)
      await page
        .getByRole("button", { name: "Open menu", exact: true })
        .click();
    await expect(
      page.getByRole("link", { name: "Device Inventory" }),
    ).toBeVisible();
    if (width < 850) await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Global search" }).click();
    await page
      .getByLabel("Search pages, devices and incidents")
      .fill("hq-wan-01");
    await page.getByLabel("Search pages, devices and incidents").press("Enter");
    await heading(page, "hq-wan-01");
  });
}
