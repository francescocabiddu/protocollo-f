import { it, expect, vi, beforeEach, afterEach } from "vitest";
import app from "./index";
import { digest, type DB } from "./cloud";
const env: any = Object.fromEntries(
  "PIN_PEPPER AUTH_RATE_LIMIT_KEY FIREBASE_PROJECT_ID FIREBASE_API_KEY FIREBASE_CLIENT_EMAIL FIREBASE_PRIVATE_KEY ADMIN_FIREBASE_UID TURNSTILE_SECRET_KEY ALLOWED_ORIGINS APP_BASE_URL TELEGRAM_CHAT_ID TELEGRAM_BOT_TOKEN TELEGRAM_WEBHOOK_SECRET TELEGRAM_ADMIN_USER_ID"
    .split(" ")
    .map((k) => [k, crypto.randomUUID()]),
);
env.ALLOWED_ORIGINS = "https://example.org";
const data = new Map();
const db: DB = {
  async get(k) {
    return structuredClone(data.get(k));
  },
  put(k, v) {
    data.set(k, v);
  },
  async list() {
    return [];
  },
};
vi.mock("./cloud", async (original) => ({
  ...(await original<object>()),
  custom: async () => "mock",
  transact: (_: unknown, fn: any) => fn(db),
}));
const login = (ip: string, pin = "00000000") =>
  app.fetch(
    new Request("https://api.example.org/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json", "CF-Connecting-IP": ip },
      body: JSON.stringify({ pin, challenge: "test" }),
    }),
    env,
  );
beforeEach(() => {
  data.clear();
  vi.stubGlobal("fetch", async () =>
    Response.json({ success: true, hostname: "example.org" }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});
it("challenge non valida non accede al database", async () => {
  vi.stubGlobal("fetch", async () =>
    Response.json({ success: true, hostname: "other.example.org" }),
  );
  expect((await login("192.0.2.1")).status).toBe(401);
  expect(data.size).toBe(0);
});
it("limite origine e scadenza blocco", async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  const ip = "192.0.2.1";
  for (let i = 0; i < 5; i++) expect((await login(ip)).status).toBe(401);
  expect((await login(ip)).status).toBe(429);
  expect(JSON.stringify([...data])).not.toContain(ip);
  vi.setSystemTime(Date.now() + 900001);
  expect((await login(ip)).status).toBe(401);
});
it("limite globale anche per origini diverse", async () => {
  for (let i = 1; i <= 100; i++)
    expect((await login("192.0.2." + i)).status).toBe(401);
  expect((await login("192.0.2.155")).status).toBe(429);
});
it("accesso valido e disabilitazione", async () => {
  data.set("credentials/" + (await digest(env, "00000000")), {
    owner: "demo",
    version: 1,
  });
  data.set("operators/demo", { enabled: true });
  expect((await login("192.0.2.1")).status).toBe(200);
  data.set("operators/demo", { enabled: false });
  expect((await login("192.0.2.1")).status).toBe(401);
});
