import { test, expect } from "@playwright/test";
test("mobile practice, exam, targeted review, offline persistence and filters", async ({
  page,
  context,
}) => {
  const errors: string[] = [];
  const writes: string[] = [];
  context.on("request", (req) => {
    if (
      req.method() !== "GET" ||
      new URL(req.url()).pathname.startsWith("/api/")
    )
      writes.push(req.url());
  });
  await page.addInitScript(() => localStorage.setItem("bj21.enabled", "yes"));
  page.on("pageerror", (e) => errors.push(e.message));
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await page.goto("/");
  await expect(button("Hit")).toBeEnabled();
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  for (const [width, height] of [
    [320, 620],
    [375, 667],
    [390, 844],
    [430, 932],
    [1280, 920],
    [390, 844],
  ]) {
    await page.setViewportSize({ width, height });
    expect(
      await page.evaluate(() => document.body.scrollWidth <= innerWidth),
    ).toBe(true);
    if (width < 760)
      expect(
        await page.evaluate(
          () =>
            document.querySelector(".Split")!.getBoundingClientRect().bottom <=
            document.querySelector("nav")!.getBoundingClientRect().top,
        ),
      ).toBe(true);
  }
  await button("Stand").click();
  await expect(page.locator(".values")).toBeVisible();
  await button("Next hand").click();
  await page.getByLabel("Practice mode").selectOption("Exam");
  for (let i = 0; i < 20; i++) await button("Stand").click();
  await expect(page.locator("dialog")).toContainText("Exam");
  await button("Close").click();
  await button("Strategy").click();
  await button("Hard 16 v 10").click();
  await button("Practice this hand").click();
  await button("Stand").click();
  await expect(page.locator(".result")).toContainText("Stand → Hit");
  await button("Analytics").click();
  await expect(page.locator(".trend")).toHaveCount(4);
  await button("Settings").click();
  const save = async (name: string) => {
    const download = page.waitForEvent("download");
    await button(name).click();
    return (await download).path();
  };
  const backup = await save("JSON");
  await save("CSV");
  await page.locator("input[type=file]").setInputFiles(backup);
  await expect(page.getByRole("status")).toContainText("Backup restored");
  await page.getByLabel("Continue after hitting").check();
  await button("Practice").click();
  await page.getByLabel("Practice mode").selectOption("Random");
  await button("Hit").click();
  await button("Draw card").click();
  await expect(page.locator(".player .card")).toHaveCount(3);
  await page.evaluate(async () => {
    await navigator.locks.request("bj21.cache.v1", () => {});
  });
  await context.setOffline(true);
  await page.reload();
  await expect(button("Hit")).toBeEnabled();
  await button("Settings").click();
  await expect(
    page.getByText("23 decisions saved", { exact: false }),
  ).toBeVisible();
  await page.getByLabel("Dealer soft 17").selectOption("H17");
  await button("Practice").click();
  await button("Stand").click();
  await button("Analytics").click();
  await expect(page.locator(".kpis div").nth(2).locator("b")).toHaveText("1");
  expect(writes).toEqual([]);
  expect(errors).toEqual([]);
});
