import { check, transact, type Env, type DB } from "./cloud";
import { steps } from "../../packages/model";
export function advance(db: DB, m: any, next: string, actor: string) {
  check(
    m &&
      steps.includes(m.status) &&
      next &&
      steps[steps.indexOf(m.status) + 1] === next,
    409,
  );
  m.status = next;
  m.updated = Date.now();
  db.put("missions/" + m.id, m);
  db.put("events/" + crypto.randomUUID(), {
    owner: m.owner,
    mission: m.id,
    action: next,
    at: m.updated,
    actor,
  });
  db.put("notifications/" + m.id, {
    id: m.id,
    owner: m.owner,
    status: "pending",
    attempts: 0,
    due: Date.now(),
    messageId: m.messageId,
  });
  return m;
}
export function format(e: Env, m: any, privateMode: boolean) {
  const i = steps.indexOf(m.status);
  return {
    chat_id: e.TELEGRAM_CHAT_ID,
    message_id: m.messageId,
    text: privateMode
      ? "OPERAZIONE " + m.id
      : [
          "MOBILITAZIONE AUTORIZZATA • " + m.id,
          m.name,
          m.status,
          m.priority,
          m.description,
          m.location,
          m.requestedFor,
        ]
          .filter(Boolean)
          .join("\n"),
    reply_markup: {
      inline_keyboard: [
        ...(!privateMode && i >= 0 && i < 3
          ? [
              [
                {
                  text: [
                    "Prendi in carico",
                    "Avvia operazione",
                    "Missione compiuta",
                  ][i],
                  callback_data: m.id + ":" + steps[i + 1],
                },
              ],
            ]
          : []),
        [
          {
            text: "Apri dettagli missione",
            url: e.APP_BASE_URL + "#/admin/" + m.id,
          },
        ],
      ],
    },
  };
}
export async function telegram(e: Env, method: string, body: any) {
  const r = await fetch(
    "https://api.telegram.org/bot" + e.TELEGRAM_BOT_TOKEN + "/" + method,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(6000),
    },
  );
  return (await r.json()) as any;
}
export async function deliver(e: Env, id: string) {
  const path = "notifications/" + id,
    lease = crypto.randomUUID();
  const job = await transact(e, async (db) => {
    const n = await db.get(path);
    if (!n || !(n.due <= Date.now())) return;
    const m = await db.get("missions/" + id);
    if (id.startsWith("test-")) {
      db.put(path, {
        ...n,
        lease,
        due: Date.now() + 90000,
        status: "sending",
        attempts: n.attempts + 1,
      });
      return {
        chat_id: e.TELEGRAM_CHAT_ID,
        text: "PROTOCOLLO F • Test comunicazioni",
      };
    }
    if (!m || m.status === "cancelled") return;
    db.put(path, {
      ...n,
      lease,
      due: Date.now() + 90000,
      status: "sending",
      attempts: n.attempts + 1,
    });
    return format(e, m, (await db.get("settings/main"))?.privateMode !== false);
  });
  if (!job) return;
  const r = await telegram(
    e,
    job.message_id ? "editMessageText" : "sendMessage",
    job,
  ).catch(() => ({}));
  await transact(e, async (db) => {
    const n = await db.get(path);
    if (n?.lease !== lease) return;
    delete n.due;
    delete n.lease;
    if (r.ok || r.description?.includes("message is not modified")) {
      n.status = "sent";
      n.messageId = r.result?.message_id || job.message_id;
      const m = await db.get("missions/" + id);
      if (m) db.put("missions/" + id, { ...m, messageId: n.messageId });
    } else if (n.attempts >= 10 || [400, 401, 403].includes(r.error_code))
      n.status = "failed";
    else {
      n.status = "pending";
      n.due =
        Date.now() +
        1000 * Math.max(r.parameters?.retry_after || 0, 30 * 2 ** n.attempts);
    }
    db.put("events/" + crypto.randomUUID(), {
      action: "telegram-" + n.status,
      internal: true,
      mission: id,
      actor: "worker",
      at: Date.now(),
    });
    n.updated = Date.now();
    n.error = r.ok ? null : r.error_code || "network";
    db.put(path, n);
  });
}
export async function webhook(e: Env, secret: string | undefined, q: any) {
  check(
    secret &&
      secret === e.TELEGRAM_WEBHOOK_SECRET &&
      q?.from?.id &&
      String(q.from.id) === e.TELEGRAM_ADMIN_USER_ID &&
      String(q.message?.chat?.id) === e.TELEGRAM_CHAT_ID,
    403,
  );
  const [id, next] = String(q.data).split(":");
  check(/^F-[a-f0-9-]{36}$/.test(id));
  const changed = await transact(e, async (db) => {
    const m = await db.get("missions/" + id);
    if (
      !m ||
      m.messageId !== q.message.message_id ||
      !steps.includes(m.status) ||
      !next ||
      steps[steps.indexOf(m.status) + 1] !== next ||
      (await db.get("settings/main"))?.privateMode !== false
    )
      return false;
    advance(db, m, next, "telegram");
    return true;
  });
  await telegram(e, "answerCallbackQuery", {
    callback_query_id: q.id,
    text: changed ? "Ricevuto" : "Comando non disponibile",
  }).catch(() => {});
  if (changed) await deliver(e, id);
}
