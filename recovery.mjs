import { readFileSync } from "node:fs";
import { z } from "zod";
const id = z.string().regex(/^[A-Za-z0-9_-]+$/);
const schema = z.strictObject({
  schemaVersion: z.literal(1),
  exportedAt: z.iso.datetime(),
  operators: z.array(
    z.object({
      id,
      name: z.string(),
      voucher: id,
      enabled: z.boolean(),
      version: z.number().int(),
    }),
  ),
  vouchers: z.array(
    z.object({
      id,
      owner: id,
      from: z.number(),
      until: z.number(),
      generation: z.number().int(),
      mission: id.nullish(),
    }),
  ),
  missions: z.array(
    z.object({
      id,
      owner: id,
      voucherId: id,
      status: z.enum([
        "requested",
        "acknowledged",
        "in_progress",
        "completed",
        "cancelled",
      ]),
    }),
  ),
  events: z.array(z.object({ action: z.string(), at: z.number() })),
  notifications: z.array(z.object({ id, status: z.string() })),
  revision: id.optional(),
  settings: z.object({ privateMode: z.boolean() }),
});
try {
  const raw = JSON.parse(readFileSync(process.argv[2], "utf8"));
  const snapshot = schema.parse(raw);
  for (const group of ["operators", "vouchers", "missions", "notifications"]) {
    const ids = snapshot[group].map((row) => row.id);
    if (new Set(ids).size !== ids.length) throw Error();
  }
  for (const o of snapshot.operators)
    if (!snapshot.vouchers.some((v) => v.id === o.voucher && v.owner === o.id))
      throw Error();
  for (const v of snapshot.vouchers) {
    if (v.until <= v.from || !snapshot.operators.some((o) => o.id === v.owner))
      throw Error();
    if (
      v.mission &&
      !snapshot.missions.some(
        (m) =>
          m.id === v.mission &&
          m.voucherId === v.id &&
          m.owner === v.owner &&
          m.status !== "cancelled",
      )
    )
      throw Error();
  }
  for (const m of snapshot.missions)
    if (
      !snapshot.vouchers.some(
        (v) =>
          v.id === m.voucherId &&
          v.owner === m.owner &&
          (m.status === "cancelled" || v.mission === m.id),
      )
    )
      throw Error();
  if (/"(pin|credential|token|pepper)"\s*:/i.test(JSON.stringify(raw)))
    throw Error();
  console.log("Validazione locale completata. Nessuna scrittura o notifica.");
} catch {
  console.error("Export assente, incoerente o non conforme alla versione 1.");
  process.exitCode = 1;
}
