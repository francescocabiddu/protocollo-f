import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { ZodError, z } from "zod";
import {
  check,
  custom,
  digest,
  identity,
  post,
  transact,
  type Env,
} from "./cloud";
import { execute } from "./domain";
import { deliver, webhook } from "./telegram";
const app = new Hono<{ Bindings: Env }>();
const messages: Record<number, string> = {
  400: "Dati non validi",
  401: "Accesso negato o sessione scaduta. Accedi di nuovo.",
  403: "Accesso non autorizzato",
  404: "Risorsa non disponibile",
  409: "Stato cambiato. Aggiorna i dati.",
  413: "Richiesta troppo grande",
  429: "Troppi tentativi. Attendi 15 minuti.",
  503: "Servizio temporaneamente non disponibile",
};
app.onError((err, c) => {
  const code =
    err instanceof ZodError || err instanceof SyntaxError
      ? 400
      : Number(err.message) in messages
        ? Number(err.message)
        : 503;
  return c.json({ code: "PF_" + code, message: messages[code] }, code as 400);
});
app.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  c.header("Vary", "Origin");
  const origin = c.req.header("Origin");
  if (origin) {
    check(origin === c.env.ALLOWED_ORIGINS, 403);
    c.header("Access-Control-Allow-Origin", origin);
    c.header(
      "Access-Control-Allow-Headers",
      "Authorization,Content-Type,Idempotency-Key",
    );
    c.header("Access-Control-Allow-Methods", "GET,POST,PATCH,OPTIONS");
  }
  if (c.req.method === "OPTIONS") return c.body(null, 204);
  await next();
});
app.use(
  "*",
  bodyLimit({
    maxSize: 16384,
    onError: () => {
      throw Error("413");
    },
  }),
);
app.get("/api/health", (c) => c.json({ ok: true }));
app.all("/api/*", async (c) => {
  const e = c.env,
    path = c.req.path.slice(5),
    method = c.req.method;
  check(
    "PIN_PEPPER AUTH_RATE_LIMIT_KEY FIREBASE_PROJECT_ID FIREBASE_API_KEY FIREBASE_CLIENT_EMAIL FIREBASE_PRIVATE_KEY ADMIN_FIREBASE_UID TURNSTILE_SECRET_KEY ALLOWED_ORIGINS APP_BASE_URL TELEGRAM_CHAT_ID TELEGRAM_BOT_TOKEN TELEGRAM_WEBHOOK_SECRET TELEGRAM_ADMIN_USER_ID"
      .split(" ")
      .every((k) => e[k]),
    503,
  );
  check(
    method === "GET" ||
      ((method === "POST" || method === "PATCH") &&
        c.req.header("content-type")?.startsWith("application/json")),
  );
  const b: any = method === "GET" ? {} : await c.req.json();
  if (path === "telegram/webhook" && method === "POST") {
    await webhook(
      e,
      c.req.header("X-Telegram-Bot-Api-Secret-Token"),
      b.callback_query,
    );
    return c.json({ ok: true });
  }
  if (path === "auth/login" && method === "POST") {
    const { pin, challenge } = z
      .strictObject({
        pin: z.string().regex(/^\d{8}$/),
        challenge: z.string().min(1).max(2048),
      })
      .parse(b);
    const ip = c.req.header("CF-Connecting-IP");
    check(ip, 403);
    const result = await post(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      { secret: e.TURNSTILE_SECRET_KEY, response: challenge, remoteip: ip },
    );
    check(
      result.success && result.hostname === new URL(e.ALLOWED_ORIGINS).hostname,
      401,
    );
    const source = await digest(
        { ...e, PIN_PEPPER: e.AUTH_RATE_LIMIT_KEY },
        ip,
      ),
      cred = await digest(e, pin);
    const valid = await transact(e, async (db) => {
      const epoch = (await db.get("settings/main"))?.epoch || 0,
        now = Date.now(),
        rows = [];
      for (const id of [source, "global"]) {
        const row = await db.get("auth_attempts/" + id);
        check(!(row?.epoch === epoch && row.blocked > now), 429);
        rows.push({
          id,
          epoch,
          times:
            row?.epoch === epoch
              ? row.times.filter((t: number) => t > now - 900000)
              : [],
        });
      }
      const a = await db.get("credentials/" + cred);
      if (a && (await db.get("operators/" + a.owner))?.enabled) return a;
      for (const row of rows) {
        row.times.push(now);
        db.put("auth_attempts/" + row.id, {
          ...row,
          blocked:
            row.times.length >= (row.id === source ? 5 : 100)
              ? now + 900000
              : 0,
          due: now + 1800000,
        });
      }
      return null;
    });
    check(valid, 401);
    return c.json({ token: await custom(e, valid.owner, valid.version) });
  }
  const admin = path.startsWith("admin/");
  check(c.req.header("Authorization")?.startsWith("Bearer "), 401);
  const user = await identity(
    e,
    c.req.header("Authorization")!.slice(7),
    admin,
    method !== "GET" || path === "admin/export",
  );
  const data = await transact(e, (db) =>
    execute(
      db,
      e,
      user,
      path,
      method,
      b,
      c.req.header("Idempotency-Key") || "",
    ),
  );
  if (data?.notify)
    c.executionCtx.waitUntil(deliver(e, data.notify).catch(() => {}));
  return c.json({ data, now: Date.now() });
});
export default {
  fetch: app.fetch,
  async scheduled(event: { cron: string }, e: Env) {
    if (event.cron.startsWith("10 "))
      return transact(e, async (db) => {
        for (const r of await db.list("auth_attempts", undefined, Date.now()))
          db.put("auth_attempts/" + r.id, null);
      });
    const jobs = await transact(e, (db) =>
      db.list("notifications", undefined, Date.now()),
    );
    await Promise.allSettled(jobs.map((j: any) => deliver(e, j.id)));
  },
};
