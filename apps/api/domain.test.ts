import { it, expect, vi } from "vitest";
import { period, execute } from "./domain";
import { transact, type DB } from "./cloud";
import { format, webhook } from "./telegram";
import app from "./index";
const uuid = () => crypto.randomUUID();
const e = {
  PIN_PEPPER: uuid(),
  FIREBASE_PROJECT_ID: "demo-fers",
  APP_BASE_URL: "https://example.org/",
};
const admin = { uid: "root" };
async function setup() {
  const data = new Map();
  const db: DB = {
    async get(k) {
      return structuredClone(data.get(k));
    },
    async list(c, o) {
      return [...data]
        .filter(([k, v]) => k.startsWith(c + "/") && (!o || v.owner === o))
        .map(([, v]) => v);
    },
    put(k, v) {
      if (v) data.set(k, v);
      else data.delete(k);
    },
  };
  const run = (
    path: string,
    b: any = {},
    method = "POST",
    user: any = admin,
    key = uuid(),
  ) => execute(db, e, user, path, method, b, key);
  const issue = {
    name: "Unità Alfa",
    start: new Date().toISOString().slice(0, 10),
  };
  const key = uuid();
  const v = await run("admin/vouchers", issue, "POST", admin, key);
  const op = { uid: v.owner, version: 1 };
  const request = {
    requestId: uuid(),
    voucherId: v.id,
    voucherGeneration: 1,
    description: "Test",
    priority: "high",
  };
  const send = (b = request) =>
    run("voucher/redeem", b, "POST", op, b.requestId);
  return { data, db, run, v, op, request, send, issue, key };
}
it("29 febbraio e ora legale", () => {
  expect(period("2024-02-29").until).toBe(period("2025-02-28").from);
  expect(period("2026-03-30").from - period("2026-03-29").from).toBe(
    23 * 3600000,
  );
});
it("PIN monouso e nessun PIN nei documenti", async () => {
  const { run, v, data, issue, key } = await setup();
  expect(v.pin).toMatch(/^\d{8}$/);
  expect(JSON.stringify([...data])).not.toContain('"' + v.pin + '"');
  expect(
    (await run("admin/vouchers", issue, "POST", admin, key)).pin,
  ).toBeUndefined();
});
it("risposta persa, conflitto e ripristino", async () => {
  const { db, run, v, send, request } = await setup();
  const m = await send();
  expect(await send()).toEqual(m);
  await expect(send({ ...request, description: "Altro" })).rejects.toThrow(
    "409",
  );
  await expect(send({ ...request, requestId: uuid() })).rejects.toThrow("409");
  await run("admin/vouchers/" + v.id + "/reset", { reason: "errore" });
  await expect(send({ ...request, requestId: uuid() })).rejects.toThrow("409");
  expect((await db.get("notifications/" + m.notify)).status).toBe("cancelled");
  expect((await db.list("missions")).length).toBe(1);
});
it("rotazione invalida sessione", async () => {
  const { run, v, send } = await setup();
  await run("admin/vouchers/" + v.id + "/rotate-pin");
  await expect(send()).rejects.toThrow("401");
});
it("revoca", async () => {
  const { run, v, send } = await setup();
  await run("admin/vouchers/" + v.id + "/revoke", { reason: "test" });
  await expect(send()).rejects.toThrow("409");
});
it("nessun salto di stato, storico conservato", async () => {
  const { run, send, db, v } = await setup();
  const m = await send();
  const patch = (status: string) =>
    run("admin/missions/" + m.notify, { status }, "PATCH");
  await expect(patch("completed")).rejects.toThrow("409");
  for (const s of ["acknowledged", "in_progress", "completed"]) await patch(s);
  await expect(
    run("admin/vouchers/" + v.id + "/reset", { reason: "test" }),
  ).rejects.toThrow("409");
  expect(await db.list("events")).toHaveLength(5);
});
it("isolamento operatori", async () => {
  const { run, issue, send } = await setup();
  const m = await send(),
    other = await run("admin/vouchers", issue);
  await expect(
    run("missions/" + m.notify, {}, "GET", { uid: other.owner, version: 1 }),
  ).rejects.toThrow("404");
});
it("webhook e modalità riservata", async () => {
  await expect(webhook(e, "bad", {})).rejects.toThrow("403");
  expect(
    JSON.stringify(format(e, { id: "F", description: "segreto" }, true)),
  ).not.toContain("segreto");
});
it("fail closed e CORS", async () => {
  expect(
    (await app.fetch(new Request("https://api.local/api/me"), {})).status,
  ).toBe(503);
  expect(
    (
      await app.fetch(
        new Request("https://api.local/api/me", {
          headers: { Origin: "https://example.net" },
        }),
        {},
      )
    ).status,
  ).toBe(403);
});
it.runIf(process.env.EMULATOR)(
  "Firestore REST concorrente",
  async () => {
    const real = fetch;
    vi.stubGlobal("fetch", (url: string, init: any) =>
      url.includes("oauth2.")
        ? Response.json({ access_token: "owner", expires_in: 3600 })
        : real(
            url.replace(
              "https://firestore.googleapis.com",
              "http://127.0.0.1:8080",
            ),
            init,
          ),
    );
    const { privateKey } = await crypto.subtle.generateKey(
      {
        name: "RSASSA-PKCS1-v1_5",
        modulusLength: 2048,
        publicExponent: new Uint8Array([1, 0, 1]),
        hash: "SHA-256",
      },
      true,
      ["sign", "verify"],
    );
    const env = {
      ...e,
      FIREBASE_CLIENT_EMAIL: "test@example.org",
      FIREBASE_PRIVATE_KEY:
        "-----BEGIN PRIVATE KEY-----\n" +
        Buffer.from(
          await crypto.subtle.exportKey("pkcs8", privateKey),
        ).toString("base64") +
        "\n-----END PRIVATE KEY-----",
    };
    try {
      const v = await transact(env, (db) =>
        execute(
          db,
          env,
          admin,
          "admin/vouchers",
          "POST",
          { name: "Alfa", start: new Date().toISOString().slice(0, 10) },
          uuid(),
        ),
      );
      const attempt = () => {
        const key = uuid();
        return transact(env, (db) =>
          execute(
            db,
            env,
            { uid: v.owner, version: 1 },
            "voucher/redeem",
            "POST",
            {
              requestId: key,
              voucherId: v.id,
              voucherGeneration: 1,
              description: "Prova",
              priority: "standard",
            },
            key,
          ),
        );
      };
      const outcomes = await Promise.allSettled([attempt(), attempt()]);
      expect(outcomes.filter((x) => x.status === "fulfilled")).toHaveLength(1);
      for (const c of ["missions", "notifications"])
        expect(await transact(env, (db) => db.list(c, v.owner))).toHaveLength(
          1,
        );
    } finally {
      vi.unstubAllGlobals();
    }
  },
  30000,
);
it("sospensione, ripresa e export senza credenziali", async () => {
  const { run, send, op } = await setup();
  await run(
    "admin/settings",
    { privateMode: true, maintenance: true },
    "PATCH",
  );
  expect((await run("center", {}, "GET", op)).maintenance).toBe(true);
  await expect(send()).rejects.toThrow("503");
  await run(
    "admin/settings",
    { privateMode: true, maintenance: false },
    "PATCH",
  );
  await send();
  const data = await run("admin/export", {}, "GET");
  expect(data.schemaVersion).toBe(1);
  expect(JSON.stringify(data)).not.toContain("credential");
});
