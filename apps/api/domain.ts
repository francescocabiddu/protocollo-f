import { DateTime } from "luxon";
import { z } from "zod";
import { check, digest, type DB, type Env } from "./cloud";
import { advance } from "./telegram";
import { issue, briefing, state } from "../../packages/model";
export function period(start: string) {
  const d = DateTime.fromISO(start, { zone: "Europe/Rome" });
  check(d.isValid && d.year >= 2000 && d.year < 9999);
  return { start, from: d.toMillis(), until: d.plus({ years: 1 }).toMillis() };
}
const uuid = () => crypto.randomUUID();
const reason = z.strictObject({ reason: z.string().trim().min(1).max(250) });
const empty = z.strictObject({});
export const routes: Record<string, z.ZodType> = {
  "POST voucher/redeem": briefing,
  "POST admin/vouchers": issue,
  "PATCH admin/operators/:id": z.strictObject({
    name: issue.shape.name.optional(),
    enabled: z.boolean().optional(),
    invalidate: z.boolean().optional(),
  }),
  "PATCH admin/vouchers/:id": issue.pick({ start: true, dedication: true }),
  "POST admin/vouchers/:id/revoke": reason,
  "POST admin/vouchers/:id/reset": reason,
  "POST admin/vouchers/:id/rotate-pin": empty,
  "PATCH admin/missions/:id": z.strictObject({
    status: z.enum(["acknowledged", "in_progress", "completed"]),
  }),
  "POST admin/missions/:id/messages": z.strictObject({
    message: z.string().trim().min(1).max(500),
  }),
  "POST admin/notifications/:id/retry": empty,
  "POST admin/telegram/test": empty,
  "PATCH admin/settings": z.strictObject({
    privateMode: z.boolean(),
    maintenance: z.boolean().optional(),
    unlock: z.boolean().optional(),
  }),
};
export const reads = [
  "revision",
  "admin/revision",
  "center",
  "me",
  "voucher",
  "missions",
  "missions/:id",
  "history",
  ...[
    "operators",
    "dashboard",
    "vouchers",
    "missions",
    "missions/:id",
    "notifications",
    "settings",
    "export",
  ].map((s) => "admin/" + s),
];
export async function execute(
  db: DB,
  e: Env,
  user: { uid: string; version?: unknown },
  path: string,
  method: string,
  body: any,
  key: string,
) {
  const admin = path.startsWith("admin/"),
    uid = user.uid,
    now = Date.now();
  const [, collection, id, action] = path.split("/");
  const pattern = path.replace(
    /^(admin\/(?:operators|missions|notifications|vouchers)|missions)\/[\w-]+(?=\/|$)/,
    "$1/:id",
  );
  const op = admin ? null : await db.get("operators/" + uid);
  if (!admin) check(op?.enabled && op.version === user.version, 401);
  const settings = async () =>
    (await db.get("settings/main")) || { privateMode: true };
  if (method === "GET") {
    check(reads.includes(pattern), 404);
    if (path === "revision" || path === "admin/revision")
      return (await db.get("settings/revision")) || {};
    if (pattern.endsWith("missions/:id")) {
      const m = await db.get("missions/" + (admin ? id : collection));
      check(m && (admin || m.owner === uid), 404);
      return m;
    }
    if (!admin) {
      const history = async () =>
        (await db.list("events", uid)).filter((row) => !row.internal);
      if (path === "center") {
        const v = await db.get("vouchers/" + op.voucher);
        const n = v.mission ? await db.get("notifications/" + v.mission) : null;
        return {
          revision: (await db.get("settings/revision"))?.value,
          maintenance: (await settings()).maintenance,
          name: op.name,
          id: uid,
          v,
          missions: await db.list("missions", uid),
          events: await history(),
          notification: n?.status,
        };
      }
      if (path === "me") return { name: op.name, id: uid };
      if (path === "voucher") return db.get("vouchers/" + op.voucher);
      if (path === "missions") return db.list("missions", uid);
      return history();
    }
    if (collection === "settings") return settings();
    const all: any = {};
    for (const c of [
      "operators",
      "vouchers",
      "missions",
      "events",
      "notifications",
    ]) {
      if (collection === c || ["dashboard", "export"].includes(collection)) {
        const rows = await db.list(c);
        all[c] =
          c === "operators" ? rows.map(({ credential, ...row }) => row) : rows;
      }
    }
    const s = await settings();
    return (
      all[collection] || {
        ...all,
        revision: (await db.get("settings/revision"))?.value,
        schemaVersion: 1,
        exportedAt: new Date(now).toISOString(),
        settings: { privateMode: s.privateMode, maintenance: !!s.maintenance },
      }
    );
  }
  const schema = routes[method + " " + pattern];
  check(schema, 404);
  const b: any = schema.parse(body);
  check(z.uuid().safeParse(key).success);
  const receipt = "requests/" + uid + "_" + key,
    hash = await digest(e, method + path + JSON.stringify(b));
  const old = await db.get(receipt);
  if (old) {
    check(old.hash === hash, 409);
    return old.result;
  }
  const done = (result: any, owner?: string, event?: any, pin?: string) => {
    db.put(receipt, { hash, result });
    if (event)
      db.put("events/" + uuid(), {
        at: now,
        owner,
        actor: admin ? "admin" : "operator",
        ...event,
      });
    return pin ? { ...result, pin } : result;
  };
  if (!admin) {
    check(!(await settings()).maintenance, 503);
    check(b.requestId === key && op.voucher === b.voucherId, 409);
    const v = await db.get("vouchers/" + op.voucher);
    check(
      v?.owner === uid &&
        state(v, now) === "Operativo" &&
        v.generation === b.voucherGeneration,
      409,
    );
    const mid = "F-" + uuid(),
      m = {
        ...b,
        id: mid,
        name: op.name,
        owner: uid,
        status: "requested",
        at: now,
      };
    db.put("vouchers/" + v.id, { ...v, mission: mid });
    db.put("missions/" + mid, m);
    db.put("notifications/" + mid, {
      owner: uid,
      id: mid,
      due: now,
      status: "pending",
      attempts: 0,
    });
    return done({ notify: mid }, uid, { mission: mid, action: "requested" });
  }
  if (collection === "settings") {
    const s = await settings();
    db.put("settings/main", {
      privateMode: b.privateMode,
      maintenance: b.maintenance ?? s.maintenance ?? false,
      epoch: (s.epoch || 0) + (b.unlock ? 1 : 0),
    });
    return done({ ok: true }, uid, { action: "settings" });
  }
  if (collection === "telegram") {
    db.put("notifications/test-" + key, {
      id: "test-" + key,
      status: "pending",
      attempts: 0,
      due: now,
    });
    return done({ notify: "test-" + key });
  }
  if (collection === "missions") {
    const m = await db.get("missions/" + id);
    check(m, 404);
    if (action) {
      db.put("missions/" + id, { ...m, message: b.message });
      return done({ ok: true }, m.owner, {
        action: "message",
        mission: id,
        message: b.message,
      });
    }
    advance(db, m, b.status, "admin");
    return done({ notify: id });
  }
  if (collection === "notifications") {
    const n = await db.get("notifications/" + id);
    check(n?.status === "failed", 409);
    db.put("notifications/" + id, {
      ...n,
      status: "pending",
      due: now,
      attempts: 0,
    });
    return done({ notify: id });
  }
  const creating = collection === "vouchers" && !id;
  const v = creating
    ? {
        id: "PF-" + uuid(),
        owner: b.owner || "OP-" + uuid(),
        generation: 1,
        issued: now,
        dedication: b.dedication,
        ...period(b.start),
      }
    : collection === "operators"
      ? { owner: id }
      : await db.get("vouchers/" + id);
  check(v, 404);
  const owner = v.owner,
    operator = "operators/" + owner,
    voucher = "vouchers/" + v.id;
  let o = await db.get(operator);
  if (creating && b.owner) {
    check(o?.enabled, 409);
    const prev = await db.get("vouchers/" + o.voucher);
    check(prev.until <= now && v.from >= prev.until, 409);
    o.voucher = v.id;
    db.put(operator, o);
    db.put(voucher, v);
    return done({ id: v.id, owner }, owner, { action: "renew", voucher: v.id });
  }
  if (!creating) check(o, 404);
  if (creating || action === "rotate-pin") {
    if (creating) {
      check(!o, 409);
      o = { name: b.name, id: owner, enabled: true, version: 0, voucher: v.id };
      db.put(voucher, v);
    } else check(o.voucher === id, 409);
    let n;
    do {
      n = crypto.getRandomValues(new Uint32Array(1))[0];
    } while (n >= 4200000000);
    const pin = String(n % 100000000).padStart(8, "0"),
      credential = await digest(e, pin);
    check(!(await db.get("credentials/" + credential)), 409);
    if (o.credential) db.put("credentials/" + o.credential, null);
    o.credential = credential;
    o.version++;
    db.put(operator, o);
    db.put("credentials/" + credential, { owner, version: o.version });
    return done(
      { id: v.id, owner },
      owner,
      { action: action || "issue", internal: !!action, voucher: v.id },
      pin,
    );
  }
  if (collection === "operators") {
    if (b.enabled === false || b.invalidate) o.version++;
    if (b.name) o.name = b.name;
    if (b.enabled !== undefined) o.enabled = b.enabled;
    db.put(operator, o);
  } else {
    check(o.voucher === id, 409);
    if (action === "reset") {
      check(now < v.until && !v.revoked && v.mission, 409);
      const m = await db.get("missions/" + v.mission);
      check(m && m.status !== "completed", 409);
      db.put("missions/" + m.id, {
        ...m,
        status: "cancelled",
        reason: b.reason,
      });
      const n = await db.get("notifications/" + m.id);
      db.put("notifications/" + m.id, {
        ...n,
        status: "cancelled",
        due: undefined,
      });
      v.mission = null;
    } else if (action === "revoke") {
      check(!v.revoked, 409);
      v.revoked = true;
    } else Object.assign(v, period(b.start), { dedication: b.dedication });
    v.generation++;
    db.put(voucher, v);
  }
  return done({ ok: true }, owner, {
    action: action || collection,
    internal: true,
    reason: b.reason,
    voucher: v.id,
  });
}
