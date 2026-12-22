import { chromium } from "playwright";
import { execute } from "./apps/api/domain";
import type { DB } from "./apps/api/cloud";
import assert from "node:assert/strict";
const env = { PIN_PEPPER: crypto.randomUUID() },
  records = new Map<string, any>();
const db: DB = {
  async get(k) {
    return structuredClone(records.get(k));
  },
  put(k, v) {
    records.set(k, v);
  },
  async list(c, o) {
    return [...records]
      .filter(([k, v]) => v && k.startsWith(c + "/") && (!o || v.owner === o))
      .map(([, v]) => structuredClone(v));
  },
};
const browser = await chromium.launch({
  executablePath: process.env.CHROME || "/usr/bin/chromium",
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(15000);
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.exposeFunction(
    "testCall",
    async (path: string, b: any, method: string, key: string) => {
      const data = await execute(
        db,
        env,
        { uid: "admin" },
        path,
        method,
        b,
        key,
      );
      return { data, now: Date.now() };
    },
  );
  await page.route("**/main.tsx*", async (route) => {
    const res = await route.fetch();
    await route.fulfill({
      response: res,
      body: (await res.text()).replaceAll(
        "import.meta.env.VITE_API_BASE_URL",
        '"local-test"',
      ),
    });
  });
  await page.route("**/client.ts*", (route) =>
    route.fulfill({
      contentType: "application/javascript",
      body: `export const login=async()=>{},resume=async()=>'',logout=async()=>{},call=async(path,b,method=b?'POST':'GET',key=crypto.randomUUID())=>window.testCall(path,b,method,key)`,
    }),
  );
  await page.route("https://challenges.cloudflare.com/**", (r) => r.abort());
  await page.goto("http://localhost:5173/protocollo-f/");
  const click = (name: RegExp) =>
    page.getByRole("button", { name }).first().click();
  const tab = (v: string) =>
    page.getByLabel("Sezione").selectOption({ label: v });
  await click(/accesso amministratore/i);
  await tab("Emissione");
  await page.getByLabel("Nome").fill("Unità Bravo");
  await page
    .getByLabel("Inizio validità")
    .fill(new Date().toISOString().slice(0, 10));
  await click(/emetti/i);
  await click(/nascondi definitivamente/i);
  await tab("Voucher");
  await page.locator("summary").first().click();
  const dl = page.waitForEvent("download");
  await click(/scarica certificato/i);
  assert.equal((await dl).suggestedFilename(), "Protocollo-F.pdf");
  await tab("Telegram");
  await click(/test telegram/i);
  await page.getByText(/Tentativi 0/).waitFor();
  await tab("Registro");
  await click(/sospendi/i);
  await page.getByText(/riprendi/i).waitFor();
  const exportFile = page.waitForEvent("download");
  await click(/Esporta registro/i);
  const file = await exportFile;
  await file.saveAs("/tmp/pf-fake.json");
  assert.deepEqual(errors, []);
  console.log(
    "OK · amministrazione con identità simulata, emissione, PDF, notifica di prova, manutenzione, export",
  );
} finally {
  await browser.close();
}
