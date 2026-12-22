import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  page.on("request", (req) => {
    if (req.url().includes("/api/")) errors.push(req.url());
  });
  page.setDefaultTimeout(5000);
  const url = process.env.URL_TEST || "http://localhost:5173/protocollo-f/";
  if (process.env.ICONS)
    for (const n of [180, 192, 512]) {
      await page.setViewportSize({ width: n, height: n });
      await page.goto(url + "icon.svg");
      await page.evaluate(
        () =>
          (document.documentElement.style.cssText = "width:100vw;height:100vh"),
      );
      await page.screenshot({ path: "apps/web/public/" + n + ".png" });
    }
  await page.setViewportSize({ width: 1440, height: 940 });
  if (process.env.PORTABLE)
    await page.route(url, (r) =>
      r.fulfill({ path: "../Esercitazione.html", contentType: "text/html" }),
    );
  await page.goto(url);
  const click = (name) => page.getByRole("button", { name }).first().click();
  await page
    .getByText(
      process.env.PORTABLE ? /Esercitazione in memoria/i : "PIN personale",
    )
    .waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "/tmp/login.png" });
  await page.setViewportSize({ width: 320, height: 680 });
  assert(
    await page.evaluate(() => document.documentElement.scrollWidth <= 320),
  );
  await click(/esercitazione/i);
  await click(/mobilita francesco/i);
  await page.locator("textarea").fill("Recuperare il pacco di prova");
  await click(/rivedi/i);
  await click(/solleva/i);
  const b = page.getByRole("button", { name: /tieni premuto/i });
  await b.hover();
  await page.mouse.down();
  await page.waitForTimeout(500);
  await page.mouse.up();
  await b.waitFor();
  await page.screenshot({ path: "/tmp/hold.png", fullPage: true });
  await b.hover();
  await page.mouse.down();
  await page.waitForTimeout(3300);
  await page.mouse.up();
  await page
    .getByRole("heading", { name: /mobilitazione richiesta/i })
    .waitFor();
  await page
    .getByRole("heading", { name: /missione compiuta/i })
    .waitFor({ timeout: 18000 });
  await click(/storico/i);
  await page.getByText(/recuperare il pacco/i).waitFor();
  await click(/ripeti/i);
  await click(/mobilita francesco/i);
  await page.locator("textarea").fill("Prova accessibile");
  await click(/rivedi/i);
  await click(/solleva/i);
  await click(/attiva senza/i);
  await click(/confermo/i);
  await page
    .getByRole("heading", { name: /mobilitazione richiesta/i })
    .waitFor();
  await click(/esci dall/i);
  if (process.env.OFFLINE) {
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.context().setOffline(true);
    await page.reload();
    await page.getByText("PIN personale").waitFor();
    await page.getByText(/mobilitazione disabilitata/i).waitFor();
    await page.context().setOffline(false);
  }
  assert.deepEqual(errors, []);
  console.log(
    "OK · demo, mobile, rilascio anticipato, pressione, completamento, storico, alternativa, zero API",
  );
} finally {
  await browser.close();
}
