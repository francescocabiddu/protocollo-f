import { vi, it, expect, beforeEach, afterEach } from "vitest";
import { deliver, webhook } from "./telegram";
import type { DB } from "./cloud";
const id = "F-" + crypto.randomUUID(),
  env = {
    TELEGRAM_CHAT_ID: "23",
    TELEGRAM_ADMIN_USER_ID: "23",
    TELEGRAM_WEBHOOK_SECRET: crypto.randomUUID(),
    APP_BASE_URL: "https://example.org/",
  };
const data = new Map<string, any>(),
  path = "notifications/" + id,
  mission = "missions/" + id;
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
vi.mock("./cloud", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  transact: (_: unknown, fn: any) => fn(db),
}));
const api = vi.fn();
beforeEach(() => {
  data.clear();
  api.mockReset();
  vi.stubGlobal("fetch", api);
  data.set(path, { attempts: 0, status: "pending", id, due: Date.now() });
  data.set(mission, { status: "requested", id, owner: "alpha", messageId: 12 });
  data.set("settings/main", { privateMode: false });
});
afterEach(() => vi.unstubAllGlobals());
it.each([429, 500, 0])("errore temporaneo %i", async (code) => {
  if (code)
    api.mockResolvedValue(
      Response.json({
        ok: false,
        error_code: code,
        parameters: { retry_after: 180 },
      }),
    );
  else api.mockRejectedValue(Error("timeout"));
  const start = Date.now();
  await deliver(env, id);
  const n = data.get(path);
  expect(n.status).toBe("pending");
  expect(n.due).toBeGreaterThanOrEqual(start + (code ? 180 : 60) * 1000);
  await deliver(env, id);
  expect(api).toHaveBeenCalledOnce();
  expect(data.get(mission).status).toBe("requested");
});
it("lease attivo e scaduto, limite tentativi", async () => {
  const n = data.get(path);
  n.due += 90000;
  n.attempts = 9;
  n.lease = "old";
  await deliver(env, id);
  expect(api).not.toHaveBeenCalled();
  n.due = Date.now() - 1;
  api.mockResolvedValue(Response.json({ error_code: 500 }));
  await deliver(env, id);
  expect(data.get(path).status).toBe("failed");
});
it("callback autorizzata, duplicata, utente estraneo", async () => {
  api.mockImplementation(async () =>
    Response.json({ ok: true, result: { message_id: 12 } }),
  );
  const q = {
    id: "q",
    data: id + ":acknowledged",
    from: { id: 23 },
    message: { chat: { id: 23 }, message_id: 12 },
  };
  const call = (query: any) => webhook(env, env.TELEGRAM_WEBHOOK_SECRET, query);
  await expect(call({ ...q, from: { id: 39 } })).rejects.toThrow("403");
  await call(q);
  await call(q);
  expect(data.get(mission).status).toBe("acknowledged");
  expect(
    [...data.keys()].filter(
      (k) => k.startsWith("events/") && !data.get(k).internal,
    ),
  ).toHaveLength(1);
  expect(data.get(path).status).toBe("sent");
});
