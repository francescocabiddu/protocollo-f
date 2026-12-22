import { z } from "zod";
export const steps = ["requested", "acknowledged", "in_progress", "completed"];
const line = (n: number) => z.string().trim().min(1).max(n);
export const issue = z.strictObject({
  name: line(40),
  start: z.iso.date(),
  dedication: z.string().max(150).default(""),
  owner: z
    .string()
    .regex(/^OP-[a-f0-9-]{36}$/)
    .optional(),
});
export const briefing = z.strictObject({
  voucherId: line(50),
  voucherGeneration: z.number().int().positive(),
  description: line(500),
  priority: z.enum(["standard", "high", "maximum"]),
  location: z.string().max(100).optional(),
  requestedFor: z.iso.datetime({ offset: true }).optional(),
  requestId: z.uuid(),
});
export function state(v: any, now: number) {
  return v.revoked
    ? "Revocato"
    : v.mission
      ? "Consumato"
      : now < v.from
        ? "In attesa"
        : now >= v.until
          ? "Scaduto"
          : "Operativo";
}
